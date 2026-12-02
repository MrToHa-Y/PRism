import { randomUUID } from "node:crypto"
import { env } from "../config/env.js"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { randomToken, sha256 } from "../utils/crypto.js"
import { forbidden, notFound, unauthorized } from "../utils/HttpError.js"
import { addDays } from "../utils/time.js"
import * as audit from "./audit.service.js"

export const REUSE_GRACE_MS = 10000
export const PURGE_AFTER_DAYS = 7
const USER_AGENT_MAX = 512

function tokenInvalid({ clearCookie = true } = {}) {
  const error = unauthorized("TOKEN_INVALID", "Сессия недействительна, войдите заново")
  error.clearCookie = clearCookie
  return error
}

function tokenReuse() {
  const error = unauthorized(
    "TOKEN_REUSE",
    "Обнаружено повторное использование сессии: все устройства этой сессии отключены, войдите заново"
  )
  error.clearCookie = true
  return error
}

function sessionMeta(meta = {}) {
  return {
    userAgent: meta.userAgent ? String(meta.userAgent).slice(0, USER_AGENT_MAX) : null,
    ip: meta.ip ?? null
  }
}

export function findByToken(rawToken, tx = prisma) {
  if (typeof rawToken !== "string" || rawToken === "") {
    return Promise.resolve(null)
  }
  return tx.refreshToken.findUnique({ where: { tokenHash: sha256(rawToken) } })
}

export async function issueRefreshToken(userId, meta, familyId = randomUUID(), tx = prisma) {
  const token = randomToken(32)
  const record = await tx.refreshToken.create({
    data: {
      tokenHash: sha256(token),
      familyId,
      userId,
      expiresAt: addDays(new Date(), env.REFRESH_TOKEN_TTL_DAYS),
      ...sessionMeta(meta)
    }
  })
  return { token, record }
}

export function revokeFamily(familyId, tx = prisma) {
  return tx.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() }
  })
}

export function revokeAllForUser(userId, exceptFamilyId = null, tx = prisma) {
  const where = { userId, revokedAt: null }
  if (exceptFamilyId) {
    where.familyId = { not: exceptFamilyId }
  }
  return tx.refreshToken.updateMany({ where, data: { revokedAt: new Date() } })
}

async function withinGrace(record, now) {
  if (record.revokedAt || !record.usedAt || now - record.usedAt.getTime() >= REUSE_GRACE_MS) {
    return false
  }
  const successor = await prisma.refreshToken.findFirst({
    where: { familyId: record.familyId, id: { gt: record.id } },
    orderBy: { id: "asc" }
  })
  return Boolean(successor && !successor.usedAt && !successor.revokedAt)
}

async function rejectUsed(record, meta, now) {
  if (await withinGrace(record, now)) {
    throw tokenInvalid({ clearCookie: false })
  }
  await prisma.$transaction(async (tx) => {
    await revokeFamily(record.familyId, tx)
    await audit.record(
      {
        actorId: record.userId,
        action: "auth.token_reuse",
        entity: "User",
        entityId: record.userId,
        after: { familyId: record.familyId, ip: meta?.ip ?? null },
        requestId: meta?.requestId
      },
      tx
    )
  })
  logger.warn(
    { userId: record.userId, familyId: record.familyId, requestId: meta?.requestId },
    "Повторное использование refresh-токена: семья отозвана"
  )
  throw tokenReuse()
}

export async function rotateRefreshToken(rawToken, meta = {}) {
  const record = await findByToken(rawToken)
  if (!record) {
    throw tokenInvalid()
  }
  const now = Date.now()
  if (record.usedAt || record.revokedAt) {
    return rejectUsed(record, meta, now)
  }
  if (record.expiresAt.getTime() <= now) {
    throw tokenInvalid()
  }
  const rotated = await prisma.$transaction(async (tx) => {
    const marked = await tx.refreshToken.updateMany({
      where: { id: record.id, usedAt: null, revokedAt: null },
      data: { usedAt: new Date(now) }
    })
    if (marked.count === 0) {
      return null
    }
    return issueRefreshToken(record.userId, meta, record.familyId, tx)
  })
  if (!rotated) {
    return rejectUsed(await findByToken(rawToken), meta, Date.now())
  }
  return { userId: record.userId, familyId: record.familyId, ...rotated }
}

export async function currentFamilyId(rawToken, userId) {
  const record = await findByToken(rawToken)
  return record && record.userId === userId ? record.familyId : null
}

export function maskIp(ip) {
  if (!ip) {
    return null
  }
  const plain = ip.startsWith("::ffff:") ? ip.slice(7) : ip
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(plain)) {
    return plain.replace(/\.\d{1,3}$/, ".x")
  }
  if (plain.includes(":")) {
    const groups = plain.split(":")
    groups[groups.length - 1] = "x"
    return groups.join(":")
  }
  return "x"
}

export async function listSessions(userId, currentFamily = null) {
  const active = await prisma.refreshToken.findMany({
    where: { userId, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" }
  })
  if (active.length === 0) {
    return []
  }
  const families = [...new Set(active.map((token) => token.familyId))]
  const starts = await prisma.refreshToken.groupBy({
    by: ["familyId"],
    where: { familyId: { in: families } },
    _min: { createdAt: true }
  })
  const startedAt = new Map(starts.map((row) => [row.familyId, row._min.createdAt]))
  const seen = new Set()
  return active
    .filter((token) => !seen.has(token.familyId) && seen.add(token.familyId))
    .map((token) => ({
      familyId: token.familyId,
      userAgent: token.userAgent,
      ip: maskIp(token.ip),
      createdAt: startedAt.get(token.familyId) ?? token.createdAt,
      lastUsedAt: token.createdAt,
      current: token.familyId === currentFamily
    }))
}

export async function revokeSession(userId, familyId) {
  const token = await prisma.refreshToken.findFirst({
    where: { familyId },
    select: { userId: true }
  })
  if (!token) {
    throw notFound("NOT_FOUND", "Сессия не найдена")
  }
  if (token.userId !== userId) {
    throw forbidden("FORBIDDEN", "Нельзя завершить чужую сессию")
  }
  await revokeFamily(familyId)
}

export async function purgeExpired({ now = new Date() } = {}, tx = prisma) {
  const before = addDays(now, -PURGE_AFTER_DAYS)
  const { count } = await tx.refreshToken.deleteMany({
    where: { OR: [{ expiresAt: { lt: before } }, { revokedAt: { lt: before } }] }
  })
  return count
}
