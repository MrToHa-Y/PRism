import { Worker } from "bullmq"
import { Redis } from "ioredis"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { env } from "../../src/config/env.js"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import {
  closeRedis,
  createBullConnection,
  getRedis,
  redisHealthy,
  waitForRedis
} from "../../src/config/redis.js"
import { getGithubClient } from "../../src/integrations/github/client.js"
import { createAnalyzeProcessor } from "../../src/queue/jobs/analyze-pr.job.js"
import {
  cacheOpinion,
  getCachedOpinion,
  getUsage,
  opinionKey,
  resetLlmMemory,
  tryConsume,
  usageKey
} from "../../src/integrations/llm/budget.js"
import { resetMetrics } from "../../src/metrics/prometheus.js"
import { createLlmProcessor } from "../../src/queue/jobs/llm-opinion.job.js"
import { startQueueEvents, stopQueueEvents } from "../../src/queue/events.js"
import {
  ANALYSIS_QUEUE,
  LLM_QUEUE,
  QUEUE_PREFIX,
  analysisJobId,
  closeQueues,
  enqueueAnalysis,
  enqueueLlm,
  getQueues,
  llmJobId
} from "../../src/queue/queues.js"
import { processMaintenanceJob, registerSchedules } from "../../src/queue/scheduler.js"
import { analysisChannel, subscribe } from "../../src/realtime/hub.js"
import { consumeTicket, issueTicket } from "../../src/realtime/stream-tickets.js"
import {
  claimDelivery,
  listRecentDeliveries,
  logDelivery,
  RECENT_LIMIT,
  releaseDelivery,
  resetWebhookMemory
} from "../../src/services/webhook.service.js"
import { badGateway, HttpError, notFound } from "../../src/utils/HttpError.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"
import { sendWebhook, WEBHOOK_SECRET, webhookFixture } from "../helpers/webhooks.js"

const TEST_REDIS_URL = process.env.REDIS_URL_TEST ?? "redis://localhost:6379/15"
const PR_URL = "https://github.com/openfield/tinyparse/pull/421"
const FAST_RETRY = { backoff: { type: "fixed", delay: 20 } }

async function redisReachable() {
  const probe = new Redis(TEST_REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 500,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null
  })
  probe.on("error", () => {})
  try {
    await probe.connect()
    return (await probe.ping()) === "PONG"
  } catch {
    return false
  } finally {
    probe.disconnect()
  }
}

const available = await redisReachable()
const workers = []

function startWorker(processor = createAnalyzeProcessor()) {
  const worker = new Worker(ANALYSIS_QUEUE, processor, {
    connection: createBullConnection("test-worker"),
    prefix: QUEUE_PREFIX,
    concurrency: 2
  })
  workers.push(worker)
  return worker
}

function startLlmWorker(processor = createLlmProcessor()) {
  const worker = new Worker(LLM_QUEUE, processor, {
    connection: createBullConnection("test-llm-worker"),
    prefix: QUEUE_PREFIX
  })
  workers.push(worker)
  return worker
}

async function stopWorkers() {
  await Promise.all(workers.splice(0).map((worker) => worker.close()))
}

function waitForAnalysis(id, statuses = ["DONE", "FAILED"]) {
  return expect
    .poll(async () => (await prisma.analysis.findUnique({ where: { id } }))?.status, {
      timeout: 15000,
      interval: 50
    })
    .toSatisfy((status) => statuses.includes(status))
}

async function ownerWithAuth() {
  const user = await createUser()
  return { user, auth: authHeader((await loginAs(app, user)).accessToken) }
}

