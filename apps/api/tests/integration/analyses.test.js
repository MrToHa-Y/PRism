import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
import { clearRulesCache } from "../../src/services/rule.service.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

const PR5 = "https://github.com/openfield/tinyparse/pull/427"
const PR1 = "https://github.com/openfield/tinyparse/pull/412"
const PR6 = "https://github.com/openfield/kvcache/pull/88"

async function signedIn(factory = createUser) {
  const user = await factory()
  return { user, auth: authHeader((await loginAs(app, user)).accessToken) }
}

function analyze(auth, prUrl) {
  return api().post("/api/analyses").set(auth).send({ prUrl })
}

describe("POST /api/analyses", () => {
  it("синхронный режим: PR #5 → 201 DONE, скор 78, сигналы с правилами", async () => {
    const { user, auth } = await signedIn()
    const res = await analyze(auth, `${PR5}/files`)
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      prKey: "openfield/tinyparse#427",
      prUrl: PR5,
      status: "DONE",
      stage: "DONE",
      trigger: "MANUAL",
      score: 78,
      verdict: "SLOP",
      llmStatus: "DONE",
      authorLogin: "code-helper-2026",
      engineVersion: "1.0.0",
      repository: { fullName: "openfield/tinyparse", reviewThreshold: 30, slopThreshold: 60 },
      createdBy: { id: user.id, email: user.email }
    })
    expect(res.body.llmOpinion).toMatchObject({ claimsMatchDiff: false, confidence: 0.33 })
    expect(res.body.categoryPoints).toEqual({
      author: 30,
      description: 23,
      commits: 5,
      diff: 10,
      branch: 5,
      traces: 0,
      llm: 5
    })
    expect(res.body.signals).toHaveLength(10)
    expect(res.body.signals[0]).toMatchObject({
      points: 17,
      rule: { code: "AUTHOR_PR_BURST", category: "author", weight: 20 }
    })
    expect(res.body.signals.every((signal) => signal.rule.howToAvoid)).toBe(true)
    expect(res.body.notTriggered.map((rule) => rule.code)).toContain("DESC_EMPTY")
    expect(res.body.notTriggered).toHaveLength(10)
    expect(res.body.metrics).toMatchObject({ filesChanged: 3, commentRatio: 0.52 })
    expect(res.body.durationMs).toBeGreaterThanOrEqual(0)
  })

  it("создаёт репозиторий, если его нет, с addedById = автор запроса", async () => {
    const { user, auth } = await signedIn()
    await analyze(auth, PR6).expect(201)
    const repository = await prisma.repository.findUnique({
      where: { fullName: "openfield/kvcache" }
    })
    expect(repository).toMatchObject({ owner: "openfield", name: "kvcache", addedById: user.id })
  })

  it("повтор того же коммита → 409 ANALYSIS_EXISTS с analysisId", async () => {
    const { auth } = await signedIn()
    const first = await analyze(auth, PR1).expect(201)
    const second = await analyze(auth, PR1)
    expect(second.status).toBe(409)
    expect(second.body.error.code).toBe("ANALYSIS_EXISTS")
    expect(second.body.error.details[0].analysisId).toBe(first.body.id)
  })

  it("неизвестный PR → 404 PR_NOT_FOUND, мусорная ссылка → 400", async () => {
    const { auth } = await signedIn()
    const missing = await analyze(auth, "https://github.com/openfield/tinyparse/pull/999")
    expect(missing.status).toBe(404)
    expect(missing.body.error.code).toBe("PR_NOT_FOUND")
    const bad = await analyze(auth, "https://gitlab.com/a/b/merge_requests/1")
    expect(bad.status).toBe(400)
    expect(bad.body.error.details[0].path).toBe("prUrl")
    await api().post("/api/analyses").set(auth).send({ prUrl: PR1, createdById: 1 }).expect(400)
  })

  it("createdById берётся из токена", async () => {
    const { user, auth } = await signedIn()
    const res = await analyze(auth, PR1).expect(201)
    const stored = await prisma.analysis.findUnique({ where: { id: res.body.id } })
    expect(stored.createdById).toBe(user.id)
  })
})

