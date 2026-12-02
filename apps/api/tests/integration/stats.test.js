import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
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
