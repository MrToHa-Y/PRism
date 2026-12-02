import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
import { seedReferenceAnalyses } from "../../prisma/seed/reference-analyses.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAnalysis, createRepository, createUser } from "../helpers/factories.js"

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
