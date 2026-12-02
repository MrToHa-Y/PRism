import { describe, expect, it } from "vitest"
import { prisma } from "../../src/config/prisma.js"
import {
  currentFamilyId,
  issueRefreshToken,
  listSessions,
  maskIp,
  purgeExpired,
  revokeAllForUser,
  revokeSession,
  rotateRefreshToken
} from "../../src/services/token.service.js"
import { sha256 } from "../../src/utils/crypto.js"
import { addDays } from "../../src/utils/time.js"
import { createUser } from "../helpers/factories.js"

const META = { userAgent: "Mozilla/5.0 Test", ip: "203.0.113.42", requestId: "req-1" }

function codeOf(promise) {
  return promise.then(
    () => "resolved",
    (error) => error.code
  )
}

describe("issueRefreshToken", () => {
  it("хранит только sha256, новая семья, срок 30 дней, браузер и IP", async () => {
    const user = await createUser()
    const { token, record } = await issueRefreshToken(user.id, META)
    expect(token).toMatch(/^[\w-]{43}$/)
    expect(record.tokenHash).toBe(sha256(token))
    expect(record.tokenHash).not.toContain(token)
    expect(record.familyId).toMatch(/^[0-9a-f-]{36}$/)
    expect(record).toMatchObject({
      userAgent: "Mozilla/5.0 Test",
      ip: "203.0.113.42",
      usedAt: null
    })
    const days = (record.expiresAt - record.createdAt) / 86400000
    expect(Math.round(days)).toBe(30)
  })

  it("каждый вход — новая семья, длинный User-Agent обрезается", async () => {
    const user = await createUser()
    const first = await issueRefreshToken(user.id, { userAgent: "x".repeat(2000) })
    const second = await issueRefreshToken(user.id, {})
    expect(first.record.familyId).not.toBe(second.record.familyId)
    expect(first.record.userAgent).toHaveLength(512)
    expect(second.record).toMatchObject({ userAgent: null, ip: null })
  })
})

describe("rotateRefreshToken", () => {
  it("помечает старый использованным и выдаёт новый в той же семье", async () => {
    const user = await createUser()
    const { token, record } = await issueRefreshToken(user.id, META)
    const rotated = await rotateRefreshToken(token, { ...META, ip: "198.51.100.7" })
    expect(rotated.userId).toBe(user.id)
    expect(rotated.familyId).toBe(record.familyId)
    expect(rotated.token).not.toBe(token)
    expect(rotated.record).toMatchObject({ familyId: record.familyId, ip: "198.51.100.7" })
    const old = await prisma.refreshToken.findUnique({ where: { id: record.id } })
    expect(old.usedAt).toBeInstanceOf(Date)
    expect(await rotateRefreshToken(rotated.token, META)).toMatchObject({
      familyId: record.familyId
    })
  })

  it("пустой, неизвестный и истёкший токен → TOKEN_INVALID с очисткой cookie", async () => {
    const user = await createUser()
    const { token, record } = await issueRefreshToken(user.id, META)
    await prisma.refreshToken.update({
      where: { id: record.id },
      data: { expiresAt: new Date(Date.now() - 1000) }
    })
    for (const value of [null, "", "unknown-token", token]) {
      const error = await rotateRefreshToken(value, META).catch((e) => e)
      expect(error).toMatchObject({ status: 401, code: "TOKEN_INVALID", clearCookie: true })
    }
  })

  it("повтор использованного токена → TOKEN_REUSE, вся семья отозвана, аудит", async () => {
    const user = await createUser()
    const { token, record } = await issueRefreshToken(user.id, META)
    const other = await issueRefreshToken(user.id, META)
    const rotated = await rotateRefreshToken(token, META)
    await prisma.refreshToken.update({
      where: { id: record.id },
      data: { usedAt: new Date(Date.now() - 60000) }
    })
    const error = await rotateRefreshToken(token, META).catch((e) => e)
    expect(error).toMatchObject({ status: 401, code: "TOKEN_REUSE", clearCookie: true })
    const family = await prisma.refreshToken.findMany({ where: { familyId: record.familyId } })
    expect(family).toHaveLength(2)
    expect(family.every((row) => row.revokedAt)).toBe(true)
    expect(await codeOf(rotateRefreshToken(rotated.token, META))).toBe("TOKEN_REUSE")
    const untouched = await prisma.refreshToken.findUnique({ where: { id: other.record.id } })
    expect(untouched.revokedAt).toBeNull()
    const entry = await prisma.auditLog.findFirst({ where: { action: "auth.token_reuse" } })
    expect(entry).toMatchObject({ actorId: user.id, entity: "User", entityId: String(user.id) })
    expect(entry.after).toMatchObject({ familyId: record.familyId, ip: "203.0.113.42" })
  })

  it("окно 10 секунд: преемник не использован → TOKEN_INVALID без отзыва и без очистки cookie", async () => {
    const user = await createUser()
    const { token, record } = await issueRefreshToken(user.id, META)
    const rotated = await rotateRefreshToken(token, META)
    const error = await rotateRefreshToken(token, META).catch((e) => e)
    expect(error).toMatchObject({ status: 401, code: "TOKEN_INVALID", clearCookie: false })
    const family = await prisma.refreshToken.findMany({ where: { familyId: record.familyId } })
    expect(family.some((row) => row.revokedAt)).toBe(false)
    expect(await rotateRefreshToken(rotated.token, META)).toMatchObject({ userId: user.id })
  })

  it("окно 10 секунд не спасает, если преемник уже использован", async () => {
    const user = await createUser()
    const { token } = await issueRefreshToken(user.id, META)
    const second = await rotateRefreshToken(token, META)
    await rotateRefreshToken(second.token, META)
    expect(await codeOf(rotateRefreshToken(token, META))).toBe("TOKEN_REUSE")
  })

  it("отозванный токен (после выхода) → TOKEN_REUSE", async () => {
    const user = await createUser()
    const { token, record } = await issueRefreshToken(user.id, META)
    await prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } })
    expect(await codeOf(rotateRefreshToken(token, META))).toBe("TOKEN_REUSE")
  })

  it("два одновременных refresh одним токеном: один успешен, второй в окне благодати", async () => {
    const user = await createUser()
    const { token, record } = await issueRefreshToken(user.id, META)
    const results = await Promise.allSettled([
      rotateRefreshToken(token, META),
      rotateRefreshToken(token, META)
    ])
    const ok = results.filter((result) => result.status === "fulfilled")
    const failed = results.filter((result) => result.status === "rejected")
    expect(ok).toHaveLength(1)
    expect(failed).toHaveLength(1)
    expect(failed[0].reason.code).toBe("TOKEN_INVALID")
    const family = await prisma.refreshToken.findMany({ where: { familyId: record.familyId } })
    expect(family).toHaveLength(2)
    expect(family.some((row) => row.revokedAt)).toBe(false)
  })
})

