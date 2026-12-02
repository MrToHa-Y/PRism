import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import { handleFinished, handleProgress } from "../../src/queue/events.js"
import { publishAnalysisEvent, publishUserEvent } from "../../src/realtime/hub.js"
import { closeAllStreams, openStreamsCount } from "../../src/realtime/sse.js"
import {
  clearMemoryTickets,
  consumeTicket,
  issueTicket
} from "../../src/realtime/stream-tickets.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"
import { openStream, startServer, stopServer } from "../helpers/sse.js"

let server

async function owner() {
  const user = await createUser()
  const auth = authHeader((await loginAs(app, user)).accessToken)
  const repository = await createRepository(user)
  const analysis = await createAnalysis(user, repository)
  return { user, auth, repository, analysis }
}

async function ticketFor(auth, analysisId) {
  const res = await api()
    .post(analysisId ? `/api/analyses/${analysisId}/stream-ticket` : "/api/analyses/stream-ticket")
    .set(auth)
    .expect(201)
  return res.body.ticket
}

beforeAll(async () => {
  server = await startServer()
})

afterAll(async () => {
  await stopServer(server)
})

beforeEach(() => {
  flags.queue = true
})

afterEach(() => {
  closeAllStreams()
  clearMemoryTickets()
  flags.queue = false
})

describe("билеты потоков", () => {
  it("очередь выключена → 404 FEATURE_DISABLED на все четыре эндпоинта", async () => {
    flags.queue = false
    const { auth, analysis } = await owner()
    const calls = [
      api().post(`/api/analyses/${analysis.id}/stream-ticket`).set(auth),
      api().get(`/api/analyses/${analysis.id}/events?ticket=x`),
      api().post("/api/analyses/stream-ticket").set(auth),
      api().get("/api/analyses/events?ticket=x")
    ]
    for (const call of calls) {
      const res = await call.expect(404)
      expect(res.body.error.code).toBe("FEATURE_DISABLED")
    }
  })

  it("билет выдаётся владельцу и админу: 201 { ticket, expiresIn: 30 }", async () => {
    const { auth, analysis } = await owner()
    const res = await api().post(`/api/analyses/${analysis.id}/stream-ticket`).set(auth).expect(201)
    expect(res.body.expiresIn).toBe(30)
    expect(res.body.ticket).toMatch(/^[\w-]{32}$/)
    const admin = await createAdmin()
    const adminAuth = authHeader((await loginAs(app, admin)).accessToken)
    await api().post(`/api/analyses/${analysis.id}/stream-ticket`).set(adminAuth).expect(201)
  })

  it("без токена → 401, чужой анализ → 403, нет анализа → 404", async () => {
    const { analysis } = await owner()
    await api().post(`/api/analyses/${analysis.id}/stream-ticket`).expect(401)
    await api().post("/api/analyses/stream-ticket").expect(401)
    const stranger = await createUser()
    const strangerAuth = authHeader((await loginAs(app, stranger)).accessToken)
    await api().post(`/api/analyses/${analysis.id}/stream-ticket`).set(strangerAuth).expect(403)
    await api().post("/api/analyses/999999/stream-ticket").set(strangerAuth).expect(404)
  })

  it("без билета и с выдуманным билетом поток → 401", async () => {
    const { analysis } = await owner()
    const missing = await api().get(`/api/analyses/${analysis.id}/events`).expect(401)
    expect(missing.body.error.code).toBe("UNAUTHORIZED")
    await api().get(`/api/analyses/${analysis.id}/events?ticket=forged-ticket-value`).expect(401)
    await api().get("/api/analyses/events").expect(401)
  })

  it("билет одноразовый и привязан к своему потоку", async () => {
    const { auth, analysis, user, repository } = await owner()
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: { status: "DONE", stage: "DONE", score: 12, verdict: "CLEAN", llmStatus: "DISABLED" }
    })
    const ticket = await ticketFor(auth, analysis.id)
    const first = openStream(server, `/api/analyses/${analysis.id}/events?ticket=${ticket}`)
    expect(await first.status()).toBe(200)
    await first.ended
    await api().get(`/api/analyses/${analysis.id}/events?ticket=${ticket}`).expect(401)

    const other = await createAnalysis(user, repository)
    const foreign = await ticketFor(auth, analysis.id)
    await api().get(`/api/analyses/${other.id}/events?ticket=${foreign}`).expect(401)
    const inboxTicket = await ticketFor(auth)
    await api().get(`/api/analyses/${analysis.id}/events?ticket=${inboxTicket}`).expect(401)
  })

  it("билет в памяти живёт 30 секунд и расходуется один раз", async () => {
    const { ticket, expiresIn } = await issueTicket({ userId: 1, analysisId: 7 })
    expect(expiresIn).toBe(30)
    expect(await consumeTicket(ticket, { analysisId: 8 })).toBeNull()
    const again = await issueTicket({ userId: 1, analysisId: 7 })
    expect(await consumeTicket(again.ticket, { analysisId: 7 })).toEqual({
      userId: 1,
      analysisId: 7
    })
    expect(await consumeTicket(again.ticket, { analysisId: 7 })).toBeNull()
  })
})

