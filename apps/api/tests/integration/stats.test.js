import { Redis } from "ioredis"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { env } from "../../src/config/env.js"
import { prisma } from "../../src/config/prisma.js"
import { closeRedis, getRedis, waitForRedis } from "../../src/config/redis.js"
import {
  STATS_VERSION_KEY,
  computeTrends,
  statsCacheKey
} from "../../src/services/stats.service.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

async function signedIn(factory = createUser) {
  const user = await factory()
  return { user, auth: authHeader((await loginAs(app, user)).accessToken) }
}

async function addSignal(analysis, code, points = 5) {
  const rule = await prisma.rule.findUnique({ where: { code } })
  return prisma.analysisSignal.create({
    data: { analysisId: analysis.id, ruleId: rule.id, strength: 1, points, evidence: "test" }
  })
}

const done = (overrides) => ({ status: "DONE", durationMs: 1000, ...overrides })

const DAY = 24 * 3600 * 1000
const TEST_REDIS_URL = process.env.REDIS_URL_TEST ?? "redis://localhost:6379/15"

async function redisReachable() {
  const probe = new Redis(TEST_REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 500,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null
  })
  probe.on("error", () => {})
  try {
    await probe.connect()
    return (await probe.ping()) === "PONG"
  } catch {
    return false
  } finally {
    probe.disconnect()
  }
}

const redisAvailable = await redisReachable()

describe("GET /api/stats/overview", () => {
  it("считает вердикты, решения, медиану, гистограмму и топ сигналов в области видимости", async () => {
    const { user, auth } = await signedIn()
    const repository = await createRepository(user)
    const slop = await createAnalysis(
      user,
      repository,
      done({
        score: 78,
        verdict: "SLOP",
        decision: "CONFIRMED_SLOP",
        durationMs: 3000,
        categoryPoints: { author: 30, description: 48 }
      })
    )
    const review = await createAnalysis(
      user,
      repository,
      done({
        score: 41,
        verdict: "REVIEW",
        durationMs: 2000,
        categoryPoints: { description: 41 }
      })
    )
    await createAnalysis(
      user,
      repository,
      done({ score: 8, verdict: "CLEAN", decision: "ACCEPTED" })
    )
    await createAnalysis(
      user,
      repository,
      done({
        score: 66,
        verdict: "SLOP",
        decision: "FALSE_POSITIVE",
        durationMs: 4000
      })
    )
    await createAnalysis(user, repository, { status: "RUNNING" })
    await createAnalysis(
      user,
      repository,
      done({
        score: 90,
        verdict: "SLOP",
        createdAt: new Date(Date.now() - 45 * 24 * 3600 * 1000)
      })
    )
    await addSignal(slop, "DESC_LLM_PHRASES")
    await addSignal(review, "DESC_LLM_PHRASES")
    await addSignal(slop, "AUTHOR_PR_BURST")
    const other = await createUser()
    await createAnalysis(other, await createRepository(other), done({ score: 99, verdict: "SLOP" }))

    const res = await api().get("/api/stats/overview?days=30").set(auth).expect(200)
    expect(res.body).toMatchObject({
      total: 4,
      verdicts: { CLEAN: 1, REVIEW: 1, SLOP: 2 },
      slopShare: 0.5,
      decisions: { PENDING: 1, CONFIRMED_SLOP: 1, FALSE_POSITIVE: 1, ACCEPTED: 1 },
      pendingReview: 1,
      falsePositiveRate: 0.5,
      medianDurationMs: 2500,
      inProgress: 1,
      previous: { total: 1, slopShare: 1, falsePositiveRate: null }
    })
    expect(res.body.avgCategoryPoints).toMatchObject({ author: 7.5, description: 22.3, llm: 0 })
    expect(res.body.topSignals[0]).toMatchObject({ code: "DESC_LLM_PHRASES", count: 2 })
    expect(res.body.scoreHistogram).toHaveLength(20)
    expect(res.body.scoreHistogram[19]).toEqual({ from: 95, to: 100, count: 0 })
    expect(res.body.scoreHistogram.reduce((sum, bin) => sum + bin.count, 0)).toBe(4)
    expect(res.body.period.days).toBe(30)
  })

  it("фильтр по репозиторию, admin видит всё, пустая выборка", async () => {
    const { user, auth } = await signedIn()
    const first = await createRepository(user)
    const second = await createRepository(user)
    await createAnalysis(user, first, done({ score: 10, verdict: "CLEAN" }))
    await createAnalysis(user, second, done({ score: 70, verdict: "SLOP" }))
    const filtered = await api().get(`/api/stats/overview?repositoryId=${second.id}`).set(auth)
    expect(filtered.body.total).toBe(1)
    const admin = await signedIn(createAdmin)
    expect((await api().get("/api/stats/overview").set(admin.auth)).body.total).toBe(2)
    const empty = await signedIn()
    const res = await api().get("/api/stats/overview").set(empty.auth).expect(200)
    expect(res.body).toMatchObject({
      total: 0,
      slopShare: 0,
      falsePositiveRate: null,
      medianDurationMs: null
    })
    await api().get("/api/stats/overview?days=3").set(auth).expect(400)
  })
})

