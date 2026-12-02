import { env } from "../config/env.js"
import { flags, publicFlags } from "../config/flags.js"
import { prisma } from "../config/prisma.js"
import { getRedis, redisHealthy } from "../config/redis.js"
import { APP_VERSION, ENGINE_VERSION } from "../config/version.js"
import { getRateLimitSnapshot } from "../integrations/github/rate-limit.js"
import { getUsage } from "../integrations/llm/budget.js"
import { getLlmProvider } from "../integrations/llm/provider.js"
import { getQueueCounts, getQueues, isQueueAvailable } from "../queue/queues.js"
import { listRecentDeliveries } from "./webhook.service.js"

export const READY_TIMEOUT_MS = 2000
export const FAILED_WINDOW_MS = 60 * 60 * 1000
const FAILED_SCAN = 200

export function uptimeSeconds() {
  return Math.floor(process.uptime())
}

export function withTimeout(promise, ms, fallback = false) {
  let timer
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

async function databaseHealthy() {
  try {
    await prisma.$queryRaw`SELECT 1`
    return true
  } catch {
    return false
  }
}

async function redisStatus() {
  if (!getRedis()) {
    return "disabled"
  }
  return (await withTimeout(redisHealthy(), READY_TIMEOUT_MS)) ? "ok" : "down"
}

export function getHealth() {
  return { status: "ok", version: APP_VERSION, uptimeSeconds: uptimeSeconds() }
}

export async function getReadiness() {
  const [databaseOk, redis] = await Promise.all([
    withTimeout(databaseHealthy(), READY_TIMEOUT_MS),
    redisStatus()
  ])
  const db = databaseOk ? "ok" : "down"
  const redisRequired = flags.queue
  const ok = db === "ok" && !(redisRequired && redis === "down")
  return { ok, db, redis }
}

export function getPublicConfig() {
  return {
    flags: publicFlags(),
    githubMode: env.GITHUB_MODE,
    version: APP_VERSION,
    demoMode: flags.demoMode,
    appSlug: flags.githubApp ? (env.GITHUB_APP_SLUG ?? null) : null
  }
}

async function queueStatus() {
  if (!flags.queue || !isQueueAvailable()) {
    return {}
  }
  return withTimeout(getQueueCounts(), READY_TIMEOUT_MS, {})
}

async function failedInQueues(since) {
  const lists = await Promise.all(
    Object.values(getQueues()).map((queue) => queue.getFailed(0, FAILED_SCAN - 1))
  )
  return lists.flat().filter((job) => job?.finishedOn && job.finishedOn >= since).length
}

export async function failedLastHour(now = Date.now()) {
  const since = now - FAILED_WINDOW_MS
  if (flags.queue && isQueueAvailable()) {
    return withTimeout(failedInQueues(since), READY_TIMEOUT_MS, 0)
  }
  return prisma.analysis.count({
    where: { status: "FAILED", updatedAt: { gte: new Date(since) } }
  })
}

function webhookRow(entry) {
  return {
    deliveryId: entry.deliveryId ?? "",
    event: entry.event ?? "",
    action: entry.action ?? null,
    repo: entry.repo ?? null,
    result: entry.result ?? "",
    status: entry.status ?? 0,
    at: entry.at
  }
}

async function llmUsage() {
  const provider = getLlmProvider()
  const { today, limit } = await getUsage()
  return {
    provider: env.LLM_PROVIDER,
    model: provider?.model ?? null,
    today,
    limit
  }
}

export async function getStatus() {
  const [readiness, queues, failed, deliveries, usage] = await Promise.all([
    getReadiness(),
    queueStatus(),
    failedLastHour(),
    listRecentDeliveries(),
    llmUsage()
  ])
  return {
    version: APP_VERSION,
    engineVersion: ENGINE_VERSION,
    uptimeSeconds: uptimeSeconds(),
    githubMode: env.GITHUB_MODE,
    flags: publicFlags(),
    db: readiness.db,
    redis: readiness.redis,
    queues,
    failedLastHour: failed,
    webhooks: deliveries.map(webhookRow),
    githubRateLimit: getRateLimitSnapshot(),
    llmUsage: usage
  }
}
