import { logger } from "../config/logger.js"
import { getRedis, isRedisReady } from "../config/redis.js"
import { createFromWebhook } from "./analysis.service.js"
import { detachInstallation, findForWebhook, upsertFromInstallation } from "./repository.service.js"
import { recordWebhook } from "../metrics/prometheus.js"

export const PULL_REQUEST_ACTIONS = new Set([
  "opened",
  "reopened",
  "synchronize",
  "ready_for_review"
])
export const DELIVERY_TTL_SECONDS = 86400
export const MEMORY_DELIVERIES = 1000
export const RECENT_LIMIT = 50

const DELIVERY_PREFIX = "webhook:"
const RECENT_KEY = "webhooks:recent"

const seenDeliveries = new Map()
const recentMemory = []

function claimInMemory(deliveryId) {
  if (seenDeliveries.has(deliveryId)) {
    return false
  }
  seenDeliveries.set(deliveryId, Date.now())
  if (seenDeliveries.size > MEMORY_DELIVERIES) {
    seenDeliveries.delete(seenDeliveries.keys().next().value)
  }
  return true
}

export async function claimDelivery(deliveryId) {
  if (isRedisReady()) {
    try {
      const result = await getRedis().set(
        `${DELIVERY_PREFIX}${deliveryId}`,
        "1",
        "EX",
        DELIVERY_TTL_SECONDS,
        "NX"
      )
      return result === "OK"
    } catch {
      return claimInMemory(deliveryId)
    }
  }
  return claimInMemory(deliveryId)
}

export async function releaseDelivery(deliveryId) {
  seenDeliveries.delete(deliveryId)
  if (isRedisReady()) {
    await getRedis()
      .del(`${DELIVERY_PREFIX}${deliveryId}`)
      .catch(() => {})
  }
}

export async function logDelivery(entry, requestId) {
  const record = { ...entry, at: new Date().toISOString() }
  recordWebhook(entry.result)
  logger.info({ ...record, requestId }, "Доставка вебхука GitHub")
  recentMemory.unshift(record)
  recentMemory.length = Math.min(recentMemory.length, RECENT_LIMIT)
  if (isRedisReady()) {
    try {
      await getRedis()
        .multi()
        .lpush(RECENT_KEY, JSON.stringify(record))
        .ltrim(RECENT_KEY, 0, RECENT_LIMIT - 1)
        .exec()
    } catch {
      return record
    }
  }
  return record
}

export async function listRecentDeliveries() {
  if (isRedisReady()) {
    try {
      const rows = await getRedis().lrange(RECENT_KEY, 0, RECENT_LIMIT - 1)
      return rows.map((row) => JSON.parse(row))
    } catch {
      return [...recentMemory]
    }
  }
  return [...recentMemory]
}

export function resetWebhookMemory() {
  seenDeliveries.clear()
  recentMemory.length = 0
}

function ignored(reason) {
  return { status: 200, result: "ignored", body: { ignored: reason } }
}

export async function handlePullRequest(payload, { requestId, client } = {}) {
  const pull = payload.pull_request
  if (!PULL_REQUEST_ACTIONS.has(payload.action)) {
    return ignored(`action_${payload.action ?? "unknown"}`)
  }
  if (!pull?.head?.sha || !pull.number) {
    return ignored("malformed_payload")
  }
  if (pull.draft) {
    return ignored("draft")
  }
  const repository = await findForWebhook(payload.repository?.id, payload.repository?.full_name)
  if (!repository) {
    return ignored("repository_not_connected")
  }
  if (!repository.autoAnalyze) {
    return ignored("auto_analyze_disabled")
  }
  const created = await createFromWebhook(pull, repository, { requestId, client })
  if (created.duplicate) {
    return {
      status: 200,
      result: "duplicate",
      body: { duplicate: true, analysisId: created.analysisId }
    }
  }
  return { status: 202, result: "queued", body: { analysisId: created.analysisId } }
}

export async function handleInstallation(payload, { requestId } = {}) {
  const installationId = payload.installation?.id
  if (!installationId) {
    return ignored("malformed_payload")
  }
  if (payload.action === "created" || payload.action === "new_permissions_accepted") {
    const saved = await upsertFromInstallation(installationId, payload.repositories ?? [], null, {
      requestId,
      source: "webhook"
    })
    return { status: 200, result: "linked", body: { linked: saved.length } }
  }
  if (payload.action === "deleted" || payload.action === "suspend") {
    const count = await detachInstallation(installationId)
    return { status: 200, result: "unlinked", body: { unlinked: count } }
  }
  return ignored(`action_${payload.action ?? "unknown"}`)
}

export async function handleInstallationRepositories(payload, { requestId } = {}) {
  const installationId = payload.installation?.id
  if (!installationId) {
    return ignored("malformed_payload")
  }
  const added = payload.repositories_added ?? []
  const removed = payload.repositories_removed ?? []
  let linked = 0
  let unlinked = 0
  if (added.length > 0) {
    linked = (await upsertFromInstallation(installationId, added, null, { requestId })).length
  }
  if (removed.length > 0) {
    unlinked = await detachInstallation(
      installationId,
      removed.map((repo) => repo.id)
    )
  }
  return {
    status: 200,
    result: added.length > 0 ? "linked" : "unlinked",
    body: { linked, unlinked }
  }
}

const HANDLERS = {
  pull_request: handlePullRequest,
  installation: handleInstallation,
  installation_repositories: handleInstallationRepositories,
  ping: async (payload) => ({
    status: 200,
    result: "ping",
    body: { pong: true, hookId: payload.hook_id ?? null }
  })
}

function repoName(payload) {
  return (
    payload.repository?.full_name ??
    payload.repositories?.[0]?.full_name ??
    payload.repositories_added?.[0]?.full_name ??
    null
  )
}

export async function handleEvent({ event, deliveryId, payload, requestId, client }) {
  const handler = HANDLERS[event]
  const outcome = handler
    ? await handler(payload, { requestId, client })
    : ignored(`event_${event ?? "unknown"}`)
  const entry = {
    deliveryId,
    event,
    action: payload.action ?? null,
    repo: repoName(payload),
    result: outcome.result,
    status: outcome.status
  }
  await logDelivery(entry, requestId)
  return outcome
}
