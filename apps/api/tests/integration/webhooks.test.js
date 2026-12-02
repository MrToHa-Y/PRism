import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { env } from "../../src/config/env.js"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import { listRecentDeliveries, resetWebhookMemory } from "../../src/services/webhook.service.js"
import { createRepository, createUser } from "../helpers/factories.js"
import { sendWebhook, WEBHOOK_SECRET, webhookFixture } from "../helpers/webhooks.js"

const TINYPARSE_ID = 812345601
const KVCACHE_ID = 812345602
const INSTALLATION_ID = 58123401

function connectTinyparse(user, overrides = {}) {
  return createRepository(user, {
    owner: "openfield",
    name: "tinyparse",
    githubRepoId: TINYPARSE_ID,
    ...overrides
  })
}

function waitForStatus(id, statuses = ["DONE", "FAILED"]) {
  return expect
    .poll(async () => (await prisma.analysis.findUnique({ where: { id } }))?.status, {
      timeout: 10000,
      interval: 50
    })
    .toSatisfy((status) => statuses.includes(status))
}

beforeEach(() => {
  flags.githubApp = true
  env.GITHUB_WEBHOOK_SECRET = WEBHOOK_SECRET
})

afterEach(() => {
  flags.githubApp = false
  flags.queue = false
  env.GITHUB_WEBHOOK_SECRET = undefined
  resetWebhookMemory()
})

describe("POST /api/webhooks/github — подпись и доставки", () => {
  it("GITHUB_APP=false → 404 FEATURE_DISABLED", async () => {
    flags.githubApp = false
    const res = await sendWebhook("ping", { zen: "Keep it logically awesome." }).expect(404)
    expect(res.body.error.code).toBe("FEATURE_DISABLED")
  })

  it("подделанная, отсутствующая и чужая подпись → 401 INVALID_SIGNATURE, запись в журнале", async () => {
    const payload = webhookFixture("pull_request.opened")
    const forged = await sendWebhook("pull_request", payload, {
      signature: `sha256=${"f".repeat(64)}`,
      deliveryId: "forged-1"
    }).expect(401)
    expect(forged.body.error.code).toBe("INVALID_SIGNATURE")
    await sendWebhook("pull_request", payload, { signature: null }).expect(401)
    await sendWebhook("pull_request", payload, { secret: "attacker-secret" }).expect(401)
    expect(await prisma.analysis.count()).toBe(0)
    const [latest] = await listRecentDeliveries()
    expect(latest).toMatchObject({ result: "invalid_signature", status: 401 })
    expect((await listRecentDeliveries()).find((row) => row.deliveryId === "forged-1")).toBeTruthy()
  })

  it("подпись считается от байтов: тот же JSON с другими пробелами не проходит", async () => {
    const payload = webhookFixture("pull_request.opened")
    const signedCompact = await import("../../src/integrations/github/webhook-verify.js").then(
      (m) => m.signPayload(JSON.stringify(payload), WEBHOOK_SECRET)
    )
    await sendWebhook("pull_request", JSON.stringify(payload, null, 2), {
      signature: signedCompact
    }).expect(401)
  })

  it("без секрета на сервере любая подпись отклоняется", async () => {
    env.GITHUB_WEBHOOK_SECRET = undefined
    await sendWebhook("ping", { zen: "x" }).expect(401)
  })

  it("ping → 200 { pong: true }", async () => {
    const res = await sendWebhook("ping", { zen: "Design for failure.", hook_id: 123 }).expect(200)
    expect(res.body).toEqual({ pong: true, hookId: 123 })
  })

  it("битый JSON с верной подписью → 400 INVALID_JSON; без заголовков события → 400", async () => {
    const bad = await sendWebhook("pull_request", "{not json").expect(400)
    expect(bad.body.error.code).toBe("INVALID_JSON")
    await sendWebhook(null, { zen: "x" }).expect(400)
    await sendWebhook("ping", { zen: "x" }, { deliveryId: null }).expect(400)
    await sendWebhook("ping", { zen: "x" }, { contentType: "text/plain" }).expect(400)
  })

  it("повтор той же доставки → 200 { duplicate: true }, анализ один", async () => {
    const user = await createUser()
    await connectTinyparse(user)
    const payload = webhookFixture("pull_request.opened")
    const first = await sendWebhook("pull_request", payload, { deliveryId: "delivery-42" }).expect(
      202
    )
    await waitForStatus(first.body.analysisId)
    const again = await sendWebhook("pull_request", payload, { deliveryId: "delivery-42" }).expect(
      200
    )
    expect(again.body).toEqual({ duplicate: true })
    expect(await prisma.analysis.count()).toBe(1)
    const [latest] = await listRecentDeliveries()
    expect(latest).toMatchObject({ deliveryId: "delivery-42", result: "duplicate", status: 200 })
  })

  it("неизвестное событие → 200 ignored", async () => {
    const res = await sendWebhook("star", { action: "created" }).expect(200)
    expect(res.body).toEqual({ ignored: "event_star" })
  })
})

