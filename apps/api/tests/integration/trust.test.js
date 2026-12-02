import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createUser } from "../helpers/factories.js"

async function adminAuth() {
  const admin = await createAdmin()
  return { admin, auth: authHeader((await loginAs(app, admin)).accessToken) }
}

describe("список доверия", () => {
  it("CRUD с аудитом; логин приводится к нижнему регистру", async () => {
    const { admin, auth } = await adminAuth()
    const created = await api()
      .post("/api/trust")
      .set(auth)
      .send({ login: "Code-Helper-2026", status: "DENOUNCED", reason: "Массовые PR без смысла" })
      .expect(201)
    expect(created.body).toMatchObject({
      login: "code-helper-2026",
      status: "DENOUNCED",
      createdBy: { id: admin.id }
    })
    const list = await api().get("/api/trust?status=DENOUNCED").set(auth).expect(200)
    expect(list.body.meta.total).toBe(1)
    const updated = await api()
      .patch(`/api/trust/${created.body.id}`)
      .set(auth)
      .send({ status: "VOUCHED", reason: "Разобрались, свой" })
      .expect(200)
    expect(updated.body).toMatchObject({ status: "VOUCHED", reason: "Разобрались, свой" })
    await api().delete(`/api/trust/${created.body.id}`).set(auth).expect(204)
    await api().delete(`/api/trust/${created.body.id}`).set(auth).expect(404)
    const actions = await prisma.auditLog.findMany({
      orderBy: { id: "asc" },
      select: { action: true }
    })
    expect(actions.map((item) => item.action)).toEqual([
      "trust.create",
      "trust.update",
      "trust.delete"
    ])
  })

  it("дубль логина → 409 TRUST_EXISTS; валидация причины", async () => {
    const { auth } = await adminAuth()
    const body = { login: "spammer", status: "DENOUNCED", reason: "Спам" }
    await api().post("/api/trust").set(auth).send(body).expect(201)
    const duplicate = await api()
      .post("/api/trust")
      .set(auth)
      .send({ ...body, login: "SPAMMER" })
    expect(duplicate.status).toBe(409)
    expect(duplicate.body.error.code).toBe("TRUST_EXISTS")
    await api()
      .post("/api/trust")
      .set(auth)
      .send({ ...body, login: "x2", reason: "a" })
      .expect(400)
    await api().patch("/api/trust/1").set(auth).send({}).expect(400)
  })

  it("только admin", async () => {
    const user = await createUser()
    const auth = authHeader((await loginAs(app, user)).accessToken)
    await api().get("/api/trust").set(auth).expect(403)
    await api().get("/api/trust").expect(401)
  })
})
