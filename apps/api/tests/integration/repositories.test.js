import { describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { prisma } from "../../src/config/prisma.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

async function signedIn(factory = createUser) {
  const user = await factory()
  return { user, auth: authHeader((await loginAs(app, user)).accessToken) }
}

describe("репозитории", () => {
  it("POST проверяет репозиторий через GitHub-клиент и сохраняет данные", async () => {
    const { user, auth } = await signedIn()
    const res = await api()
      .post("/api/repositories")
      .set(auth)
      .send({ fullName: "openfield/kvcache" })
      .expect(201)
    expect(res.body).toMatchObject({
      fullName: "openfield/kvcache",
      owner: "openfield",
      name: "kvcache",
      githubRepoId: 812345602,
      defaultBranch: "main",
      reviewThreshold: 30,
      slopThreshold: 60,
      analysesCount: 0
    })
    const stored = await prisma.repository.findUnique({ where: { id: res.body.id } })
    expect(stored.addedById).toBe(user.id)
  })

  it("POST: неизвестный → 404, дубль → 409, мусор → 400", async () => {
    const { auth } = await signedIn()
    const missing = await api()
      .post("/api/repositories")
      .set(auth)
      .send({ fullName: "nobody/none" })
    expect(missing.status).toBe(404)
    expect(missing.body.error.code).toBe("REPOSITORY_NOT_FOUND")
    await api()
      .post("/api/repositories")
      .set(auth)
      .send({ fullName: "openfield/kvcache" })
      .expect(201)
    const duplicate = await api()
      .post("/api/repositories")
      .set(auth)
      .send({ fullName: "OpenField/KVCache" })
    expect(duplicate.status).toBe(409)
    await api().post("/api/repositories").set(auth).send({ fullName: "not a repo" }).expect(400)
  })

  it("GET список: user — свои с analysesCount, admin — все; поиск q", async () => {
    const { user, auth } = await signedIn()
    const mine = await createRepository(user, { name: "alpha" })
    await createRepository(user, { name: "beta" })
    await createRepository(await createUser(), { name: "gamma" })
    await createAnalysis(user, mine)
    const res = await api().get("/api/repositories").set(auth).expect(200)
    expect(res.body.meta.total).toBe(2)
    expect(res.body.data.find((item) => item.name === "alpha").analysesCount).toBe(1)
    const search = await api().get("/api/repositories?q=bet").set(auth).expect(200)
    expect(search.body.data.map((item) => item.name)).toEqual(["beta"])
    const admin = await signedIn(createAdmin)
    expect((await api().get("/api/repositories").set(admin.auth).expect(200)).body.meta.total).toBe(
      3
    )
  })

  it("GET /:id — последние анализы; чужой → 403, нет → 404", async () => {
    const { user, auth } = await signedIn()
    const repository = await createRepository(user)
    await createAnalysis(user, repository, { status: "DONE", score: 10, verdict: "CLEAN" })
    const res = await api().get(`/api/repositories/${repository.id}`).set(auth).expect(200)
    expect(res.body.recentAnalyses).toHaveLength(1)
    expect(res.body.analysesCount).toBe(1)
    const foreign = await createRepository(await createUser())
    await api().get(`/api/repositories/${foreign.id}`).set(auth).expect(403)
    await api().get("/api/repositories/999999").set(auth).expect(404)
  })

  it("PATCH пороги: review < slop, с учётом сохранённых значений; аудит", async () => {
    const { user, auth } = await signedIn()
    const repository = await createRepository(user)
    const res = await api()
      .patch(`/api/repositories/${repository.id}`)
      .set(auth)
      .send({ reviewThreshold: 25, autoAnalyze: false })
      .expect(200)
    expect(res.body).toMatchObject({ reviewThreshold: 25, slopThreshold: 60, autoAnalyze: false })
    await api()
      .patch(`/api/repositories/${repository.id}`)
      .set(auth)
      .send({ reviewThreshold: 70, slopThreshold: 40 })
      .expect(400)
    const combined = await api()
      .patch(`/api/repositories/${repository.id}`)
      .set(auth)
      .send({ slopThreshold: 20 })
    expect(combined.status).toBe(400)
    expect(combined.body.error.details[0].path).toBe("reviewThreshold")
    await api().patch(`/api/repositories/${repository.id}`).set(auth).send({}).expect(400)
    const log = await prisma.auditLog.findFirst({ where: { action: "repository.update" } })
    expect(log.before).toMatchObject({ reviewThreshold: 30, autoAnalyze: true })
    expect(log.after).toMatchObject({ reviewThreshold: 25, autoAnalyze: false })
  })

  it("DELETE: user → 403, с анализами → 409, пустой → 204", async () => {
    const { user, auth } = await signedIn()
    const admin = await signedIn(createAdmin)
    const busy = await createRepository(user)
    await createAnalysis(user, busy)
    const empty = await createRepository(user)
    await api().delete(`/api/repositories/${empty.id}`).set(auth).expect(403)
    const conflict = await api().delete(`/api/repositories/${busy.id}`).set(admin.auth)
    expect(conflict.status).toBe(409)
    expect(conflict.body.error.code).toBe("REPOSITORY_HAS_ANALYSES")
    await api().delete(`/api/repositories/${empty.id}`).set(admin.auth).expect(204)
    await api().delete(`/api/repositories/${empty.id}`).set(admin.auth).expect(404)
  })
})
