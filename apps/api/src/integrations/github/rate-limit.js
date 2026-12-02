const DEFAULT_DELAY_MS = 60 * 1000
const MIN_DELAY_MS = 1000

const snapshot = { core: null, search: null }

function header(headers, name) {
  if (!headers) {
    return undefined
  }
  return typeof headers.get === "function" ? headers.get(name) : headers[name]
}

export function parseRateLimit(headers) {
  const limit = Number(header(headers, "x-ratelimit-limit"))
  const remaining = Number(header(headers, "x-ratelimit-remaining"))
  const reset = Number(header(headers, "x-ratelimit-reset"))
  if (!Number.isFinite(limit) || !Number.isFinite(remaining)) {
    return null
  }
  return {
    remaining,
    limit,
    resetAt: Number.isFinite(reset) ? new Date(reset * 1000).toISOString() : null
  }
}

export function recordRateLimit(headers, resource) {
  const parsed = parseRateLimit(headers)
  if (!parsed) {
    return null
  }
  const name = resource ?? header(headers, "x-ratelimit-resource") ?? "core"
  if (name === "core" || name === "search") {
    snapshot[name] = parsed
  }
  return parsed
}

export function getRateLimitSnapshot() {
  return structuredClone(snapshot)
}

export function resetRateLimitSnapshot() {
  snapshot.core = null
  snapshot.search = null
}

export function delayUntilReset(error, now = Date.now()) {
  const resetAt = error?.details?.resetAt
  if (!resetAt) {
    return DEFAULT_DELAY_MS
  }
  return Math.max(MIN_DELAY_MS, new Date(resetAt).getTime() - now)
}
