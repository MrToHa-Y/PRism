import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { api, checkedResponses } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createUser } from "../helpers/factories.js"

const PROTECTED = [
  ["get", "/api/auth/me"],
  ["patch", "/api/auth/password"],
  ["get", "/api/users"],
  ["patch", "/api/users/me"],
  ["patch", "/api/users/1/role"]
]

const ADMIN_ONLY = [
  ["get", "/api/users", undefined, 200],
  ["patch", "/api/users/{other}/role", { role: "USER" }, 200]
]

const PUBLIC = [
  ["get", "/api/health"],
  ["get", "/api/ready"],
  ["get", "/api/config"],
  ["get", "/api/docs.json"]
]

async function tokens() {
  const admin = await createAdmin()
  const user = await createUser()
  const other = await createUser()
  return {
    other,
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
    const { admin, user, other } = await tokens()
    const path = template.replace("{other}", String(other.id))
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