describe("pull_request", () => {
  it("opened для подключённого репозитория → 202 { analysisId }, анализ WEBHOOK доходит до DONE", async () => {
    const user = await createUser()
    const repository = await connectTinyparse(user)
    const res = await sendWebhook("pull_request", webhookFixture("pull_request.opened")).expect(202)
    expect(res.body).toEqual({ analysisId: expect.any(Number) })
    const created = await prisma.analysis.findUnique({ where: { id: res.body.analysisId } })
    expect(created).toMatchObject({
      repositoryId: repository.id,
      createdById: null,
      trigger: "WEBHOOK",
      prNumber: 421,
      prKey: "openfield/tinyparse#421",
      headSha: "71f77d29ca184a9c061a2c2637c7f30dc6ca3e16",
      authorLogin: "tchen"
    })
    await waitForStatus(res.body.analysisId, ["DONE"])
    const done = await prisma.analysis.findUnique({ where: { id: res.body.analysisId } })
    expect(done).toMatchObject({ score: 41, verdict: "REVIEW" })
    const [latest] = await listRecentDeliveries()
    expect(latest).toMatchObject({
      event: "pull_request",
      action: "opened",
      repo: "openfield/tinyparse",
      result: "queued",
      status: 202
    })
  })

  it("synchronize, reopened и ready_for_review тоже запускают анализ", async () => {
    const user = await createUser()
    await connectTinyparse(user)
    const sync = await sendWebhook(
      "pull_request",
      webhookFixture("pull_request.synchronize")
    ).expect(202)
    await waitForStatus(sync.body.analysisId)
    for (const action of ["reopened", "ready_for_review"]) {
      const payload = webhookFixture("pull_request.opened")
      payload.action = action
      payload.pull_request.head.sha = `${action}-sha`
      const res = await sendWebhook("pull_request", payload).expect(202)
      await waitForStatus(res.body.analysisId)
    }
    expect(await prisma.analysis.count({ where: { trigger: "WEBHOOK" } })).toBe(3)
  })

  it("новая доставка того же коммита → 200 { duplicate: true, analysisId }", async () => {
    const user = await createUser()
    await connectTinyparse(user)
    const payload = webhookFixture("pull_request.opened")
    const first = await sendWebhook("pull_request", payload).expect(202)
    await waitForStatus(first.body.analysisId)
    const second = await sendWebhook("pull_request", payload).expect(200)
    expect(second.body).toEqual({ duplicate: true, analysisId: first.body.analysisId })
  })

  it("неподключённый репозиторий → 200 ignored, анализ не создаётся", async () => {
    const res = await sendWebhook("pull_request", webhookFixture("pull_request.opened")).expect(200)
    expect(res.body).toEqual({ ignored: "repository_not_connected" })
    expect(await prisma.analysis.count()).toBe(0)
  })

  it("autoAnalyze = false → 200 ignored", async () => {
    const user = await createUser()
    await connectTinyparse(user, { autoAnalyze: false })
    const res = await sendWebhook("pull_request", webhookFixture("pull_request.opened")).expect(200)
    expect(res.body).toEqual({ ignored: "auto_analyze_disabled" })
  })

  it("closed и черновик → 200 ignored", async () => {
    const user = await createUser()
    await connectTinyparse(user)
    const closed = webhookFixture("pull_request.opened")
    closed.action = "closed"
    expect((await sendWebhook("pull_request", closed).expect(200)).body).toEqual({
      ignored: "action_closed"
    })
    const draft = webhookFixture("pull_request.opened")
    draft.pull_request.draft = true
    expect((await sendWebhook("pull_request", draft).expect(200)).body).toEqual({
      ignored: "draft"
    })
    const broken = webhookFixture("pull_request.opened")
    delete broken.pull_request.head
    expect((await sendWebhook("pull_request", broken).expect(200)).body).toEqual({
      ignored: "malformed_payload"
    })
  })

  it("репозиторий без githubRepoId находится по fullName без учёта регистра", async () => {
    const user = await createUser()
    await createRepository(user, { owner: "OpenField", name: "TinyParse" })
    const res = await sendWebhook("pull_request", webhookFixture("pull_request.opened")).expect(202)
    await waitForStatus(res.body.analysisId)
  })

  it("получатели входящих: владелец репозитория видит анализ из вебхука", async () => {
    const user = await createUser()
    await connectTinyparse(user)
    const res = await sendWebhook("pull_request", webhookFixture("pull_request.opened")).expect(202)
    await waitForStatus(res.body.analysisId)
    const analysis = await prisma.analysis.findUnique({
      where: { id: res.body.analysisId },
      include: { repository: true }
    })
    expect(analysis.repository.addedById).toBe(user.id)
  })

  it("очередь включена, Redis недоступен → 503, доставку можно переотправить", async () => {
    const user = await createUser()
    await connectTinyparse(user)
    flags.queue = true
    const payload = webhookFixture("pull_request.opened")
    const res = await sendWebhook("pull_request", payload, { deliveryId: "retry-me" }).expect(503)
    expect(res.body.error.code).toBe("QUEUE_UNAVAILABLE")
    expect(await prisma.analysis.count()).toBe(0)
    flags.queue = false
    const retried = await sendWebhook("pull_request", payload, { deliveryId: "retry-me" }).expect(
      202
    )
    await waitForStatus(retried.body.analysisId)
  })
})

