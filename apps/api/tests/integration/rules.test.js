import { CATEGORY_KEYS } from "@prism/shared"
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

describe("правила", () => {
  it("GET /rules публично, 20 правил в порядке категорий", async () => {
    const res = await api().get("/api/rules").expect(200)
    expect(res.body).toHaveLength(20)
    const order = res.body.map((rule) => CATEGORY_KEYS.indexOf(rule.category))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(res.body[0]).toMatchObject({ code: "AUTHOR_NEW_ACCOUNT", weight: 15, enabled: true })
    expect(res.body.find((rule) => rule.code === "AGENT_TRACE").weight).toBe(0)
  })

  it("GET /rules/:id и 404", async () => {
    const rule = await prisma.rule.findUnique({ where: { code: "DESC_NO_ISSUE" } })
    const res = await api().get(`/api/rules/${rule.id}`).expect(200)
    expect(res.body).toMatchObject({ code: "DESC_NO_ISSUE", howToAvoid: expect.any(String) })
    await api().get("/api/rules/999").expect(404)
  })

  it("PATCH (admin): вес, включение и параметры + аудит", async () => {
    const { admin, auth } = await adminAuth()
    const rule = await prisma.rule.findUnique({ where: { code: "AUTHOR_PR_BURST" } })
    const res = await api()
      .patch(`/api/rules/${rule.id}`)
      .set(auth)
      .send({ weight: 25, enabled: false, params: { maxPrsPerDay: 15 } })
      .expect(200)
    expect(res.body).toMatchObject({ weight: 25, enabled: false, params: { maxPrsPerDay: 15 } })
    const log = await prisma.auditLog.findFirst({ where: { action: "rule.update" } })
    expect(log).toMatchObject({
      actorId: admin.id,
      entity: "Rule",
      entityId: String(rule.id),
      before: { weight: 20, enabled: true, params: { maxPrsPerDay: 10 } },
      after: { weight: 25, enabled: false, params: { maxPrsPerDay: 15 } }
    })
  })

  it("PATCH: невалидные параметры и лишние ключи → 400", async () => {
    const { auth } = await adminAuth()
    const rule = await prisma.rule.findUnique({ where: { code: "AUTHOR_NEW_ACCOUNT" } })
    const negative = await api()
      .patch(`/api/rules/${rule.id}`)
      .set(auth)
      .send({ params: { minAccountAgeDays: -1 } })
    expect(negative.status).toBe(400)
    expect(negative.body.error.details[0].path).toBe("params.minAccountAgeDays")
    await api()
      .patch(`/api/rules/${rule.id}`)
      .set(auth)
      .send({ params: { unknownKey: 1 } })
      .expect(400)
    await api().patch(`/api/rules/${rule.id}`).set(auth).send({ weight: 31 }).expect(400)
    await api().patch(`/api/rules/${rule.id}`).set(auth).send({}).expect(400)
    await api().patch("/api/rules/999").set(auth).send({ weight: 1 }).expect(404)
  })

  it("PATCH: user → 403, гость → 401", async () => {
    const user = await createUser()
    const auth = authHeader((await loginAs(app, user)).accessToken)
    await api().patch("/api/rules/1").set(auth).send({ weight: 1 }).expect(403)
    await api().patch("/api/rules/1").send({ weight: 1 }).expect(401)
  })
})
