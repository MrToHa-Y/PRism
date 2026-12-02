import { ipKeyGenerator, MemoryStore, rateLimit } from "express-rate-limit"
import { RedisStore } from "rate-limit-redis"
import { env } from "../config/env.js"
import { getRedis, isRedisReady } from "../config/redis.js"
import { tooMany } from "../utils/HttpError.js"

const MINUTE = 60 * 1000
const KEY_PREFIX = env.NODE_ENV === "test" ? "prism-test:rl:" : "prism:rl:"
const stores = []

export class FallbackStore {
  localKeys = false

  constructor(name) {
    this.prefix = `${KEY_PREFIX}${name}:`
    this.memory = new MemoryStore()
    this.redis = getRedis()
      ? new RedisStore({
          sendCommand: (...command) => getRedis().call(...command),
          prefix: this.prefix
        })
      : null
  }

  async init(options) {
    this.memory.init(options)
    await this.redis?.init(options).catch(() => {})
  }

  async use(method, ...args) {
    if (this.redis && isRedisReady()) {
      try {
        return await this.redis[method](...args)
      } catch {
        return this.memory[method](...args)
      }
    }
    return this.memory[method](...args)
  }

  get(key) {
    return this.use("get", key)
  }

  increment(key) {
    return this.use("increment", key)
  }

  decrement(key) {
    return this.use("decrement", key)
  }

  resetKey(key) {
    return this.use("resetKey", key)
  }

  async resetAll() {
    await this.memory.resetAll()
    if (!this.redis || !isRedisReady()) {
      return
    }
    const redis = getRedis()
    let cursor = "0"
    do {
      const [next, keys] = await redis.scan(cursor, "MATCH", `${this.prefix}*`, "COUNT", 100)
      if (keys.length > 0) {
        await redis.del(...keys)
      }
      cursor = next
    } while (cursor !== "0")
  }
}

function limiter({ name, windowMs, limit, keyGenerator, skip }) {
  const store = new FallbackStore(name)
  stores.push(store)
  return rateLimit({
    windowMs,
    limit,
    store,
    keyGenerator,
    skip,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(tooMany())
  })
}

const byIp = (req) => ipKeyGenerator(req.ip ?? "")

const SKIP_PATHS = new Set(["/health", "/ready"])

export const loginLimiter = limiter({
  name: "login",
  windowMs: 15 * MINUTE,
  limit: 10,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : ""
    return `${byIp(req)}|${email}`
  }
})

export const registerLimiter = limiter({
  name: "register",
  windowMs: 60 * MINUTE,
  limit: 5,
  keyGenerator: byIp
})

export const analysesLimiter = limiter({
  name: "analyses",
  windowMs: 60 * MINUTE,
  limit: 30,
  keyGenerator: (req) => `user:${req.user?.id ?? byIp(req)}`
})

export const apiLimiter = limiter({
  name: "api",
  windowMs: 15 * MINUTE,
  limit: 600,
  keyGenerator: byIp,
  skip: (req) => SKIP_PATHS.has(req.path)
})

export async function resetRateLimits() {
  await Promise.all(stores.map((store) => store.resetAll()))
}