describe.skipIf(!available)("очередь BullMQ на настоящем Redis", { timeout: 30000 }, () => {
  beforeAll(async () => {
    env.REDIS_URL = TEST_REDIS_URL
    flags.queue = true
    expect(await waitForRedis()).toBe(true)
    startQueueEvents()
  })

  beforeEach(async () => {
    await stopWorkers()
    flags.llm = false
    await getQueues().analysis.obliterate({ force: true })
    await getQueues().llm.obliterate({ force: true })
  })

  afterAll(async () => {
    await stopWorkers()
    await getQueues().analysis.obliterate({ force: true })
    await getQueues().llm.obliterate({ force: true })
    await getQueues().maintenance.obliterate({ force: true })
    await stopQueueEvents()
    await closeQueues()
    await closeRedis()
    flags.queue = false
    env.REDIS_URL = ""
  })

  it("redisHealthy видит Redis", async () => {
    expect(await redisHealthy()).toBe(true)
  })

  it("POST /analyses → 201 QUEUED быстрее 200 мс, воркер доводит до DONE", async () => {
    const { auth } = await ownerWithAuth()
    const started = performance.now()
    const res = await api().post("/api/analyses").set(auth).send({ prUrl: PR_URL }).expect(201)
    const elapsed = performance.now() - started
    expect(res.body.status).toBe("QUEUED")
    expect(res.body.stage).toBe("QUEUED")
    expect(res.body.signals).toEqual([])
    expect(elapsed).toBeLessThan(200)

    const job = await getQueues().analysis.getJob(analysisJobId(res.body))
    expect(job.data).toMatchObject({ analysisId: res.body.id })
    expect(job.opts).toMatchObject({ attempts: 3, backoff: { type: "exponential", delay: 5000 } })

    const events = []
    const unsubscribe = subscribe(analysisChannel(res.body.id), (event) => events.push(event))
    startWorker()
    await waitForAnalysis(res.body.id)
    const report = await api().get(`/api/analyses/${res.body.id}`).set(auth).expect(200)
    expect(report.body).toMatchObject({ status: "DONE", stage: "DONE" })
    expect(report.body.score).toBeGreaterThan(0)
    expect(report.body.signals.length).toBeGreaterThan(0)

    await expect.poll(() => events.at(-1)?.type, { timeout: 5000 }).toBe("llm")
    unsubscribe()
    const stages = events
      .filter((event) => event.type === "status")
      .map((event) => event.data.stage)
    expect(stages).toEqual(expect.arrayContaining(["FETCHING", "ANALYZING", "SAVING", "DONE"]))
    expect(events.find((event) => event.type === "done").data.score).toBe(report.body.score)
    expect(events.at(-1).final).toBe(true)
  })

  it("метрики и состояние системы с очередью: API считает анализы по событиям, воркер — нет", async () => {
    resetMetrics()
    flags.llm = true
    const admin = await createAdmin()
    const adminAuth = authHeader((await loginAs(app, admin)).accessToken)
    const res = await api().post("/api/analyses").set(adminAuth).send({ prUrl: PR_URL }).expect(201)

    const waiting = await api().get("/api/system/status").set(adminAuth).expect(200)
    expect(waiting.body.redis).toBe("ok")
    expect(waiting.body.queues.analysis).toMatchObject({ waiting: 1, active: 0 })
    expect(Object.keys(waiting.body.queues).sort()).toEqual(["analysis", "llm", "maintenance"])
    const gauge = await api().get("/metrics").expect(200)
    expect(gauge.text).toContain('prism_queue_jobs{queue="analysis",state="waiting"} 1')

    startWorker()
    startLlmWorker()
    await waitForAnalysis(res.body.id)
    await expect
      .poll(
        async () => (await prisma.analysis.findUnique({ where: { id: res.body.id } })).llmStatus,
        {
          timeout: 15000,
          interval: 50
        }
      )
      .toBe("DONE")
    const metricLines = async () =>
      (await api().get("/metrics")).text.split("\n").filter((line) => line.startsWith("prism_"))
    await expect
      .poll(metricLines, { timeout: 5000, interval: 50 })
      .toContain('prism_llm_requests_total{status="cached"} 1')
    const text = (await api().get("/metrics")).text
    expect(text).toContain('prism_analyses_total{verdict="REVIEW",trigger="MANUAL"} 1')
    expect(text).toContain('prism_analysis_duration_seconds_count{trigger="MANUAL"} 1')

    const done = await api().get("/api/system/status").set(adminAuth).expect(200)
    expect(done.body.queues.analysis.waiting).toBe(0)
    expect(done.body.failedLastHour).toBe(0)
  })

  it("LLM отдельной задачей: DONE со скором правил сразу, затем задача llm даёт +8 и событие llm", async () => {
    flags.llm = true
    const { auth } = await ownerWithAuth()
    const res = await api().post("/api/analyses").set(auth).send({ prUrl: PR_URL }).expect(201)
    expect(res.body.llmStatus).toBe("PENDING")
    const events = []
    const unsubscribe = subscribe(analysisChannel(res.body.id), (event) => events.push(event))
    startWorker()
    await waitForAnalysis(res.body.id, ["DONE"])
    const done = await prisma.analysis.findUnique({ where: { id: res.body.id } })
    expect(done).toMatchObject({ score: 33, verdict: "REVIEW", llmStatus: "PENDING" })
    const job = await getQueues().llm.getJob(llmJobId(done))
    expect(job.data).toMatchObject({ analysisId: done.id })
    expect(job.opts).toMatchObject({ attempts: 2, backoff: { type: "fixed", delay: 10000 } })
    await expect.poll(() => events.find((event) => event.type === "done")?.data.score).toBe(33)
    expect(events.some((event) => event.type === "llm")).toBe(false)

    startLlmWorker()
    await expect
      .poll(async () => (await prisma.analysis.findUnique({ where: { id: done.id } })).llmStatus, {
        timeout: 10000
      })
      .toBe("DONE")
    const after = await prisma.analysis.findUnique({ where: { id: done.id } })
    expect(after).toMatchObject({ score: 41, verdict: "REVIEW" })
    expect(after.llmOpinion).toMatchObject({
      claimsMatchDiff: false,
      confidence: 0.53,
      cached: true
    })
    await expect.poll(() => events.at(-1)?.type, { timeout: 5000 }).toBe("llm")
    expect(events.at(-1)).toMatchObject({
      final: true,
      data: { id: done.id, llmStatus: "DONE", score: 41, verdict: "REVIEW" }
    })
    unsubscribe()
  })

  it("rerun с очередью → 202 { id, status: QUEUED } и аудит", async () => {
    const { auth } = await ownerWithAuth()
    const res = await api().post("/api/analyses").set(auth).send({ prUrl: PR_URL }).expect(201)
    startWorker()
    await waitForAnalysis(res.body.id)
    const rerun = await api().post(`/api/analyses/${res.body.id}/rerun`).set(auth).expect(202)
    expect(rerun.body).toEqual({ id: res.body.id, status: "QUEUED" })
    const jobs = await getQueues().analysis.getJobs(["waiting", "active", "completed", "delayed"])
    expect(jobs.some((job) => job.id.includes("~rerun-"))).toBe(true)
    await waitForAnalysis(res.body.id)
    expect(await prisma.auditLog.count({ where: { action: "analysis.rerun" } })).toBe(1)
  })

  it("ошибка GitHub 5xx → повтор, вторая попытка успешна", async () => {
    const real = await getGithubClient()
    let calls = 0
    const flaky = {
      ...real,
      getPull: (...args) => {
        calls += 1
        if (calls === 1) {
          throw badGateway()
        }
        return real.getPull(...args)
      }
    }
    const user = await createUser()
    const repository = await createRepository(user, { owner: "openfield", name: "tinyparse" })
    const analysis = await createAnalysis(user, repository, { prNumber: 421, headSha: "retry-sha" })
    startWorker(createAnalyzeProcessor({ client: flaky }))
    const job = await enqueueAnalysis(analysis, { jobOptions: FAST_RETRY })
    await waitForAnalysis(analysis.id, ["DONE"])
    expect(calls).toBe(2)
    await expect.poll(() => job.getState()).toBe("completed")
    const finished = await getQueues().analysis.getJob(job.id)
    expect(finished.attemptsStarted).toBe(2)
    expect(finished.attemptsMade).toBe(2)
  })

  it("все попытки исчерпаны → FAILED с кодом ошибки", async () => {
    let calls = 0
    const failing = {
      getPull: () => {
        calls += 1
        return Promise.reject(badGateway())
      }
    }
    const user = await createUser()
    const repository = await createRepository(user)
    const analysis = await createAnalysis(user, repository, { headSha: "fail-sha" })
    startWorker(createAnalyzeProcessor({ client: failing }))
    const job = await enqueueAnalysis(analysis, { jobOptions: FAST_RETRY })
    await waitForAnalysis(analysis.id, ["FAILED"])
    await expect.poll(() => job.getState()).toBe("failed")
    expect(calls).toBe(3)
    const failed = await prisma.analysis.findUnique({ where: { id: analysis.id } })
    expect(failed.errorCode).toBe("GITHUB_UNAVAILABLE")
  })

  it("ошибка 4xx не повторяется: одна попытка и FAILED", async () => {
    let calls = 0
    const missing = {
      getPull: () => {
        calls += 1
        return Promise.reject(notFound("PR_NOT_FOUND", "PR не найден"))
      }
    }
    const user = await createUser()
    const repository = await createRepository(user)
    const analysis = await createAnalysis(user, repository, { headSha: "missing-sha" })
    startWorker(createAnalyzeProcessor({ client: missing }))
    await enqueueAnalysis(analysis, { jobOptions: FAST_RETRY })
    await waitForAnalysis(analysis.id, ["FAILED"])
    expect(calls).toBe(1)
    expect((await prisma.analysis.findUnique({ where: { id: analysis.id } })).errorCode).toBe(
      "PR_NOT_FOUND"
    )
  })

  it("лимит GitHub → задача откладывается до resetAt + 5 с, анализ снова QUEUED", async () => {
    const resetAt = new Date(Date.now() + 60000).toISOString()
    const limited = {
      getPull: () => Promise.reject(new HttpError(429, "GITHUB_RATE_LIMITED", "Лимит", { resetAt }))
    }
    const user = await createUser()
    const repository = await createRepository(user)
    const analysis = await createAnalysis(user, repository, { headSha: "limited-sha" })
    startWorker(createAnalyzeProcessor({ client: limited }))
    const job = await enqueueAnalysis(analysis)
    await expect.poll(() => job.getState(), { timeout: 10000 }).toBe("delayed")
    const delayed = await getQueues().analysis.getJob(job.id)
    const runAt = Number(
      await getRedis().zscore(`${QUEUE_PREFIX}:${ANALYSIS_QUEUE}:delayed`, job.id)
    )
    expect(Math.abs(Math.floor(runAt / 4096) - (Date.parse(resetAt) + 5000))).toBeLessThan(1000)
    expect((await prisma.analysis.findUnique({ where: { id: analysis.id } })).status).toBe("QUEUED")
    await delayed.remove()
  })

  it("jobId дедуплицирует две постановки одного коммита", async () => {
    const user = await createUser()
    const repository = await createRepository(user)
    const analysis = await createAnalysis(user, repository, { headSha: "dedupe-sha" })
    const first = await enqueueAnalysis(analysis)
    const second = await enqueueAnalysis(analysis)
    expect(second.id).toBe(first.id)
    expect(first.id).toBe(
      `${repository.fullName.replace("/", "_")}_${analysis.prNumber}@dedupe-sha`
    )
    const counts = await getQueues().analysis.getJobCounts("waiting", "delayed", "active")
    expect(counts.waiting + counts.delayed + counts.active).toBe(1)
  })

  it("завершённая задача того же коммита не мешает новой постановке (rerun)", async () => {
    const user = await createUser()
    const repository = await createRepository(user, { owner: "openfield", name: "tinyparse" })
    const analysis = await createAnalysis(user, repository, { prNumber: 421, headSha: "again-sha" })
    startWorker()
    const done = await enqueueAnalysis(analysis)
    await waitForAnalysis(analysis.id, ["DONE"])
    await expect.poll(() => done.getState()).toBe("completed")
    await prisma.analysis.update({ where: { id: analysis.id }, data: { status: "QUEUED" } })
    const next = await enqueueAnalysis(analysis)
    expect(await next.getState()).not.toBe("completed")
    await waitForAnalysis(analysis.id, ["DONE"])
  })

  it("билеты потоков хранятся в Redis с TTL 30 с и расходуются через GETDEL", async () => {
    const { ticket } = await issueTicket({ userId: 5, analysisId: 9 })
    const ttl = await getRedis().ttl(`sse:ticket:${ticket}`)
    expect(ttl).toBeGreaterThan(0)
    expect(ttl).toBeLessThanOrEqual(30)
    expect(await consumeTicket(ticket, { analysisId: 9 })).toEqual({ userId: 5, analysisId: 9 })
    expect(await getRedis().exists(`sse:ticket:${ticket}`)).toBe(0)
    expect(await consumeTicket(ticket, { analysisId: 9 })).toBeNull()
  })

  it("расписание ретеншна регистрируется по cron 0 3 * * *", async () => {
    await registerSchedules(getQueues())
    const schedulers = await getQueues().maintenance.getJobSchedulers()
    expect(schedulers).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: "retention", pattern: "0 3 * * *" })])
    )
    await expect(processMaintenanceJob({ name: "unknown" })).rejects.toThrow("Неизвестная")
  })

  it("вебхук: доставки в Redis с TTL суток, журнал webhooks:recent, анализ через очередь", async () => {
    const redis = getRedis()
    await redis.del("webhooks:recent", "webhook:redis-delivery-1")
    flags.githubApp = true
    env.GITHUB_WEBHOOK_SECRET = WEBHOOK_SECRET
    try {
      const user = await createUser()
      await createRepository(user, {
        owner: "openfield",
        name: "tinyparse",
        githubRepoId: 812345601
      })
      startWorker()
      const payload = webhookFixture("pull_request.opened")
      const first = await sendWebhook("pull_request", payload, {
        deliveryId: "redis-delivery-1"
      }).expect(202)
      const ttl = await redis.ttl("webhook:redis-delivery-1")
      expect(ttl).toBeGreaterThan(86000)
      expect(ttl).toBeLessThanOrEqual(86400)
      resetWebhookMemory()
      const again = await sendWebhook("pull_request", payload, {
        deliveryId: "redis-delivery-1"
      }).expect(200)
      expect(again.body).toEqual({ duplicate: true })
      await waitForAnalysis(first.body.analysisId, ["DONE"])
      const recent = await listRecentDeliveries()
      expect(recent.slice(0, 2).map((row) => row.result)).toEqual(["duplicate", "queued"])
      expect(await redis.llen("webhooks:recent")).toBe(2)
      for (let index = 0; index < RECENT_LIMIT + 5; index += 1) {
        await logDelivery({
          deliveryId: `bulk-${index}`,
          event: "ping",
          result: "ping",
          status: 200
        })
      }
      expect(await redis.llen("webhooks:recent")).toBe(RECENT_LIMIT)
      expect(await claimDelivery("redis-delivery-2")).toBe(true)
      await releaseDelivery("redis-delivery-2")
      expect(await redis.exists("webhook:redis-delivery-2")).toBe(0)
    } finally {
      flags.githubApp = false
      env.GITHUB_WEBHOOK_SECRET = undefined
      resetWebhookMemory()
      await redis.del("webhooks:recent", "webhook:redis-delivery-1")
    }
  })

  it("бюджет и кэш LLM в Redis: INCR с TTL 2 суток, отказ сверх лимита без счёта, кэш на 30 дней", async () => {
    const redis = getRedis()
    const now = new Date("2026-12-03T12:00:00Z")
    const key = usageKey(now)
    await redis.del(key, opinionKey("redis-sha", "m"))
    try {
      expect(await tryConsume({ limit: 2, now })).toBe(true)
      expect(await tryConsume({ limit: 2, now })).toBe(true)
      expect(await tryConsume({ limit: 2, now })).toBe(false)
      expect(await redis.get(key)).toBe("2")
      expect(await getUsage({ limit: 2, now })).toEqual({ today: 2, limit: 2 })
      const ttl = await redis.ttl(key)
      expect(ttl).toBeGreaterThan(172000)
      expect(ttl).toBeLessThanOrEqual(172800)

      await cacheOpinion("redis-sha", "m", {
        claimsMatchDiff: true,
        confidence: 0.7,
        reasons: ["ok"]
      })
      resetLlmMemory()
      expect(await getCachedOpinion("redis-sha", "m")).toEqual({
        claimsMatchDiff: true,
        confidence: 0.7,
        reasons: ["ok"]
      })
      expect(await redis.ttl(opinionKey("redis-sha", "m"))).toBeGreaterThan(30 * 86400 - 60)
    } finally {
      await redis.del(key, opinionKey("redis-sha", "m"))
    }
  })

  it("готовность: очередь включена и Redis жив → /api/ready 200", async () => {
    const res = await api().get("/api/ready").expect(200)
    expect(res.body).toEqual({ status: "ready", db: "ok", redis: "ok" })
  })
})