describe("GET /api/stats/rules", () => {
  it("точность правил по решениям (admin)", async () => {
    const { user } = await signedIn()
    const admin = await signedIn(createAdmin)
    const repository = await createRepository(user)
    for (let i = 0; i < 9; i += 1) {
      const analysis = await createAnalysis(user, repository, done({ decision: "CONFIRMED_SLOP" }))
      await addSignal(analysis, "DESC_EMOJI")
    }
    for (let i = 0; i < 3; i += 1) {
      const analysis = await createAnalysis(user, repository, done({ decision: "FALSE_POSITIVE" }))
      await addSignal(analysis, "DESC_EMOJI")
      await addSignal(analysis, "DIFF_NO_TESTS")
    }
    const res = await api().get("/api/stats/rules").set(admin.auth).expect(200)
    expect(res.body).toHaveLength(20)
    expect(res.body.find((row) => row.code === "DESC_EMOJI")).toMatchObject({
      tp: 9,
      fp: 3,
      n: 12,
      precision: 0.75,
      enoughData: true,
      lowPrecision: false
    })
    expect(res.body.find((row) => row.code === "DIFF_NO_TESTS")).toMatchObject({
      tp: 0,
      fp: 3,
      precision: 0,
      enoughData: false,
      lowPrecision: false
    })
    expect(res.body.find((row) => row.code === "AGENT_TRACE")).toMatchObject({
      n: 0,
      precision: null
    })
  })

  it("user → 403", async () => {
    const { auth } = await signedIn()
    await api().get("/api/stats/rules").set(auth).expect(403)
  })
})