describe("GET /api/analyses", () => {
  async function seedList() {
    const { user, auth } = await signedIn()
    const other = await createUser()
    const repository = await createRepository(other)
    const mine = await createRepository(user)
    await createAnalysis(user, mine, {
      status: "DONE",
      score: 80,
      verdict: "SLOP",
      authorLogin: "Bot-1"
    })
    await createAnalysis(user, mine, {
      status: "DONE",
      score: 40,
      verdict: "REVIEW",
      decision: "CONFIRMED_SLOP"
    })
    await createAnalysis(user, mine, {
      status: "DONE",
      score: 5,
      verdict: "CLEAN",
      title: "Fix tokenizer"
    })
    await createAnalysis(other, repository, { status: "DONE", score: 90, verdict: "SLOP" })
    return { user, auth, mine }
  }

  it("user видит только свои, с пагинацией meta", async () => {
    const { auth } = await seedList()
    const res = await api().get("/api/analyses?limit=2").set(auth).expect(200)
    expect(res.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 })
    expect(res.body.data).toHaveLength(2)
    expect(res.body.data[0]).not.toHaveProperty("signals")
    expect(res.body.data[0].repository).toHaveProperty("fullName")
  })

  it("фильтры verdict, minScore, author, decision, q и сортировка", async () => {
    const { auth } = await seedList()
    const get = async (query) =>
      (await api().get(`/api/analyses?${query}`).set(auth).expect(200)).body
    expect((await get("verdict=slop,review")).meta.total).toBe(2)
    expect((await get("minScore=30&maxScore=50")).data.map((row) => row.score)).toEqual([40])
    expect((await get("author=bot-1")).meta.total).toBe(1)
    expect((await get("decision=CONFIRMED_SLOP")).meta.total).toBe(1)
    expect((await get("q=tokenizer")).meta.total).toBe(1)
    expect((await get("sort=score&order=asc")).data.map((row) => row.score)).toEqual([5, 40, 80])
    await api().get("/api/analyses?minScore=60&maxScore=10").set(auth).expect(400)
    await api().get("/api/analyses?verdict=GOOD").set(auth).expect(400)
  })

  it("admin видит все", async () => {
    await seedList()
    const { auth } = await signedIn(createAdmin)
    const res = await api().get("/api/analyses").set(auth).expect(200)
    expect(res.body.meta.total).toBe(4)
  })
})

