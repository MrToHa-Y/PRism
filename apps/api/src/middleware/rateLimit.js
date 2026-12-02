import { ipKeyGenerator, MemoryStore, rateLimit } from "express-rate-limit"
import { tooMany } from "../utils/HttpError.js"

const MINUTE = 60 * 1000
const stores = []

function limiter({ windowMs, limit, keyGenerator, skip }) {
  const store = new MemoryStore()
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
  windowMs: 15 * MINUTE,
  limit: 10,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : ""
    return `${byIp(req)}|${email}`
  }
})

export const registerLimiter = limiter({ windowMs: 60 * MINUTE, limit: 5, keyGenerator: byIp })

export const analysesLimiter = limiter({
  windowMs: 60 * MINUTE,
  limit: 30,
  keyGenerator: (req) => `user:${req.user?.id ?? byIp(req)}`
})

export const apiLimiter = limiter({
  windowMs: 15 * MINUTE,
  limit: 600,
  keyGenerator: byIp,
  skip: (req) => SKIP_PATHS.has(req.path)
})

export async function resetRateLimits() {
  await Promise.all(stores.map((store) => store.resetAll()))
}
