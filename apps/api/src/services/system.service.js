import { env } from "../config/env.js"
import { flags, publicFlags } from "../config/flags.js"
import { prisma } from "../config/prisma.js"
import { getRedis, redisHealthy } from "../config/redis.js"
import { APP_VERSION } from "../config/version.js"

export const READY_TIMEOUT_MS = 2000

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
