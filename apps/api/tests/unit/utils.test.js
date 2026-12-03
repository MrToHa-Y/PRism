import { describe, expect, it, vi } from "vitest"
import { clearRefreshCookie, REFRESH_COOKIE, setRefreshCookie } from "../../src/utils/cookies.js"
import { randomToken, sha256 } from "../../src/utils/crypto.js"
import * as errors from "../../src/utils/HttpError.js"
import { buildMeta, toSkipTake } from "../../src/utils/pagination.js"
import { publicUserSelect } from "../../src/utils/publicUser.js"
import { addDays, daysBetween, parseDuration, startOfDayUtc } from "../../src/utils/time.js"

describe("crypto", () => {
  it("randomToken даёт base64url нужной длины и каждый раз новый", () => {
    const token = randomToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(randomToken()).not.toBe(token)
    expect(randomToken(16)).toHaveLength(22)
  })

  it("sha256 совпадает с эталоном", () => {
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  })
})

describe("time", () => {
  it("daysBetween считает полные сутки", () => {
    expect(daysBetween("2026-11-18T12:00:00Z", "2026-12-02T11:59:59Z")).toBe(13)
    expect(daysBetween("2026-11-18T12:00:00Z", "2026-12-02T12:00:00Z")).toBe(14)
  })

  it("startOfDayUtc и addDays", () => {
    expect(startOfDayUtc("2026-12-02T23:10:00Z").toISOString()).toBe("2026-12-02T00:00:00.000Z")
    expect(addDays("2026-12-02T00:00:00Z", -60).toISOString()).toBe("2026-10-03T00:00:00.000Z")
  })

  it("parseDuration переводит в секунды и отклоняет мусор", () => {
    expect(parseDuration("30s")).toBe(30)
    expect(parseDuration("15m")).toBe(900)
    expect(parseDuration("1h")).toBe(3600)
    expect(parseDuration("7d")).toBe(604800)
    expect(() => parseDuration("15 minutes")).toThrow("Некорректная длительность")
  })
})

describe("pagination", () => {
  it("toSkipTake и buildMeta", () => {
    expect(toSkipTake({ page: 3, limit: 25 })).toEqual({ skip: 50, take: 25 })
    expect(buildMeta({ page: 1, limit: 25, total: 51 })).toEqual({
      page: 1,
      limit: 25,
      total: 51,
      totalPages: 3
    })
    expect(buildMeta({ page: 1, limit: 25, total: 0 }).totalPages).toBe(0)
  })
})

describe("publicUser", () => {
  it("никогда не выбирает passwordHash", () => {
    expect(publicUserSelect).not.toHaveProperty("passwordHash")
    expect(Object.values(publicUserSelect).every(Boolean)).toBe(true)
  })
})

describe("HttpError", () => {
  it("фабрики дают нужные статусы и коды по умолчанию", () => {
    const cases = [
      [errors.badRequest, 400, "VALIDATION_ERROR"],
      [errors.unauthorized, 401, "UNAUTHORIZED"],
      [errors.forbidden, 403, "FORBIDDEN"],
      [errors.notFound, 404, "NOT_FOUND"],
      [errors.conflict, 409, "CONFLICT"],
      [errors.tooMany, 429, "RATE_LIMITED"],
      [errors.badGateway, 502, "GITHUB_UNAVAILABLE"],
      [errors.unavailable, 503, "DB_UNAVAILABLE"]
    ]
    for (const [make, status, code] of cases) {
      const error = make()
      expect(error).toBeInstanceOf(errors.HttpError)
      expect(error).toMatchObject({ status, code })
      expect(error).not.toHaveProperty("details")
    }
    expect(errors.conflict("ANALYSIS_EXISTS", "Уже есть", { analysisId: 5 }).details).toEqual({
      analysisId: 5
    })
  })
})

describe("cookies", () => {
  it("ставит httpOnly refresh-cookie на /api/auth и очищает её с теми же опциями", () => {
    const res = { cookie: vi.fn(), clearCookie: vi.fn() }
    const expires = new Date("2027-01-01T00:00:00Z")
    setRefreshCookie(res, "token", expires)
    expect(res.cookie).toHaveBeenCalledWith(REFRESH_COOKIE, "token", {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: "/api/auth",
      expires
    })
    clearRefreshCookie(res)
    expect(res.clearCookie).toHaveBeenCalledWith("prism_rt", {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: "/api/auth"
    })
  })
})