describe("installation и installation_repositories", () => {
  it("installation.created создаёт репозитории без владельца и пишет аудит", async () => {
    const res = await sendWebhook("installation", webhookFixture("installation.created")).expect(
      200
    )
    expect(res.body).toEqual({ linked: 1 })
    const repository = await prisma.repository.findFirst({ where: { githubRepoId: TINYPARSE_ID } })
    expect(repository).toMatchObject({
      fullName: "openfield/tinyparse",
      owner: "openfield",
      name: "tinyparse",
      installationId: INSTALLATION_ID,
      addedById: null,
      autoAnalyze: true
    })
    const entry = await prisma.auditLog.findFirst({ where: { action: "github.installation" } })
    expect(entry).toMatchObject({
      actorId: null,
      entity: "Repository",
      entityId: String(INSTALLATION_ID)
    })
    expect(entry.after).toMatchObject({ source: "webhook", repositories: ["openfield/tinyparse"] })
  })

  it("существующий репозиторий привязывается к установке, владелец сохраняется", async () => {
    const user = await createUser()
    const existing = await createRepository(user, { owner: "openfield", name: "tinyparse" })
    await sendWebhook("installation", webhookFixture("installation.created")).expect(200)
    const updated = await prisma.repository.findUnique({ where: { id: existing.id } })
    expect(updated).toMatchObject({
      installationId: INSTALLATION_ID,
      githubRepoId: TINYPARSE_ID,
      addedById: user.id
    })
    expect(await prisma.repository.count()).toBe(1)
  })

  it("added привязывает, removed отвязывает и выключает автоанализ, анализы остаются", async () => {
    const user = await createUser()
    await sendWebhook("installation", webhookFixture("installation.created")).expect(200)
    const added = await sendWebhook(
      "installation_repositories",
      webhookFixture("installation_repositories.added")
    ).expect(200)
    expect(added.body).toEqual({ linked: 1, unlinked: 0 })
    const kvcache = await prisma.repository.findFirst({ where: { githubRepoId: KVCACHE_ID } })
    expect(kvcache).toMatchObject({
      fullName: "openfield/kvcache",
      installationId: INSTALLATION_ID
    })
    await prisma.analysis.create({
      data: {
        repositoryId: kvcache.id,
        createdById: user.id,
        prNumber: 88,
        prUrl: "https://github.com/openfield/kvcache/pull/88",
        prKey: "openfield/kvcache#88",
        title: "CI",
        authorLogin: "build-bot-x",
        headSha: "kvcache-sha"
      }
    })

    const removed = await sendWebhook(
      "installation_repositories",
      webhookFixture("installation_repositories.removed")
    ).expect(200)
    expect(removed.body).toEqual({ linked: 0, unlinked: 1 })
    const detached = await prisma.repository.findUnique({ where: { id: kvcache.id } })
    expect(detached).toMatchObject({ installationId: null, autoAnalyze: false })
    expect(await prisma.analysis.count({ where: { repositoryId: kvcache.id } })).toBe(1)
    const tinyparse = await prisma.repository.findFirst({ where: { githubRepoId: TINYPARSE_ID } })
    expect(tinyparse.installationId).toBe(INSTALLATION_ID)
  })

  it("installation.deleted отвязывает все репозитории установки", async () => {
    await sendWebhook("installation", webhookFixture("installation.created")).expect(200)
    await sendWebhook(
      "installation_repositories",
      webhookFixture("installation_repositories.added")
    ).expect(200)
    const res = await sendWebhook("installation", webhookFixture("installation.deleted")).expect(
      200
    )
    expect(res.body).toEqual({ unlinked: 2 })
    expect(await prisma.repository.count({ where: { installationId: { not: null } } })).toBe(0)
    expect(await prisma.repository.count({ where: { autoAnalyze: true } })).toBe(0)
  })

  it("повторная установка снова включает автоанализ", async () => {
    await sendWebhook("installation", webhookFixture("installation.created")).expect(200)
    await sendWebhook("installation", webhookFixture("installation.deleted")).expect(200)
    await sendWebhook("installation", webhookFixture("installation.created")).expect(200)
    const repository = await prisma.repository.findFirst({ where: { githubRepoId: TINYPARSE_ID } })
    expect(repository).toMatchObject({ installationId: INSTALLATION_ID, autoAnalyze: true })
  })

  it("другие действия установки и битые тела → 200 ignored", async () => {
    const suspended = webhookFixture("installation.created")
    suspended.action = "unsuspend"
    expect((await sendWebhook("installation", suspended).expect(200)).body).toEqual({
      ignored: "action_unsuspend"
    })
    expect((await sendWebhook("installation", { action: "created" }).expect(200)).body).toEqual({
      ignored: "malformed_payload"
    })
    expect(
      (await sendWebhook("installation_repositories", { action: "added" }).expect(200)).body
    ).toEqual({ ignored: "malformed_payload" })
  })
})