describe("GET /api/stats/trends", () => {
  it("все дни периода, пустые дни — нули, только DONE и только своё", async () => {
    const { user, auth } = await signedIn()
    const repository = await createRepository(user)
    const now = Date.now()
    await createAnalysis(user, repository, done({ score: 10, verdict: "CLEAN" }))
    await createAnalysis(user, repository, done({ score: 70, verdict: "SLOP" }))
    await createAnalysis(
      user,
      repository,
      done({ score: 40, verdict: "REVIEW", createdAt: new Date(now - 2 * DAY) })
    )
    await createAnalysis(user, repository, { status: "FAILED", createdAt: new Date(now - DAY) })
    await createAnalysis(
      user,
      repository,
      done({ score: 50, verdict: "REVIEW", createdAt: new Date(now - 40 * DAY) })
    )
    const other = await createUser()
    await createAnalysis(other, await createRepository(other), done({ score: 99, verdict: "SLOP" }))

    const res = await api().get("/api/stats/trends?days=7").set(auth).expect(200)
    expect(res.body).toHaveLength(8)
    const today = new Date(now).toISOString().slice(0, 10)
    const twoDaysAgo = new Date(now - 2 * DAY).toISOString().slice(0, 10)
    const weekAgo = new Date(now - 7 * DAY).toISOString().slice(0, 10)
    expect(res.body[0].date).toBe(weekAgo)
    expect(res.body.at(-1)).toEqual({ date: today, CLEAN: 1, REVIEW: 0, SLOP: 1 })
    expect(res.body.find((row) => row.date === twoDaysAgo)).toEqual({
      date: twoDaysAgo,
      CLEAN: 0,
      REVIEW: 1,
      SLOP: 0
    })
    const total = res.body.reduce((sum, row) => sum + row.CLEAN + row.REVIEW + row.SLOP, 0)
    expect(total).toBe(3)
    expect(res.body.filter((row) => row.CLEAN + row.REVIEW + row.SLOP === 0)).toHaveLength(6)
  })

  it("фильтр по репозиторию, admin видит всё, валидация", async () => {
    const { user, auth } = await signedIn()
    const first = await createRepository(user)
    const second = await createRepository(user)
    await createAnalysis(user, first, done({ score: 10, verdict: "CLEAN" }))
    await createAnalysis(user, second, done({ score: 70, verdict: "SLOP" }))
    const filtered = await api().get(`/api/stats/trends?repositoryId=${second.id}`).set(auth)
    expect(filtered.body).toHaveLength(31)
    expect(filtered.body.at(-1)).toMatchObject({ CLEAN: 0, SLOP: 1 })
    const admin = await signedIn(createAdmin)
    const all = await api().get("/api/stats/trends").set(admin.auth).expect(200)
    expect(all.body.at(-1)).toMatchObject({ CLEAN: 1, SLOP: 1 })
    await api().get("/api/stats/trends?days=400").set(auth).expect(400)
    await api().get("/api/stats/trends").expect(401)
  })

  it("границы дней по UTC: 00:00 и 23:59 попадают в свой день", async () => {
    const { user } = await signedIn()
    const repository = await createRepository(user)
    const now = new Date("2026-06-15T12:00:00.000Z")
    const at = (iso) => done({ score: 10, verdict: "CLEAN", createdAt: new Date(iso) })
    await createAnalysis(user, repository, at("2026-06-15T00:00:00.000Z"))
    await createAnalysis(user, repository, at("2026-06-14T23:59:59.000Z"))
    await createAnalysis(user, repository, at("2026-06-07T23:59:59.000Z"))
    const rows = await computeTrends(user, { days: 7 }, now)
    expect(rows.map((row) => row.date)).toEqual([
      "2026-06-08",
      "2026-06-09",
      "2026-06-10",
      "2026-06-11",
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
      "2026-06-15"
    ])
    expect(rows.at(-1).CLEAN).toBe(1)
    expect(rows.at(-2).CLEAN).toBe(1)
    expect(rows.reduce((sum, row) => sum + row.CLEAN, 0)).toBe(2)
  })
})

