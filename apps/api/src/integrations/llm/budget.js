import { env } from "../../config/env.js"
import { getRedis, isRedisReady } from "../../config/redis.js"

export const USAGE_TTL_SECONDS = 172800
export const OPINION_TTL_SECONDS = 30 * 86400
export const MEMORY_OPINIONS = 500

const usageMemory = new Map()
const opinionMemory = new Map()

export function usageKey(date = new Date()) {
  return `llm:usage:${date.toISOString().slice(0, 10)}`
}

export function opinionKey(headSha, model) {
  return `llm:opinion:${headSha}:${model}`
}

async function withRedis(action, fallback) {
  if (!isRedisReady()) {
    return fallback()
  }
  try {
    return await action(getRedis())
  } catch {
    return fallback()
  }
}

export async function tryConsume({ limit = env.LLM_DAILY_LIMIT, now = new Date() } = {}) {
  if (limit <= 0) {
    return false
  }
  const key = usageKey(now)
  return withRedis(
    async (redis) => {
      const used = await redis.incr(key)
      if (used === 1) {
        await redis.expire(key, USAGE_TTL_SECONDS)
      }
      if (used > limit) {
        await redis.decr(key)
        return false
      }
      return true
    },
    () => {
      const used = usageMemory.get(key) ?? 0
      if (used >= limit) {
        return false
      }
      usageMemory.clear()
      usageMemory.set(key, used + 1)
      return true
    }
  )
}

export async function getUsage({ limit = env.LLM_DAILY_LIMIT, now = new Date() } = {}) {
  const key = usageKey(now)
  const today = await withRedis(
    async (redis) => Number((await redis.get(key)) ?? 0),
    () => usageMemory.get(key) ?? 0
  )
  return { today, limit }
}

export async function getCachedOpinion(headSha, model) {
  const key = opinionKey(headSha, model)
  return withRedis(
    async (redis) => {
      const raw = await redis.get(key)
      return raw ? JSON.parse(raw) : null
    },
    () => opinionMemory.get(key) ?? null
  )
}

export async function cacheOpinion(headSha, model, opinion) {
  const key = opinionKey(headSha, model)
  const value = {
    claimsMatchDiff: opinion.claimsMatchDiff,
    confidence: opinion.confidence,
    reasons: opinion.reasons
  }
  opinionMemory.delete(key)
  opinionMemory.set(key, value)
  if (opinionMemory.size > MEMORY_OPINIONS) {
    opinionMemory.delete(opinionMemory.keys().next().value)
  }
  await withRedis(
    (redis) => redis.set(key, JSON.stringify(value), "EX", OPINION_TTL_SECONDS),
    () => null
  )
}

export function resetLlmMemory() {
  usageMemory.clear()
  opinionMemory.clear()
}
