import { randomBytes } from "node:crypto"
import { getRedis, isRedisReady } from "../config/redis.js"

export const TICKET_TTL_SECONDS = 30

const PREFIX = "sse:ticket:"
const memory = new Map()

function rememberInMemory(ticket, payload) {
  const timer = setTimeout(() => memory.delete(ticket), TICKET_TTL_SECONDS * 1000)
  timer.unref()
  memory.set(ticket, { payload, timer })
}

function takeFromMemory(ticket) {
  const entry = memory.get(ticket)
  if (!entry) {
    return null
  }
  clearTimeout(entry.timer)
  memory.delete(ticket)
  return entry.payload
}

async function takeFromRedis(ticket) {
  if (!isRedisReady()) {
    return null
  }
  try {
    const raw = await getRedis().getdel(`${PREFIX}${ticket}`)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export async function issueTicket({ userId, analysisId = null }) {
  const ticket = randomBytes(24).toString("base64url")
  const payload = { userId, analysisId }
  let stored = false
  if (isRedisReady()) {
    try {
      await getRedis().set(`${PREFIX}${ticket}`, JSON.stringify(payload), "EX", TICKET_TTL_SECONDS)
      stored = true
    } catch {
      stored = false
    }
  }
  if (!stored) {
    rememberInMemory(ticket, payload)
  }
  return { ticket, expiresIn: TICKET_TTL_SECONDS }
}

export async function consumeTicket(ticket, { analysisId = null } = {}) {
  const payload = takeFromMemory(ticket) ?? (await takeFromRedis(ticket))
  if (!payload || (payload.analysisId ?? null) !== analysisId) {
    return null
  }
  return payload
}

export function clearMemoryTickets() {
  for (const { timer } of memory.values()) {
    clearTimeout(timer)
  }
  memory.clear()
}