describe("GET /api/contributors/:login", () => {
  it("профиль автора по анализам в области видимости, без учёта регистра", async () => {
    const { user, auth } = await signedIn()
    const admin = await createAdmin()
    const repository = await createRepository(user)
    await createAnalysis(
      user,
      repository,
      done({
        authorLogin: "Code-Helper-2026",
        authorAvatar: "https://avatars.example/1",
        score: 78,
        verdict: "SLOP",
        decision: "CONFIRMED_SLOP",
        metrics: { accountAgeDays: 14 },
        createdAt: new Date(Date.now() - DAY)
      })
    )
    await createAnalysis(
      user,
      repository,
      done({
        authorLogin: "code-helper-2026",
        score: 41,
        verdict: "REVIEW",
        metrics: { accountAgeDays: 15 }
      })
    )
    await createAnalysis(user, repository, { authorLogin: "code-helper-2026", status: "RUNNING" })
    const other = await createUser()
    await createAnalysis(
      other,
      await createRepository(other),
      done({ authorLogin: "code-helper-2026", score: 99, verdict: "SLOP" })
    )
    await prisma.trustEntry.create({
      data: {
        login: "code-helper-2026",
        status: "DENOUNCED",
        reason: "Массовые PR",
        createdById: admin.id
      }
    })

    const res = await api().get("/api/contributors/CODE-HELPER-2026").set(auth).expect(200)
    expect(res.body).toMatchObject({
      avatarUrl: "https://avatars.example/1",
      accountAgeDays: 15,
      totals: { analyses: 3, avgScore: 59.5 },
      verdicts: { CLEAN: 0, REVIEW: 1, SLOP: 1 },
      decisions: { PENDING: 2, CONFIRMED_SLOP: 1, FALSE_POSITIVE: 0, ACCEPTED: 0 },
      trust: {
        status: "DENOUNCED",
        reason: "Массовые PR",
        createdBy: { id: admin.id, email: admin.email }
      }
    })
    expect(res.body.login.toLowerCase()).toBe("code-helper-2026")
    expect(res.body.analyses).toHaveLength(3)
    expect(res.body.analyses[0]).not.toHaveProperty("metrics")
    expect(JSON.stringify(res.body)).not.toContain("passwordHash")

    const adminAuth = authHeader((await loginAs(app, admin)).accessToken)
    const asAdmin = await api().get("/api/contributors/code-helper-2026").set(adminAuth)
    expect(asAdmin.body.totals.analyses).toBe(4)
  })

  it("без анализов в области видимости → 404, без trust → null, гость → 401", async () => {
    const { user, auth } = await signedIn()
    const other = await createUser()
    await createAnalysis(
      other,
      await createRepository(other),
      done({ authorLogin: "hidden-author", score: 10, verdict: "CLEAN" })
    )
    await api().get("/api/contributors/hidden-author").set(auth).expect(404)
    await api().get("/api/contributors/nobody").set(auth).expect(404)
    const repository = await createRepository(user)
    await createAnalysis(user, repository, { authorLogin: "fresh-author" })
    const res = await api().get("/api/contributors/fresh-author").set(auth).expect(200)
    expect(res.body).toMatchObject({
      accountAgeDays: null,
      avatarUrl: null,
      totals: { analyses: 1, avgScore: null },
      trust: null
    })
    await api().get("/api/contributors/fresh-author").expect(401)
  })
})

describe("GET /api/search", () => {
  it("анализы, авторы и правила по 5, с учётом области видимости", async () => {
    const { user, auth } = await signedIn()
    const repository = await createRepository(user, { name: "tinyparse" })
    for (let i = 0; i < 7; i += 1) {
      await createAnalysis(user, repository, {
        title: `Fix memory leak ${i}`,
        authorLogin: i < 4 ? "leaky-dev" : `leak-${i}`
      })
    }
    const other = await createUser()
    await createAnalysis(other, await createRepository(other), {
      title: "Fix memory leak secret",
      authorLogin: "leak-secret"
    })

    const res = await api().get("/api/search?q=leak").set(auth).expect(200)
    expect(res.body.analyses).toHaveLength(5)
    expect(res.body.analyses.map((item) => item.title)).not.toContain("Fix memory leak secret")
    expect(res.body.authors[0]).toEqual({ login: "leaky-dev", analyses: 4 })
    expect(res.body.authors.map((item) => item.login)).not.toContain("leak-secret")
    expect(res.body.authors).toHaveLength(4)
    expect(res.body.rules).toEqual([])

    const byPrKey = await api().get("/api/search?q=TINYPARSE").set(auth).expect(200)
    expect(byPrKey.body.analyses).toHaveLength(5)
    const rules = await api().get("/api/search?q=desc_").set(auth).expect(200)
    expect(rules.body.rules).toHaveLength(5)
    expect(rules.body.rules[0].code).toMatch(/^DESC_/)
    const byName = await api()
      .get(`/api/search?q=${encodeURIComponent("эмодзи")}`)
      .set(auth)
    expect(byName.body.rules.map((rule) => rule.code)).toContain("DESC_EMOJI")
  })

  it("q от 2 до 100 символов, гость → 401", async () => {
    const { auth } = await signedIn()
    await api().get("/api/search?q=a").set(auth).expect(400)
    await api().get("/api/search").set(auth).expect(400)
    await api()
      .get(`/api/search?q=${"x".repeat(101)}`)
      .set(auth)
      .expect(400)
    await api().get("/api/search?q=ab").expect(401)
  })
})

