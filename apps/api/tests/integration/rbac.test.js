import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { api, checkedResponses } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

const PROTECTED = [
  ["get", "/api/auth/me"],
  ["patch", "/api/auth/password"],
  ["post", "/api/auth/logout-all"],
  ["get", "/api/auth/sessions"],
  ["delete", "/api/auth/sessions/some-family"],
  ["get", "/api/users"],
  ["patch", "/api/users/me"],
  ["patch", "/api/users/1/role"],
  ["get", "/api/analyses"],
  ["post", "/api/analyses"],
  ["get", "/api/analyses/1"],
  ["patch", "/api/analyses/1"],
  ["delete", "/api/analyses/1"],
  ["post", "/api/analyses/1/rerun"],
  ["get", "/api/analyses/1/history"],
  ["get", "/api/analyses/1/comment"],
  ["get", "/api/repositories"],
  ["post", "/api/repositories"],
  ["get", "/api/repositories/1"],
  ["patch", "/api/repositories/1"],
  ["delete", "/api/repositories/1"],
  ["patch", "/api/rules/1"],
  ["get", "/api/trust"],
  ["post", "/api/trust"],
  ["patch", "/api/trust/1"],
  ["delete", "/api/trust/1"],
  ["get", "/api/stats/overview"],
  ["get", "/api/stats/rules"]
]

const ADMIN_ONLY = [
  ["get", "/api/users", undefined, 200],
  ["patch", "/api/users/{other}/role", { role: "USER" }, 200],
  ["patch", "/api/rules/{rule}", { weight: 12 }, 200],
  ["get", "/api/trust", undefined, 200],
  ["post", "/api/trust", { login: "rbac-check", status: "VOUCHED", reason: "Проверка ролей" }, 201],
  ["get", "/api/stats/rules", undefined, 200],
  ["delete", "/api/repositories/{emptyRepo}", undefined, 204]
]

const PUBLIC = [
  ["get", "/api/health"],
  ["get", "/api/ready"],
  ["get", "/api/config"],
  ["get", "/api/docs.json"],
  ["get", "/api/rules"],
  ["get", "/api/rules/1"],
  ["get", "/api/demo/analyses"]
]

async function tokens() {
  const admin = await createAdmin()
  const user = await createUser()
  const other = await createUser()
  const emptyRepo = await createRepository(other)
  const rule = await prisma.rule.findFirst({ orderBy: { id: "asc" } })
  return {
    other,
    ids: { other: other.id, emptyRepo: emptyRepo.id, rule: rule.id },
    userRecord: user,
    admin: authHeader((await loginAs(app, admin)).accessToken),
    user: authHeader((await loginAs(app, user)).accessToken)
  }
}

describe("RBAC: гость", () => {
  it.each(PROTECTED)("%s %s без токена → 401", async (method, path) => {
    const res = await api()[method](path).send({})
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe("UNAUTHORIZED")
  })

  it.each(PUBLIC)("%s %s доступен без токена", async (method, path) => {
    const res = await api()[method](path)
    expect(res.status).toBe(200)
  })
})

describe("RBAC: user и admin", () => {
  it.each(ADMIN_ONLY)("%s %s: user → 403, admin → успех", async (method, template, body, ok) => {
    const { admin, user, ids } = await tokens()
    const path = template.replace(/\{(\w+)\}/, (_, key) => String(ids[key]))
    const forbidden = await api()[method](path).set(user).send(body)
    expect(forbidden.status).toBe(403)
    expect(forbidden.body.error.code).toBe("FORBIDDEN")
    const allowed = await api()[method](path).set(admin).send(body)
    expect(allowed.status).toBe(ok)
  })

  it("user имеет доступ к своему профилю", async () => {
    const { user } = await tokens()
    await api().get("/api/auth/me").set(user).expect(200)
    await api().patch("/api/users/me").set(user).send({ name: "Свой Профиль" }).expect(200)
  })
})

describe("RBAC: чужие ресурсы", () => {
  it("user не видит чужой анализ и репозиторий (403), admin видит (200)", async () => {
    const { admin, user, other } = await tokens()
    const repository = await createRepository(other)
    const analysis = await createAnalysis(other, repository, {
      status: "DONE",
      score: 50,
      verdict: "REVIEW"
    })
    const paths = [
      ["get", `/api/analyses/${analysis.id}`],
      ["get", `/api/analyses/${analysis.id}/history`],
      ["patch", `/api/analyses/${analysis.id}`, { decision: "ACCEPTED" }],
      ["post", `/api/analyses/${analysis.id}/rerun`],
      ["delete", `/api/analyses/${analysis.id}`],
      ["get", `/api/repositories/${repository.id}`],
      ["patch", `/api/repositories/${repository.id}`, { autoAnalyze: false }]
    ]
    for (const [method, path, body] of paths) {
      const res = await api()[method](path).set(user).send(body)
      expect(res.status, `${method} ${path}`).toBe(403)
      expect(res.body.error.code).toBe("FORBIDDEN")
    }
    await api().get(`/api/analyses/${analysis.id}`).set(admin).expect(200)
    await api().get(`/api/repositories/${repository.id}`).set(admin).expect(200)
  })

  it("чужие анализы не попадают в список и статистику user", async () => {
    const { user, other, userRecord } = await tokens()
    await createAnalysis(other, await createRepository(other), {
      status: "DONE",
      score: 90,
      verdict: "SLOP"
    })
    await createAnalysis(userRecord, await createRepository(userRecord), {
      status: "DONE",
      score: 5,
      verdict: "CLEAN"
    })
    const list = await api().get("/api/analyses").set(user).expect(200)
    expect(list.body.data.map((row) => row.score)).toEqual([5])
    const stats = await api().get("/api/stats/overview").set(user).expect(200)
    expect(stats.body.verdicts).toMatchObject({ CLEAN: 1, SLOP: 0 })
  })
})

describe("passwordHash", () => {
  it("каждый ответ в тестах проходит проверку на секретные поля", async () => {
    const { admin } = await tokens()
    const before = checkedResponses.count
    await api().get("/api/users").set(admin).expect(200)
    await api().get("/api/auth/me").set(admin).expect(200)
    await api()
      .post("/api/auth/register")
      .send({ email: "fresh@test.local", name: "Fresh User", password: "Fresh12345" })
      .expect(201)
    expect(checkedResponses.count - before).toBe(3)
  })
})

describe("RBAC: GitHub App", () => {
  it("GET /api/github/install-url: гость → 401, user → 200; callback и вебхук публичные по токену", async () => {
    flags.githubApp = true
    try {
      const guest = await api().get("/api/github/install-url")
      expect(guest.status).toBe(401)
      expect(guest.body.error.code).toBe("UNAUTHORIZED")
      const { user } = await tokens()
      await api().get("/api/github/install-url").set(user).expect(200)
      const callback = await api().get("/api/github/callback?state=x")
      expect(callback.status).toBe(302)
    } finally {
      flags.githubApp = false
    }
  })
})
