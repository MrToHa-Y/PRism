import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { computeScore, finalizeVerdict } from "../../src/analyzer/scoring.js"
import { prisma } from "../../src/config/prisma.js"
import { computePrecision } from "../../src/services/rule.service.js"
import { HISTORY_DAYS, buildDemoHistory, seedDemoHistory } from "../../prisma/seed/demo-history.js"
import { seedReferenceAnalyses } from "../../prisma/seed/reference-analyses.js"
import { seedRepositories } from "../../prisma/seed/repositories.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

async function seedReference() {
  const maintainer = await createUser({ email: "maintainer@prism.local" })
  return seedReferenceAnalyses(prisma, { maintainer })
}

describe("демо-отчёты", () => {
  it("сид прогоняет настоящий конвейер: 6 эталонов со скорами из ТЗ, повторный запуск идемпотентен", async () => {
    const first = await seedReference()
    expect(first.map((item) => [item.key, item.score, item.verdict])).toEqual([
      ["openfield/tinyparse#412", 8, "CLEAN"],
      ["openfield/tinyparse#418", 14, "CLEAN"],
      ["openfield/tinyparse#421", 41, "REVIEW"],
      ["openfield/tinyparse#425", 66, "SLOP"],
      ["openfield/tinyparse#427", 78, "SLOP"],
      ["openfield/kvcache#88", 72, "SLOP"]
    ])
    const maintainer = await prisma.user.findUnique({ where: { email: "maintainer@prism.local" } })
    await seedReferenceAnalyses(prisma, { maintainer })
    expect(await prisma.analysis.count({ where: { isReference: true } })).toBe(6)
  })

  it("GET /demo/analyses без авторизации — 6 эталонов", async () => {
    await seedReference()
    const res = await api().get("/api/demo/analyses").expect(200)
    expect(res.body).toHaveLength(6)
    expect(res.body.map((item) => item.score)).toEqual([8, 14, 41, 66, 78, 72])
  })

  it("GET /demo/analyses/:id — отчёт без данных людей; не эталон → 404", async () => {
    await seedReference()
    const reference = await prisma.analysis.findFirst({ where: { prNumber: 421 } })
    const res = await api().get(`/api/demo/analyses/${reference.id}`).expect(200)
    expect(res.body).toMatchObject({
      score: 41,
      verdict: "REVIEW",
      createdBy: null,
      decidedBy: null
    })
    expect(res.body.aiTraces).toEqual(["Co-Authored-By: Copilot"])
    expect(res.body.signals.find((signal) => signal.rule.code === "LLM_DESC_MISMATCH").points).toBe(
      8
    )
    const user = await createUser()
    const plain = await createAnalysis(user, await createRepository(user))
    await api().get(`/api/demo/analyses/${plain.id}`).expect(404)
  })

  it("эталоны видны только публично: кабинет, дашборд и репозитории начинаются с нуля", async () => {
    const maintainer = await createUser({ email: "maintainer@prism.local" })
    await seedReferenceAnalyses(prisma, { maintainer })
    const admin = await createAdmin()
    for (const user of [maintainer, admin]) {
      const { accessToken } = await loginAs(app, user)
      const auth = authHeader(accessToken)
      const list = await api().get("/api/analyses").set(auth).expect(200)
      expect(list.body.meta.total).toBe(0)
      const overview = await api().get("/api/stats/overview?days=30").set(auth).expect(200)
      expect(overview.body.total).toBe(0)
      const repositories = await api().get("/api/repositories").set(auth).expect(200)
      expect(repositories.body.data).toEqual([])
    }
    const precision = await computePrecision()
    expect(precision.every((rule) => rule.n === 0)).toBe(true)
    await api().get("/api/demo/analyses").expect(200)
  })
})

describe("эталоны и рабочие анализы", () => {
  it("эталон того же коммита не мешает пользователю проанализировать PR #5", async () => {
    await seedReference()
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    const prUrl = "https://github.com/openfield/tinyparse/pull/427"
    const res = await api().post("/api/analyses").set(authHeader(accessToken)).send({ prUrl })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ score: 78, isReference: false })
    const again = await api().post("/api/analyses").set(authHeader(accessToken)).send({ prUrl })
    expect(again.status).toBe(409)
    expect(again.body.error.details[0].analysisId).toBe(res.body.id)
  })
})