describe("поток анализа", () => {
  it("заголовки SSE, retry и snapshot первым событием", async () => {
    const { auth, analysis } = await owner()
    const stream = openStream(
      server,
      `/api/analyses/${analysis.id}/events?ticket=${await ticketFor(auth, analysis.id)}`
    )
    const headers = await stream.headers()
    expect(headers["content-type"]).toMatch(/^text\/event-stream/)
    expect(headers["cache-control"]).toBe("no-cache, no-transform")
    expect(headers["x-accel-buffering"]).toBe("no")
    const snapshot = await stream.waitFor("snapshot")
    expect(stream.events[0]).toEqual({ type: "retry", data: "3000" })
    expect(snapshot.data).toEqual({
      id: analysis.id,
      status: "QUEUED",
      stage: "QUEUED",
      score: null,
      verdict: null,
      llmStatus: "DISABLED"
    })
    expect(openStreamsCount()).toBe(1)
    await stream.close()
    await expect.poll(() => openStreamsCount()).toBe(0)
  })

  it("snapshot → status → done → llm, после итогового события сервер закрывает поток", async () => {
    const { auth, analysis } = await owner()
    const stream = openStream(
      server,
      `/api/analyses/${analysis.id}/events?ticket=${await ticketFor(auth, analysis.id)}`
    )
    await stream.waitFor("snapshot")
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: { status: "RUNNING", stage: "ANALYZING" }
    })
    await handleProgress({ analysisId: analysis.id, stage: "ANALYZING" })
    const status = await stream.waitFor("status")
    expect(status.data).toEqual({ id: analysis.id, status: "RUNNING", stage: "ANALYZING" })

    const categoryPoints = { description: 30, tests: 0 }
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: {
        status: "DONE",
        stage: "DONE",
        score: 78,
        verdict: "SLOP",
        categoryPoints,
        llmStatus: "DISABLED"
      }
    })
    await handleFinished(analysis.id)
    await stream.ended
    expect(stream.types()).toEqual(["snapshot", "status", "done", "llm"])
    expect(stream.events.find((event) => event.type === "done").data).toEqual({
      id: analysis.id,
      score: 78,
      verdict: "SLOP",
      categoryPoints
    })
    expect(stream.events.at(-1).data.llmStatus).toBe("DISABLED")
    expect(openStreamsCount()).toBe(0)
  })

  it("LLM ещё в работе: done без закрытия, затем llm закрывает поток", async () => {
    const { auth, analysis } = await owner()
    const stream = openStream(
      server,
      `/api/analyses/${analysis.id}/events?ticket=${await ticketFor(auth, analysis.id)}`
    )
    await stream.waitFor("snapshot")
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: { status: "DONE", stage: "DONE", score: 40, verdict: "REVIEW", llmStatus: "PENDING" }
    })
    await handleFinished(analysis.id)
    await stream.waitFor("done")
    expect(openStreamsCount()).toBe(1)
    publishAnalysisEvent(
      analysis.id,
      "llm",
      { id: analysis.id, llmStatus: "DONE", score: 52, verdict: "REVIEW", categoryPoints: {} },
      { final: true }
    )
    await stream.ended
    expect(stream.types()).toEqual(["snapshot", "done", "llm"])
  })

  it("ошибка анализа: failed с кодом и закрытие потока", async () => {
    const { auth, analysis } = await owner()
    const stream = openStream(
      server,
      `/api/analyses/${analysis.id}/events?ticket=${await ticketFor(auth, analysis.id)}`
    )
    await stream.waitFor("snapshot")
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: {
        status: "FAILED",
        stage: "FAILED",
        errorCode: "PR_NOT_FOUND",
        errorMessage: "PR не найден"
      }
    })
    await handleFinished(analysis.id)
    await stream.ended
    expect(stream.types()).toEqual(["snapshot", "failed"])
    expect(stream.events.at(-1).data).toEqual({
      id: analysis.id,
      errorCode: "PR_NOT_FOUND",
      errorMessage: "PR не найден"
    })
  })

  it("уже завершённый анализ: snapshot и итоговые события сразу, поток закрыт", async () => {
    const { auth, analysis } = await owner()
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: { status: "DONE", stage: "DONE", score: 5, verdict: "CLEAN", llmStatus: "LIMITED" }
    })
    const stream = openStream(
      server,
      `/api/analyses/${analysis.id}/events?ticket=${await ticketFor(auth, analysis.id)}`
    )
    await stream.ended
    expect(stream.types()).toEqual(["snapshot", "done", "llm"])
  })

  it("события других анализов в поток не попадают", async () => {
    const { auth, analysis } = await owner()
    const stream = openStream(
      server,
      `/api/analyses/${analysis.id}/events?ticket=${await ticketFor(auth, analysis.id)}`
    )
    await stream.waitFor("snapshot")
    publishAnalysisEvent(analysis.id + 1000, "status", {
      id: 0,
      status: "RUNNING",
      stage: "SAVING"
    })
    publishAnalysisEvent(analysis.id, "status", {
      id: analysis.id,
      status: "RUNNING",
      stage: "SAVING"
    })
    await stream.waitFor("status")
    expect(stream.types()).toEqual(["snapshot", "status"])
    expect(stream.events.at(-1).data.id).toBe(analysis.id)
  })
})

