import { Redis } from "ioredis"
import { env } from "./env.js"
import { logger } from "./logger.js"

const HEALTH_TIMEOUT_MS = 2000
const MAX_RECONNECT_DELAY_MS = 5000

let client
const bullConnections = new Set()

function reconnectDelay(times) {
  return Math.min(times * 500, MAX_RECONNECT_DELAY_MS)
}

function watch(connection, name) {
  let down = false
  connection.on("error", (error) => {
    if (!down) {
      down = true
      logger.warn({ err: error.message, connection: name }, "Redis недоступен, переподключаюсь")
    }
  })
  connection.on("ready", () => {
    if (down) {
      logger.info({ connection: name }, "Redis снова доступен")
    }
    down = false
  })
  return connection
}

export function getRedis() {
  if (!env.REDIS_URL) {
    return null
  }
  client ??= watch(
    new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: reconnectDelay
    }),
    "shared"
  )
  return client
}

export function isRedisReady() {
  return getRedis()?.status === "ready"
}

export function waitForRedis(timeoutMs = HEALTH_TIMEOUT_MS) {
  const redis = getRedis()
  if (!redis || redis.status === "ready") {
    return Promise.resolve(Boolean(redis))
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      redis.off("ready", onReady)
      resolve(false)
    }, timeoutMs)
    function onReady() {
      clearTimeout(timer)
      resolve(true)
    }
    redis.once("ready", onReady)
  })
}

export function createBullConnection(name = "bullmq") {
  const connection = watch(
    new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, retryStrategy: reconnectDelay }),
    name
  )
  bullConnections.add(connection)
  connection.once("end", () => bullConnections.delete(connection))
  return connection
}

export async function redisHealthy() {
  const redis = getRedis()
  if (!redis) {
    return false
  }
  let timer
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), HEALTH_TIMEOUT_MS)
  })
  try {
    return await Promise.race([redis.ping().then((reply) => reply === "PONG"), timeout])
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export async function closeRedis() {
  const connections = [client, ...bullConnections].filter(Boolean)
  client = undefined
  bullConnections.clear()
  await Promise.all(
    connections.map((connection) =>
      connection.status === "ready"
        ? connection.quit().catch(() => connection.disconnect())
        : connection.disconnect()
    )
  )
}
