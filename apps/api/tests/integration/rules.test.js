import { CATEGORY_KEYS } from "@prism/shared"
import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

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

  describe("POST /rules/simulate", () => {
    async function seedSample(admin) {
      const repository = await createRepository(admin)
      const rules = await prisma.rule.findMany({
        where: { code: { in: ["DESC_LLM_PHRASES", "DESC_VERBOSE", "AUTHOR_NEW_ACCOUNT"] } }
      })
      const id = Object.fromEntries(rules.map((rule) => [rule.code, rule.id]))
      const make = async (strengths, extra = {}) => {
        const analysis = await createAnalysis(admin, repository, {
          status: "DONE",
          score: 0,
          verdict: "CLEAN",
          ...extra
        })
        await prisma.analysisSignal.createMany({
          data: Object.entries(strengths).map(([code, strength]) => ({
            analysisId: analysis.id,
            ruleId: id[code],
            status: "TRIGGERED",
            strength,
            points: 0,
            evidence: "тест"
          }))
        })
        return analysis
      }
      const borderline = await make(
        { DESC_LLM_PHRASES: 1, DESC_VERBOSE: 1, AUTHOR_NEW_ACCOUNT: 0.8 },
        { decision: "FALSE_POSITIVE" }
      )
      const clean = await make({ DESC_VERBOSE: 0.5 })
      const denounced = await make({ DESC_VERBOSE: 0.5 }, { trustStatus: "DENOUNCED" })
      const old = await make(
        { DESC_LLM_PHRASES: 1 },
        { createdAt: new Date(Date.now() - 40 * 86400000) }
      )
      return { borderline, clean, denounced, old }
    }

    it("пересчитывает на новых весах и ничего не сохраняет", async () => {
      const { admin, auth } = await adminAuth()
      const { borderline } = await seedSample(admin)
      const noop = await api().post("/api/rules/simulate").set(auth).send({}).expect(200)
      expect(noop.body).toMatchObject({
        sampleSize: 3,
        before: { CLEAN: 1, REVIEW: 1, SLOP: 1 },
        after: { CLEAN: 1, REVIEW: 1, SLOP: 1 },
        changed: 0,
        changes: []
      })
      const lowered = await api()
        .post("/api/rules/simulate")
        .set(auth)
        .send({ weights: { DESC_LLM_PHRASES: 2 } })
        .expect(200)
      expect(lowered.body).toMatchObject({
        sampleSize: 3,
        after: { CLEAN: 2, REVIEW: 0, SLOP: 1 },
        changed: 1,
        falsePositivesResolved: 1,
        truePositivesLost: 0
      })
      expect(lowered.body.changes).toEqual([
        {
          id: borderline.id,
          prKey: borderline.prKey,
          title: borderline.title,
          decision: "FALSE_POSITIVE",
          before: { score: 30, verdict: "REVIEW" },
          after: { score: 22, verdict: "CLEAN" }
        }
      ])
      const rule = await prisma.rule.findUnique({ where: { code: "DESC_LLM_PHRASES" } })
      expect(rule.weight).toBe(10)
      expect(await prisma.auditLog.count()).toBe(0)
    })

    it("выключенное правило, days и limit", async () => {
      const { admin, auth } = await adminAuth()
      await seedSample(admin)
      const disabled = await api()
        .post("/api/rules/simulate")
        .set(auth)
        .send({ enabled: { AUTHOR_NEW_ACCOUNT: false } })
        .expect(200)
      expect(disabled.body.changes[0]).toMatchObject({ after: { score: 18, verdict: "CLEAN" } })
      const wide = await api().post("/api/rules/simulate").set(auth).send({ days: 60 }).expect(200)
      expect(wide.body.sampleSize).toBe(4)
      const limited = await api()
        .post("/api/rules/simulate")
        .set(auth)
        .send({ days: 60, limit: 50 })
        .expect(200)
      expect(limited.body.sampleSize).toBe(4)
    })

    it("валидация: неизвестный код, вес вне 0–30, лишние поля, limit < 50 → 400", async () => {
      const { auth } = await adminAuth()
      const bad = [
        { weights: { UNKNOWN_RULE: 5 } },
        { weights: { DESC_VERBOSE: 31 } },
        { extra: true },
        { limit: 10 },
        { days: 3 }
      ]
      for (const body of bad) {
        const res = await api().post("/api/rules/simulate").set(auth).send(body)
        expect(res.status, JSON.stringify(body)).toBe(400)
      }
    })

    it("user → 403, гость → 401", async () => {
      const user = await createUser()
      const auth = authHeader((await loginAs(app, user)).accessToken)
      await api().post("/api/rules/simulate").set(auth).send({}).expect(403)
      await api().post("/api/rules/simulate").send({}).expect(401)
    })
  })
})