describe("поток входящих", () => {
  it("получает analysis.created и analysis.updated только своего пользователя", async () => {
    const { auth, user, analysis } = await owner()
    const stream = openStream(server, `/api/analyses/events?ticket=${await ticketFor(auth)}`)
    expect(await stream.status()).toBe(200)
    await stream.waitFor("retry")
    publishUserEvent([user.id + 1000], "analysis.created", { id: 0 })
    publishUserEvent([user.id, user.id], "analysis.created", {
      id: analysis.id,
      prKey: analysis.prKey,
      title: analysis.title,
      repository: { id: analysis.repositoryId, fullName: "openfield/repo" }
    })
    const created = await stream.waitFor("analysis.created")
    expect(created.data.id).toBe(analysis.id)
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: { status: "DONE", stage: "DONE", score: 61, verdict: "SLOP", llmStatus: "DISABLED" }
    })
    await handleFinished(analysis.id)
    const updated = await stream.waitFor("analysis.updated")
    expect(updated.data).toEqual({ id: analysis.id, status: "DONE", score: 61, verdict: "SLOP" })
    expect(stream.types()).toEqual(["analysis.created", "analysis.updated"])
    await stream.close()
  })

  it("админ получает события по чужим анализам", async () => {
    const admin = await createAdmin()
    const adminAuth = authHeader((await loginAs(app, admin)).accessToken)
    const { analysis } = await owner()
    const stream = openStream(server, `/api/analyses/events?ticket=${await ticketFor(adminAuth)}`)
    await stream.waitFor("retry")
    await handleProgress({ analysisId: analysis.id, stage: "FETCHING" })
    const updated = await stream.waitFor("analysis.updated")
    expect(updated.data.id).toBe(analysis.id)
    await stream.close()
  })

  it("closeAllStreams закрывает все открытые потоки", async () => {
    const { auth } = await owner()
    const streams = [
      openStream(server, `/api/analyses/events?ticket=${await ticketFor(auth)}`),
      openStream(server, `/api/analyses/events?ticket=${await ticketFor(auth)}`)
    ]
    await Promise.all(streams.map((stream) => stream.waitFor("retry")))
    expect(openStreamsCount()).toBe(2)
    closeAllStreams()
    await Promise.all(streams.map((stream) => stream.ended))
    expect(openStreamsCount()).toBe(0)
  })
})

describe("деградация: очередь включена, Redis недоступен", () => {
  it("POST /analyses → 503 QUEUE_UNAVAILABLE, запись не создаётся", async () => {
    const { auth } = await owner()
    const res = await api()
      .post("/api/analyses")
      .set(auth)
      .send({ prUrl: "https://github.com/openfield/tinyparse/pull/421" })
      .expect(503)
    expect(res.body.error.code).toBe("QUEUE_UNAVAILABLE")
    expect(await prisma.analysis.count({ where: { prNumber: 421 } })).toBe(0)
  })

  it("rerun → 503 QUEUE_UNAVAILABLE, анализ остаётся как был", async () => {
    const { auth, analysis } = await owner()
    await prisma.analysis.update({
      where: { id: analysis.id },
      data: { status: "DONE", stage: "DONE", score: 30, verdict: "REVIEW" }
    })
    const res = await api().post(`/api/analyses/${analysis.id}/rerun`).set(auth).expect(503)
    expect(res.body.error.code).toBe("QUEUE_UNAVAILABLE")
    const after = await prisma.analysis.findUnique({ where: { id: analysis.id } })
    expect(after).toMatchObject({ status: "DONE", score: 30 })
  })

  it("остальной API работает: правила 200", async () => {
    await api().get("/api/rules").expect(200)
  })
})
