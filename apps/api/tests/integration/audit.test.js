import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
import * as audit from "../../src/services/audit.service.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createRepository, createUser } from "../helpers/factories.js"

async function adminAuth() {
  const admin = await createAdmin()
  return { admin, auth: authHeader((await loginAs(app, admin)).accessToken) }
}

describe("журнал аудита", () => {
  it("changedFields оставляет только изменённые поля", () => {
    expect(
      audit.changedFields(
        { weight: 10, enabled: true, params: { a: 1 } },
        { weight: 12, enabled: true, params: { a: 1 } },
        ["weight", "enabled", "params"]
      )
    ).toEqual({ before: { weight: 10 }, after: { weight: 12 }, changed: true })
    expect(audit.changedFields({ a: 1 }, { a: 1 }, ["a"]).changed).toBe(false)
    expect(audit.changedFields({}, { name: "x" }, ["name"])).toMatchObject({
      before: { name: null },
      after: { name: "x" }
    })
  })

  it("rule.update пишет только изменённые поля с requestId; изменение без разницы не пишется", async () => {
    const { admin, auth } = await adminAuth()
    const rule = await prisma.rule.findUnique({ where: { code: "DESC_LLM_PHRASES" } })
    const res = await api()
      .patch(`/api/rules/${rule.id}`)
      .set(auth)
      .set("X-Request-Id", "audit-test-request-0001")
      .send({ weight: 12, enabled: true })
      .expect(200)
    expect(res.body.weight).toBe(12)
    const logs = await prisma.auditLog.findMany({ where: { action: "rule.update" } })
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({
      actorId: admin.id,
      entity: "Rule",
      entityId: String(rule.id),
      before: { weight: 10 },
      after: { weight: 12 },
      requestId: "audit-test-request-0001"
    })
    await api().patch(`/api/rules/${rule.id}`).set(auth).send({ weight: 12 }).expect(200)
    expect(await prisma.auditLog.count({ where: { action: "rule.update" } })).toBe(1)
  })

  it("user.role_change в той же транзакции; повтор той же роли не пишется", async () => {
    const { admin, auth } = await adminAuth()
    const user = await createUser()
    await api().patch(`/api/users/${user.id}/role`).set(auth).send({ role: "ADMIN" }).expect(200)
    await api().patch(`/api/users/${user.id}/role`).set(auth).send({ role: "ADMIN" }).expect(200)
    const logs = await prisma.auditLog.findMany({ where: { action: "user.role_change" } })
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({
      actorId: admin.id,
      entity: "User",
      entityId: String(user.id),
      before: { role: "USER" },
      after: { role: "ADMIN" }
    })
    await api().patch("/api/users/99999/role").set(auth).send({ role: "ADMIN" }).expect(404)
  })

  it("repository.create и repository.update только с изменёнными порогами", async () => {
    const { admin, auth } = await adminAuth()
    const created = await api()
      .post("/api/repositories")
      .set(auth)
      .send({ fullName: "openfield/tinyparse" })
      .expect(201)
    await api()
      .patch(`/api/repositories/${created.body.id}`)
      .set(auth)
      .send({ reviewThreshold: 25, slopThreshold: 60 })
      .expect(200)
    const logs = await prisma.auditLog.findMany({
      where: { entity: "Repository" },
      orderBy: { id: "asc" }
    })
    expect(logs.map((log) => log.action)).toEqual(["repository.create", "repository.update"])
    expect(logs[0]).toMatchObject({
      actorId: admin.id,
      entityId: String(created.body.id),
      after: { fullName: "openfield/tinyparse" }
    })
    expect(logs[1]).toMatchObject({
      before: { reviewThreshold: 30 },
      after: { reviewThreshold: 25 }
    })
  })

  it("trust.update хранит только изменённые поля", async () => {
    const { auth } = await adminAuth()
    const created = await api()
      .post("/api/trust")
      .set(auth)
      .send({ login: "some-dev", status: "VOUCHED", reason: "Давний контрибьютор" })
      .expect(201)
    await api()
      .patch(`/api/trust/${created.body.id}`)
      .set(auth)
      .send({ status: "DENOUNCED", reason: "Давний контрибьютор" })
      .expect(200)
    const log = await prisma.auditLog.findFirst({ where: { action: "trust.update" } })
    expect(log).toMatchObject({ before: { status: "VOUCHED" }, after: { status: "DENOUNCED" } })
  })

  it("GET /audit: новые сверху, actor без passwordHash, пагинация и фильтры", async () => {
    const { admin, auth } = await adminAuth()
    const other = await createUser()
    const repository = await createRepository(admin)
    await audit.record({
      actorId: other.id,
      action: "auth.password_change",
      entity: "User",
      entityId: other.id
    })
    await audit.record({
      actorId: admin.id,
      action: "repository.update",
      entity: "Repository",
      entityId: repository.id,
      before: { slopThreshold: 60 },
      after: { slopThreshold: 70 }
    })
    await audit.record({ action: "system.retention", entity: "System", entityId: "retention" })

    const all = await api().get("/api/audit").set(auth).expect(200)
    expect(all.body.meta).toEqual({ page: 1, limit: 25, total: 3, totalPages: 1 })
    expect(all.body.data.map((item) => item.action)).toEqual([
      "system.retention",
      "repository.update",
      "auth.password_change"
    ])
    expect(all.body.data[0].actor).toBeNull()
    expect(all.body.data[1].actor).toMatchObject({ id: admin.id, email: admin.email })
    expect(JSON.stringify(all.body)).not.toContain("passwordHash")

    const byActor = await api().get(`/api/audit?actorId=${other.id}`).set(auth).expect(200)
    expect(byActor.body.data.map((item) => item.action)).toEqual(["auth.password_change"])
    const byAction = await api().get("/api/audit?action=repository.update").set(auth).expect(200)
    expect(byAction.body.data[0]).toMatchObject({
      entity: "Repository",
      entityId: String(repository.id),
      before: { slopThreshold: 60 },
      after: { slopThreshold: 70 }
    })
    const byEntity = await api().get("/api/audit?entity=System").set(auth).expect(200)
    expect(byEntity.body.meta.total).toBe(1)
    const page = await api().get("/api/audit?limit=2&page=2").set(auth).expect(200)
    expect(page.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 })
    expect(page.body.data).toHaveLength(1)
    const future = new Date(Date.now() + 86400000).toISOString()
    const empty = await api().get(`/api/audit?from=${future}`).set(auth).expect(200)
    expect(empty.body.meta.total).toBe(0)
    const past = await api()
      .get(`/api/audit?to=${new Date(Date.now() - 86400000).toISOString()}`)
      .set(auth)
      .expect(200)
    expect(past.body.meta.total).toBe(0)
  })

  it("GET /audit: неизвестное действие → 400, user → 403, гость → 401", async () => {
    const { auth } = await adminAuth()
    await api().get("/api/audit?action=unknown.action").set(auth).expect(400)
    await api().get("/api/audit?limit=500").set(auth).expect(400)
    const user = await createUser()
    const userAuth = authHeader((await loginAs(app, user)).accessToken)
    await api().get("/api/audit").set(userAuth).expect(403)
    await api().get("/api/audit").expect(401)
  })

  it("пароли и токены в аудит не попадают", async () => {
    const user = await createUser()
    const userAuth = authHeader((await loginAs(app, user)).accessToken)
    await api()
      .patch("/api/auth/password")
      .set(userAuth)
      .send({ currentPassword: user.password, newPassword: "NewPassword456" })
      .expect(204)
    const logs = await prisma.auditLog.findMany()
    expect(logs.map((log) => log.action)).toContain("auth.password_change")
    const dump = JSON.stringify(logs)
    expect(dump).not.toContain(user.password)
    expect(dump).not.toContain("NewPassword456")
    expect(dump).not.toMatch(/token|hash/i)
  })
})
