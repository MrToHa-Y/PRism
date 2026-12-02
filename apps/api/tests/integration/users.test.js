import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

async function adminToken() {
  const admin = await createAdmin()
  const { accessToken } = await loginAs(app, admin)
  return { admin, headers: authHeader(accessToken) }
}

describe("GET /api/users", () => {
  it("отдаёт пользователей без passwordHash, с числом анализов и пагинацией", async () => {
    const { admin, headers } = await adminToken()
    const user = await createUser({ name: "Ольга Мейнтейнер" })
    const repository = await createRepository(user)
    await createAnalysis(user, repository)
    await createAnalysis(user, repository)

    const res = await api().get("/api/users").set(headers)
    expect(res.status).toBe(200)
    expect(res.body.meta).toEqual({ page: 1, limit: 25, total: 2, totalPages: 1 })
    expect(res.body.data).toEqual([
      expect.objectContaining({ id: admin.id, role: "ADMIN", analysesCount: 0 }),
      expect.objectContaining({ id: user.id, role: "USER", analysesCount: 2 })
    ])
    expect(Object.keys(res.body.data[0]).sort()).toEqual(
      [
        "analysesCount",
        "createdAt",
        "email",
        "githubLogin",
        "id",
        "lastLoginAt",
        "name",
        "role"
      ].sort()
    )
  })

  it("ищет по имени и email без учёта регистра и фильтрует по роли", async () => {
    const { headers } = await adminToken()
    await createUser({ name: "Ольга Мейнтейнер", email: "olga@test.local" })
    await createUser({ name: "Пётр", email: "petr@test.local" })

    const byName = await api().get("/api/users").query({ q: "ольга" }).set(headers)
    expect(byName.body.data.map((user) => user.email)).toEqual(["olga@test.local"])
    const byEmail = await api().get("/api/users").query({ q: "PETR@" }).set(headers)
    expect(byEmail.body.data.map((user) => user.name)).toEqual(["Пётр"])
    const admins = await api().get("/api/users").query({ role: "ADMIN" }).set(headers)
    expect(admins.body.data.every((user) => user.role === "ADMIN")).toBe(true)
    expect(admins.body.meta.total).toBe(1)
  })

  it("пагинация: limit и page", async () => {
    const { headers } = await adminToken()
    for (let index = 0; index < 4; index += 1) {
      await createUser()
    }
    const res = await api().get("/api/users").query({ page: 2, limit: 2 }).set(headers)
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3 })
    expect(res.body.data).toHaveLength(2)
    const invalid = await api().get("/api/users").query({ limit: 500 }).set(headers)
    expect(invalid.status).toBe(400)
  })
})

describe("PATCH /api/users/:id/role", () => {
  it("админ меняет роль; новая роль действует со следующего токена", async () => {
    const { headers } = await adminToken()
    const user = await createUser()
    const before = await loginAs(app, user)

    const res = await api().patch(`/api/users/${user.id}/role`).set(headers).send({ role: "ADMIN" })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: user.id, role: "ADMIN" })
    expect((await prisma.user.findUnique({ where: { id: user.id } })).role).toBe("ADMIN")

    await api().get("/api/users").set(authHeader(before.accessToken)).expect(403)
    const after = await loginAs(app, user)
    await api().get("/api/users").set(authHeader(after.accessToken)).expect(200)
  })

  it("409 CANNOT_CHANGE_OWN_ROLE при смене своей роли", async () => {
    const { admin, headers } = await adminToken()
    const res = await api().patch(`/api/users/${admin.id}/role`).set(headers).send({ role: "USER" })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe("CANNOT_CHANGE_OWN_ROLE")
    expect((await prisma.user.findUnique({ where: { id: admin.id } })).role).toBe("ADMIN")
  })

  it("404 для несуществующего пользователя и 400 для неизвестной роли", async () => {
    const { headers } = await adminToken()
    const missing = await api().patch("/api/users/9999/role").set(headers).send({ role: "USER" })
    expect(missing.status).toBe(404)
    expect(missing.body.error.code).toBe("NOT_FOUND")
    const user = await createUser()
    const badRole = await api()
      .patch(`/api/users/${user.id}/role`)
      .set(headers)
      .send({ role: "ROOT" })
    expect(badRole.status).toBe(400)
    const badId = await api().patch("/api/users/abc/role").set(headers).send({ role: "USER" })
    expect(badId.status).toBe(400)
  })
})

describe("PATCH /api/users/me", () => {
  it("меняет своё имя", async () => {
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    const res = await api()
      .patch("/api/users/me")
      .set(authHeader(accessToken))
      .send({ name: "  Новое Имя  " })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: user.id, name: "Новое Имя" })
  })

  it("400 на лишние поля: роль и email так не поменять", async () => {
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    const res = await api()
      .patch("/api/users/me")
      .set(authHeader(accessToken))
      .send({ name: "Имя", role: "ADMIN" })
    expect(res.status).toBe(400)
    expect((await prisma.user.findUnique({ where: { id: user.id } })).role).toBe("USER")
  })
})