describe("сессии", () => {
  it("listSessions: по одной строке на семью, начало сессии, маска IP, current", async () => {
    const user = await createUser()
    const first = await issueRefreshToken(user.id, META)
    const rotated = await rotateRefreshToken(first.token, { ...META, ip: "203.0.113.99" })
    const second = await issueRefreshToken(user.id, { userAgent: "curl/8", ip: "::ffff:10.0.0.5" })
    const revoked = await issueRefreshToken(user.id, META)
    await prisma.refreshToken.update({
      where: { id: revoked.record.id },
      data: { revokedAt: new Date() }
    })
    const expired = await issueRefreshToken(user.id, META)
    await prisma.refreshToken.update({
      where: { id: expired.record.id },
      data: { expiresAt: new Date(Date.now() - 1000) }
    })
    const foreign = await createUser()
    await issueRefreshToken(foreign.id, META)

    const list = await listSessions(user.id, first.record.familyId)
    expect(list).toHaveLength(2)
    const current = list.find((session) => session.current)
    expect(current).toMatchObject({
      familyId: first.record.familyId,
      ip: "203.0.113.x",
      userAgent: "Mozilla/5.0 Test",
      createdAt: first.record.createdAt,
      lastUsedAt: rotated.record.createdAt
    })
    expect(list.find((session) => !session.current)).toMatchObject({
      familyId: second.record.familyId,
      ip: "10.0.0.x",
      userAgent: "curl/8"
    })
    expect(await listSessions(foreign.id + 100)).toEqual([])
  })

  it("currentFamilyId: своя cookie → семья, чужая или пустая → null", async () => {
    const user = await createUser()
    const other = await createUser()
    const { token, record } = await issueRefreshToken(user.id, META)
    expect(await currentFamilyId(token, user.id)).toBe(record.familyId)
    expect(await currentFamilyId(token, other.id)).toBeNull()
    expect(await currentFamilyId(undefined, user.id)).toBeNull()
  })

  it("revokeSession: своя отзывается, чужая 403, неизвестная 404", async () => {
    const user = await createUser()
    const other = await createUser()
    const { record } = await issueRefreshToken(user.id, META)
    expect(await codeOf(revokeSession(other.id, record.familyId))).toBe("FORBIDDEN")
    expect(await codeOf(revokeSession(user.id, "no-such-family"))).toBe("NOT_FOUND")
    await revokeSession(user.id, record.familyId)
    const row = await prisma.refreshToken.findUnique({ where: { id: record.id } })
    expect(row.revokedAt).toBeInstanceOf(Date)
  })

  it("revokeAllForUser отзывает все семьи, кроме указанной", async () => {
    const user = await createUser()
    const keep = await issueRefreshToken(user.id, META)
    await issueRefreshToken(user.id, META)
    await issueRefreshToken(user.id, META)
    const { count } = await revokeAllForUser(user.id, keep.record.familyId)
    expect(count).toBe(2)
    const sessions = await listSessions(user.id)
    expect(sessions.map((session) => session.familyId)).toEqual([keep.record.familyId])
    await revokeAllForUser(user.id)
    expect(await listSessions(user.id)).toEqual([])
  })

  it("purgeExpired удаляет истёкшие и отозванные больше 7 дней назад", async () => {
    const user = await createUser()
    const now = new Date()
    const old = await issueRefreshToken(user.id, META)
    const recent = await issueRefreshToken(user.id, META)
    const active = await issueRefreshToken(user.id, META)
    await prisma.refreshToken.update({
      where: { id: old.record.id },
      data: { revokedAt: addDays(now, -8) }
    })
    await prisma.refreshToken.update({
      where: { id: recent.record.id },
      data: { expiresAt: addDays(now, -3) }
    })
    expect(await purgeExpired({ now })).toBe(1)
    const left = await prisma.refreshToken.findMany({
      select: { id: true },
      orderBy: { id: "asc" }
    })
    expect(left.map(({ id }) => id)).toEqual([recent.record.id, active.record.id])
  })

  it("maskIp: IPv4, IPv4 в IPv6, IPv6, пусто", () => {
    expect(maskIp("192.168.1.77")).toBe("192.168.1.x")
    expect(maskIp("::ffff:127.0.0.1")).toBe("127.0.0.x")
    expect(maskIp("2001:db8::1")).toBe("2001:db8::x")
    expect(maskIp("localhost")).toBe("x")
    expect(maskIp(null)).toBeNull()
  })
})