describe("демо-вход", () => {
  it("при выключенном DEMO_MODE → 404 FEATURE_DISABLED", async () => {
    const res = await api().post("/api/auth/demo-login")
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe("FEATURE_DISABLED")
  })
})

describe("демо-история за 60 дней", () => {
  const NOW = new Date("2026-12-03T12:00:00.000Z")

  async function seedBase() {
    const maintainer = await createUser({ email: "maintainer@prism.local" })
    const repositories = await seedRepositories(prisma, { maintainer })
    const rules = await prisma.rule.findMany()
    return { maintainer, repositories, rules }
  }

  it("генератор детерминирован: тот же день — те же данные; распределения по ТЗ", async () => {
    const { maintainer, repositories, rules } = await seedBase()
    const input = { repositories, rules, maintainerId: maintainer.id, now: NOW }
    const first = buildDemoHistory(input)
    const second = buildDemoHistory(input)
    expect(second).toEqual(first)
    const nextDay = buildDemoHistory({ ...input, now: new Date(NOW.getTime() + 86400000) })
    expect(nextDay.map((record) => record.data.headSha)).toEqual(
      first.map((record) => record.data.headSha)
    )
    expect(first.length).toBeGreaterThanOrEqual(240)
    expect(first.length).toBeLessThanOrEqual(330)

    const rows = first.map((record) => record.data)
    const from = new Date(NOW.getTime() - HISTORY_DAYS * 24 * 3600 * 1000)
    expect(rows.every((row) => row.createdAt <= NOW && row.createdAt >= from)).toBe(true)
    const days = new Set(rows.map((row) => row.createdAt.toISOString().slice(0, 10)))
    expect(days.size).toBe(HISTORY_DAYS)

    const share = (predicate) => rows.filter(predicate).length / rows.length
    const byRepo = (name) => share((row) => row.prKey.startsWith(`${name}#`))
    expect(byRepo("openfield/tinyparse")).toBeGreaterThan(0.45)
    expect(byRepo("openfield/tinyparse")).toBeLessThan(0.65)
    expect(byRepo("openfield/kvcache")).toBeGreaterThan(0.2)
    expect(byRepo("mrtoha/prism")).toBeLessThan(0.25)
    expect(share((row) => row.trigger === "WEBHOOK")).toBeGreaterThan(0.6)
    expect(share((row) => row.trigger === "WEBHOOK")).toBeLessThan(0.8)
    expect(share((row) => row.decision !== "PENDING")).toBeGreaterThan(0.45)
    expect(share((row) => row.decision !== "PENDING")).toBeLessThan(0.65)
    expect(share((row) => row.verdict === "SLOP")).toBeGreaterThan(0.1)
    expect(share((row) => row.verdict === "CLEAN")).toBeGreaterThan(0.5)
    expect(rows.every((row) => row.durationMs >= 900 && row.durationMs <= 3200)).toBe(true)
    expect(new Set(rows.map((row) => row.prKey)).size).toBe(rows.length)

    const firstWeek = rows.filter((row) => row.createdAt < new Date(from.getTime() + 14 * 86400000))
    const lastWeek = rows.filter((row) => row.createdAt >= new Date(NOW.getTime() - 14 * 86400000))
    expect(lastWeek.length).toBeGreaterThan(firstWeek.length)
  })

  it("скор и вердикт посчитаны формулой движка по сохранённым сигналам", async () => {
    const { maintainer, repositories, rules } = await seedBase()
    const records = buildDemoHistory({ repositories, rules, maintainerId: maintainer.id, now: NOW })
    const byId = new Map(rules.map((rule) => [rule.id, rule]))
    for (const { data } of records.slice(0, 60)) {
      const signals = data.signals.map((signal) => ({
        ...signal,
        category: byId.get(signal.ruleId).category
      }))
      for (const signal of signals) {
        expect(signal.points).toBe(
          Math.round(byId.get(signal.ruleId).weight * signal.strength * 10) / 10
        )
      }
      const { score } = computeScore(signals)
      expect(data.score).toBe(score)
      expect(data.verdict).toBe(finalizeVerdict(score, { reviewThreshold: 30, slopThreshold: 60 }))
      expect(data.metrics.accountAgeDays).toEqual(expect.any(Number))
    }
  })

  it("сид идемпотентен, эталоны не трогает, статистика и тренды видят историю", async () => {
    const { maintainer } = await seedBase()
    const now = new Date()
    await seedReferenceAnalyses(prisma, { maintainer })
    const first = await seedDemoHistory(prisma, { users: { maintainer }, now })
    expect(first.replaced).toBe(0)
    const snapshot = await prisma.analysis.findMany({
      where: { isReference: false },
      select: { prKey: true, score: true, verdict: true, decision: true, headSha: true },
      orderBy: { prKey: "asc" }
    })
    const second = await seedDemoHistory(prisma, { users: { maintainer }, now })
    expect(second).toEqual({ created: first.created, replaced: first.created })
    const again = await prisma.analysis.findMany({
      where: { isReference: false },
      select: { prKey: true, score: true, verdict: true, decision: true, headSha: true },
      orderBy: { prKey: "asc" }
    })
    expect(again).toEqual(snapshot)
    expect(await prisma.analysis.count({ where: { isReference: true } })).toBe(6)
    const signalsAfterSecond = await prisma.analysisSignal.count({
      where: { analysis: { isReference: false } }
    })
    await seedDemoHistory(prisma, { users: { maintainer }, now })
    expect(await prisma.analysisSignal.count({ where: { analysis: { isReference: false } } })).toBe(
      signalsAfterSecond
    )

    const auth = authHeader((await loginAs(app, maintainer)).accessToken)
    const trends = await api().get("/api/stats/trends?days=60").set(auth).expect(200)
    const inTrends = trends.body.reduce((sum, day) => sum + day.CLEAN + day.REVIEW + day.SLOP, 0)
    expect(inTrends).toBeGreaterThanOrEqual(first.created)
    const overview = await api().get("/api/stats/overview?days=30").set(auth).expect(200)
    expect(overview.body.total).toBeGreaterThan(100)
    expect(overview.body.pendingReview).toBeGreaterThan(0)
  })

  it("точность правил правдоподобна: есть правило с точностью ниже 50%", async () => {
    const { maintainer } = await seedBase()
    await seedDemoHistory(prisma, { users: { maintainer }, now: NOW })
    const precision = await computePrecision()
    const low = precision.filter((row) => row.lowPrecision)
    expect(low.length).toBeGreaterThanOrEqual(1)
    expect(low.length).toBeLessThanOrEqual(2)
    const phrases = precision.find((row) => row.code === "DESC_LLM_PHRASES")
    expect(phrases.enoughData).toBe(true)
    expect(phrases.precision).toBeGreaterThan(0.6)
  })

  it("симулятор на сиде: сдвиг веса DESC_LLM_PHRASES даёт ненулевые изменения", async () => {
    const { maintainer } = await seedBase()
    await seedDemoHistory(prisma, { users: { maintainer }, now: new Date() })
    const admin = await createAdmin()
    const auth = authHeader((await loginAs(app, admin)).accessToken)
    const unchanged = await api().post("/api/rules/simulate").set(auth).send({}).expect(200)
    expect(unchanged.body.changed).toBe(0)
    const raised = await api()
      .post("/api/rules/simulate")
      .set(auth)
      .send({ weights: { DESC_LLM_PHRASES: 25 } })
      .expect(200)
    expect(raised.body.sampleSize).toBeGreaterThan(100)
    expect(raised.body.changed).toBeGreaterThan(0)
    expect(raised.body.after.SLOP).toBeGreaterThan(raised.body.before.SLOP)
    expect(raised.body.changes.length).toBeGreaterThan(0)
  })
})