describe.skipIf(!redisAvailable)("кэш статистики в Redis", () => {
  beforeAll(async () => {
    env.REDIS_URL = TEST_REDIS_URL
    await waitForRedis()
  })

  afterAll(async () => {
    await getRedis()?.flushdb()
    await closeRedis()
    env.REDIS_URL = ""
  })

  it("ответ кэшируется на 60 с по пользователю и параметрам, решение сбрасывает версию", async () => {
    await getRedis().flushdb()
    const { user, auth } = await signedIn()
    const repository = await createRepository(user)
    const analysis = await createAnalysis(user, repository, done({ score: 70, verdict: "SLOP" }))

    const first = await api().get("/api/stats/overview").set(auth).expect(200)
    expect(first.body.total).toBe(1)
    const key = statsCacheKey("overview", user, { days: 30 }, "0")
    expect(await getRedis().ttl(key)).toBeGreaterThan(55)

    await createAnalysis(user, repository, done({ score: 10, verdict: "CLEAN" }))
    const cached = await api().get("/api/stats/overview").set(auth).expect(200)
    expect(cached.body.total).toBe(1)
    const otherDays = await api().get("/api/stats/overview?days=60").set(auth).expect(200)
    expect(otherDays.body.total).toBe(2)

    await api()
      .patch(`/api/analyses/${analysis.id}`)
      .set(auth)
      .send({ decision: "CONFIRMED_SLOP" })
      .expect(200)
    expect(await getRedis().get(STATS_VERSION_KEY)).toBe("1")
    const fresh = await api().get("/api/stats/overview").set(auth).expect(200)
    expect(fresh.body.total).toBe(2)
    expect(fresh.body.decisions.CONFIRMED_SLOP).toBe(1)

    const trendsFirst = await api().get("/api/stats/trends").set(auth).expect(200)
    await createAnalysis(user, repository, done({ score: 40, verdict: "REVIEW" }))
    const trendsCached = await api().get("/api/stats/trends").set(auth).expect(200)
    expect(trendsCached.body).toEqual(trendsFirst.body)
  })

  it("admin и user — разные ключи; удаление анализа сбрасывает версию", async () => {
    await getRedis().flushdb()
    const { user, auth } = await signedIn()
    const admin = await createAdmin()
    expect(statsCacheKey("overview", admin, { days: 30 }, "3")).toBe(
      "stats:overview:admin:30:all:v3"
    )
    expect(statsCacheKey("trends", user, { days: 7, repositoryId: 5 }, "3")).toBe(
      `stats:trends:user:${user.id}:7:5:v3`
    )
    const repository = await createRepository(user)
    const analysis = await createAnalysis(user, repository, done({ score: 70, verdict: "SLOP" }))
    expect((await api().get("/api/stats/overview").set(auth)).body.total).toBe(1)
    await api().delete(`/api/analyses/${analysis.id}`).set(auth).expect(204)
    expect((await api().get("/api/stats/overview").set(auth)).body.total).toBe(0)
  })

  it("завершённый анализ сбрасывает версию (синхронный конвейер)", async () => {
    await getRedis().flushdb()
    const { auth } = await signedIn()
    await api()
      .post("/api/analyses")
      .set(auth)
      .send({ prUrl: "https://github.com/openfield/tinyparse/pull/412" })
      .expect(201)
    expect(Number(await getRedis().get(STATS_VERSION_KEY))).toBeGreaterThanOrEqual(1)
  })
})