describe.skipIf(!available)("подключение к Redis при старте процесса", { timeout: 30000 }, () => {
  beforeAll(() => {
    env.REDIS_URL = TEST_REDIS_URL
    flags.queue = true
  })

  afterAll(async () => {
    await closeQueues()
    await closeRedis()
    flags.queue = false
    env.REDIS_URL = ""
  })

  it("сразу после старта задача второго мнения ставится: waitForRedis дожидается подключения", async () => {
    await closeRedis()
    const user = await createUser()
    const repository = await createRepository()
    const analysis = await createAnalysis(user, repository, {
      status: "DONE",
      llmStatus: "PENDING"
    })
    expect(getRedis().status).not.toBe("ready")
    expect(await waitForRedis()).toBe(true)
    await enqueueLlm(analysis)
    const job = await getQueues().llm.getJob(llmJobId(analysis))
    expect(job.data.analysisId).toBe(analysis.id)
    await getQueues().llm.obliterate({ force: true })
  })

  it("waitForRedis отвечает false без REDIS_URL и по таймауту, если Redis недоступен", async () => {
    await closeRedis()
    env.REDIS_URL = ""
    expect(await waitForRedis()).toBe(false)
    env.REDIS_URL = "redis://localhost:1/0"
    const started = performance.now()
    expect(await waitForRedis(200)).toBe(false)
    expect(performance.now() - started).toBeLessThan(1500)
    await closeRedis()
    env.REDIS_URL = TEST_REDIS_URL
    expect(await waitForRedis()).toBe(true)
  })
})