describe("отчёт, решение, удаление, rerun, история, комментарий", () => {
  it("GET /:id отдаёт сигналы → правила → репозиторий → пользователь", async () => {
    const { auth } = await signedIn()
    const { body } = await analyze(auth, PR6).expect(201)
    const res = await api().get(`/api/analyses/${body.id}`).set(auth).expect(200)
    expect(res.body.signals[0].rule).toMatchObject({ code: "PROMPT_INJECTION", weight: 20 })
    expect(res.body.repository.fullName).toBe("openfield/kvcache")
    expect(res.body.createdBy).not.toHaveProperty("passwordHash")
    await api().get("/api/analyses/999999").set(auth).expect(404)
  })

  it("PATCH решения записывает decidedBy и аудит", async () => {
    const { user, auth } = await signedIn()
    const { body } = await analyze(auth, PR5).expect(201)
    const res = await api()
      .patch(`/api/analyses/${body.id}`)
      .set(auth)
      .send({ decision: "CONFIRMED_SLOP", notes: "Фантомный фикс" })
      .expect(200)
    expect(res.body).toMatchObject({
      decision: "CONFIRMED_SLOP",
      notes: "Фантомный фикс",
      decidedBy: { id: user.id }
    })
    const log = await prisma.auditLog.findFirst({ where: { action: "analysis.decision" } })
    expect(log).toMatchObject({
      actorId: user.id,
      entityId: String(body.id),
      before: { decision: "PENDING", notes: null },
      after: { decision: "CONFIRMED_SLOP", notes: "Фантомный фикс" }
    })
    await api().patch(`/api/analyses/${body.id}`).set(auth).send({ decision: "MAYBE" }).expect(400)
  })

  it("решение по незавершённому анализу → 409 ANALYSIS_NOT_READY", async () => {
    const { user, auth } = await signedIn()
    const analysis = await createAnalysis(user, await createRepository(user), { status: "RUNNING" })
    const res = await api()
      .patch(`/api/analyses/${analysis.id}`)
      .set(auth)
      .send({ decision: "ACCEPTED" })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe("ANALYSIS_NOT_READY")
    await api().post(`/api/analyses/${analysis.id}/rerun`).set(auth).expect(409)
    await api().get(`/api/analyses/${analysis.id}/comment`).set(auth).expect(409)
  })

  it("DELETE → 204 и каскадное удаление сигналов", async () => {
    const { auth } = await signedIn()
    const { body } = await analyze(auth, PR5).expect(201)
    await api().delete(`/api/analyses/${body.id}`).set(auth).expect(204)
    expect(await prisma.analysisSignal.count({ where: { analysisId: body.id } })).toBe(0)
    expect(await prisma.auditLog.count({ where: { action: "analysis.delete" } })).toBe(1)
    await api().get(`/api/analyses/${body.id}`).set(auth).expect(404)
  })

  it("rerun → 202 с пересчитанным отчётом на текущих весах", async () => {
    const { auth } = await signedIn()
    const { body } = await analyze(auth, PR1).expect(201)
    expect(body.score).toBe(8)
    await prisma.rule.update({ where: { code: "DIFF_NO_TESTS" }, data: { weight: 10 } })
    clearRulesCache()
    const res = await api().post(`/api/analyses/${body.id}/rerun`).set(auth).expect(202)
    expect(res.body).toMatchObject({ id: body.id, status: "DONE", score: 11 })
    expect(await prisma.analysisSignal.count({ where: { analysisId: body.id } })).toBe(2)
  })

  it("history отдаёт все анализы PR по коммитам", async () => {
    const { user, auth } = await signedIn()
    const { body } = await analyze(auth, PR1).expect(201)
    const repository = await prisma.repository.findUnique({ where: { id: body.repository.id } })
    await createAnalysis(user, repository, {
      prNumber: 412,
      prKey: "openfield/tinyparse#412",
      headSha: "older",
      status: "DONE",
      score: 3,
      createdAt: new Date("2026-11-01T00:00:00Z")
    })
    const res = await api().get(`/api/analyses/${body.id}/history`).set(auth).expect(200)
    expect(res.body.map((item) => item.headSha)).toEqual(["older", body.headSha])
  })

  it("comment: вежливый текст без author-правил и следов ИИ", async () => {
    const { auth } = await signedIn()
    const { body } = await analyze(auth, PR5).expect(201)
    const res = await api().get(`/api/analyses/${body.id}/comment?tone=short`).set(auth).expect(200)
    expect(res.body.tone).toBe("short")
    expect(res.body.markdown).toContain("Спасибо за вклад в openfield/tinyparse!")
    expect(res.body.markdown.match(/^- /gm)).toHaveLength(2)
    expect(res.body.markdown.toLowerCase()).not.toContain("слоп")
    await api().get(`/api/analyses/${body.id}/comment?tone=loud`).set(auth).expect(400)
  })
})

describe("доверие влияет на следующий анализ автора", () => {
  it("DENOUNCED → 100 SLOP с причиной", async () => {
    const { auth } = await signedIn()
    await prisma.trustEntry.create({
      data: { login: "mkozlov", status: "DENOUNCED", reason: "Спам в 40 репозиториях" }
    })
    const res = await analyze(auth, PR1).expect(201)
    expect(res.body).toMatchObject({
      score: 100,
      verdict: "SLOP",
      trustStatus: "DENOUNCED",
      trustReason: "Спам в 40 репозиториях"
    })
  })

  it("VOUCHED убирает авторские сигналы", async () => {
    const { auth } = await signedIn()
    await prisma.trustEntry.create({
      data: { login: "code-helper-2026", status: "VOUCHED", reason: "Знакомый контрибьютор" }
    })
    const res = await analyze(auth, PR5).expect(201)
    expect(res.body.signals.some((signal) => signal.rule.category === "author")).toBe(false)
    expect(res.body).toMatchObject({ score: 48, verdict: "REVIEW", trustStatus: "VOUCHED" })
  })
})
