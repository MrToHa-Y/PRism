import { Prisma } from "@prisma/client"
import { parsePrUrl } from "@prism/shared"
import { flags } from "../config/flags.js"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { getGithubClient } from "../integrations/github/client.js"
import { enqueueAnalysis, isQueueAvailable, queueUnavailable } from "../queue/queues.js"
import { createdEvent } from "../realtime/analysis-events.js"
import { publishUserEvent } from "../realtime/hub.js"
import { badRequest, conflict, notFound } from "../utils/HttpError.js"
import { buildMeta, toSkipTake } from "../utils/pagination.js"
import { publicUserSelect } from "../utils/publicUser.js"
import { analysisAudience, analysisScopeWhere, assertAnalysisAccess } from "./access.service.js"
import { markFailed, runAnalysisPipeline } from "./analysis-runner.service.js"
import * as audit from "./audit.service.js"
import { buildComment } from "./comment.service.js"
import { initialLlmStatus } from "./llm.service.js"
import { getEnabledRules } from "./rule.service.js"
import { bumpStatsVersion } from "./stats.service.js"

export const ANALYSIS_LIST_SELECT = {
  id: true,
  prKey: true,
  prUrl: true,
  title: true,
  authorLogin: true,
  authorAvatar: true,
  headSha: true,
  status: true,
  stage: true,
  trigger: true,
  score: true,
  verdict: true,
  categoryPoints: true,
  aiTraces: true,
  decision: true,
  llmStatus: true,
  createdAt: true,
  repository: { select: { id: true, fullName: true } }
}

const RULE_REF_SELECT = {
  id: true,
  code: true,
  name: true,
  category: true,
  weight: true,
  description: true,
  howToAvoid: true
}

const REPORT_INCLUDE = {
  repository: {
    select: {
      id: true,
      fullName: true,
      reviewThreshold: true,
      slopThreshold: true,
      installationId: true,
      checkRunEnabled: true
    }
  },
  createdBy: { select: publicUserSelect },
  decidedBy: { select: publicUserSelect },
  signals: {
    include: { rule: { select: RULE_REF_SELECT } },
    orderBy: [{ points: "desc" }, { ruleId: "asc" }]
  }
}

const ACTIVE_STATUSES = ["QUEUED", "RUNNING"]

function listWhere(user, query) {
  const filters = []
  if (query.verdict) {
    filters.push({ verdict: { in: query.verdict } })
  }
  if (query.repositoryId) {
    filters.push({ repositoryId: query.repositoryId })
  }
  if (query.author) {
    filters.push({ authorLogin: { equals: query.author, mode: "insensitive" } })
  }
  if (query.minScore != null || query.maxScore != null) {
    filters.push({ score: { gte: query.minScore, lte: query.maxScore } })
  }
  for (const key of ["decision", "status", "trigger"]) {
    if (query[key]) {
      filters.push({ [key]: query[key] })
    }
  }
  if (query.q) {
    filters.push({
      OR: [
        { title: { contains: query.q, mode: "insensitive" } },
        { prKey: { contains: query.q, mode: "insensitive" } }
      ]
    })
  }
  if (query.from || query.to) {
    filters.push({ createdAt: { gte: query.from, lte: query.to } })
  }
  return { AND: [analysisScopeWhere(user), ...filters] }
}

function listOrder({ sort, order }) {
  const primary =
    sort === "score" ? { score: { sort: order, nulls: "last" } } : { createdAt: order }
  return [primary, { id: order }]
}

export async function listAnalyses(user, query) {
  const where = listWhere(user, query)
  const { page, limit } = query
  const [data, total] = await Promise.all([
    prisma.analysis.findMany({
      where,
      select: ANALYSIS_LIST_SELECT,
      orderBy: listOrder(query),
      ...toSkipTake({ page, limit })
    }),
    prisma.analysis.count({ where })
  ])
  return { data, meta: buildMeta({ page, limit, total }) }
}

export async function buildReport(id) {
  const analysis = await prisma.analysis.findUnique({ where: { id }, include: REPORT_INCLUDE })
  if (!analysis) {
    throw notFound("NOT_FOUND", "Анализ не найден")
  }
  if (analysis.status !== "DONE") {
    return { ...analysis, notTriggered: [] }
  }
  const triggered = new Set(analysis.signals.map((signal) => signal.ruleId))
  const enabled = await getEnabledRules()
  const notTriggered = enabled
    .filter((rule) => !triggered.has(rule.id))
    .filter((rule) => rule.category !== "llm" || analysis.llmStatus !== "DISABLED")
    .map((rule) => Object.fromEntries(Object.keys(RULE_REF_SELECT).map((key) => [key, rule[key]])))
  return { ...analysis, notTriggered }
}

export async function getReport(user, id) {
  await assertAnalysisAccess(user, id)
  return buildReport(id)
}

async function findOrCreateRepository(user, parsed, pull) {
  const existing = await prisma.repository.findFirst({
    where: { fullName: { equals: parsed.fullName, mode: "insensitive" } }
  })
  if (existing) {
    return existing
  }
  try {
    return await prisma.repository.create({
      data: {
        fullName: parsed.fullName,
        owner: parsed.owner,
        name: parsed.repo,
        defaultBranch: pull.base?.repo?.default_branch ?? null,
        addedById: user.id
      }
    })
  } catch (error) {
    if (error.code === "P2002") {
      return prisma.repository.findUnique({ where: { fullName: parsed.fullName } })
    }
    throw error
  }
}

async function analysisExists(repository, number, headSha) {
  const existing = await prisma.analysis.findUnique({
    where: {
      repositoryId_prNumber_headSha_isReference: {
        repositoryId: repository.id,
        prNumber: number,
        headSha,
        isReference: false
      }
    },
    select: { id: true }
  })
  return conflict("ANALYSIS_EXISTS", "Этот коммит PR уже проанализирован", [
    { path: "prUrl", message: "Анализ уже существует", analysisId: existing?.id ?? null }
  ])
}

function analysisData(repository, prNumber, pull, { createdById, trigger }) {
  return {
    repositoryId: repository.id,
    createdById,
    prNumber,
    prUrl: `https://github.com/${repository.fullName}/pull/${prNumber}`,
    prKey: `${repository.fullName}#${prNumber}`,
    title: pull.title ?? "",
    authorLogin: pull.user?.login ?? "unknown",
    authorAvatar: pull.user?.avatar_url ?? null,
    headSha: pull.head.sha,
    headRef: pull.head?.ref ?? null,
    baseRef: pull.base?.ref ?? null,
    trigger,
    llmStatus: initialLlmStatus()
  }
}

export async function createFromWebhook(pull, repository, options = {}) {
  assertQueueReady()
  let analysis
  try {
    analysis = await prisma.analysis.create({
      data: analysisData(repository, pull.number, pull, { createdById: null, trigger: "WEBHOOK" })
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await analysisExists(repository, pull.number, pull.head.sha)
      return { duplicate: true, analysisId: existing.details[0].analysisId }
    }
    throw error
  }
  if (flags.queue) {
    await enqueueCreated(analysis, options.requestId)
  } else {
    setImmediate(() => {
      runAnalysisPipeline(analysis.id, {
        client: options.client,
        requestId: options.requestId
      }).catch((error) =>
        logger.error({ err: error, analysisId: analysis.id }, "Фоновый анализ не выполнен")
      )
    })
  }
  return { analysisId: analysis.id }
}

export async function createManual(user, { prUrl }, options = {}) {
  const parsed = parsePrUrl(prUrl)
  if (!parsed) {
    throw badRequest("VALIDATION_ERROR", "Некорректная ссылка на PR", [
      { path: "prUrl", message: "Ожидается ссылка вида https://github.com/owner/repo/pull/123" }
    ])
  }
  assertQueueReady()
  const client = options.client ?? (await getGithubClient())
  const pull = await client.getPull(parsed.owner, parsed.repo, parsed.number)
  const repository = await findOrCreateRepository(user, parsed, pull)
  let analysis
  try {
    analysis = await prisma.analysis.create({
      data: analysisData(repository, parsed.number, pull, {
        createdById: user.id,
        trigger: options.trigger ?? "MANUAL"
      })
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw await analysisExists(repository, parsed.number, pull.head.sha)
    }
    throw error
  }
  if (flags.queue) {
    await enqueueCreated(analysis, options.requestId)
  } else {
    await runAnalysisPipeline(analysis.id, { client, requestId: options.requestId })
  }
  return buildReport(analysis.id)
}

async function enqueueCreated(analysis, requestId) {
  try {
    await enqueueAnalysis(analysis, { requestId })
  } catch (error) {
    await prisma.analysis.delete({ where: { id: analysis.id } }).catch(() => {})
    throw error.code === "QUEUE_UNAVAILABLE" ? error : queueUnavailable()
  }
  const created = await prisma.analysis.findUnique({
    where: { id: analysis.id },
    include: { repository: { select: { id: true, fullName: true, addedById: true } } }
  })
  publishUserEvent(await analysisAudience(created), "analysis.created", createdEvent(created))
}

function assertQueueReady() {
  if (flags.queue && !isQueueAvailable()) {
    throw queueUnavailable()
  }
}

export async function decide(user, id, { decision, notes }, { requestId } = {}) {
  const analysis = await assertAnalysisAccess(user, id)
  if (analysis.status !== "DONE") {
    throw conflict("ANALYSIS_NOT_READY", "Решение можно принять только по завершённому анализу")
  }
  const data = { decision, decidedById: user.id, decidedAt: new Date() }
  if (notes !== undefined) {
    data.notes = notes
  }
  await prisma.$transaction(async (tx) => {
    await tx.analysis.update({ where: { id }, data })
    await audit.record(
      {
        actorId: user.id,
        action: "analysis.decision",
        entity: "Analysis",
        entityId: id,
        before: { decision: analysis.decision, notes: analysis.notes },
        after: { decision, notes: notes === undefined ? analysis.notes : notes },
        requestId
      },
      tx
    )
  })
  await bumpStatsVersion()
  return buildReport(id)
}

export async function removeAnalysis(user, id, { requestId } = {}) {
  const analysis = await assertAnalysisAccess(user, id)
  await prisma.$transaction(async (tx) => {
    await audit.record(
      {
        actorId: user.id,
        action: "analysis.delete",
        entity: "Analysis",
        entityId: id,
        before: { prKey: analysis.prKey, score: analysis.score, verdict: analysis.verdict },
        requestId
      },
      tx
    )
    await tx.analysis.delete({ where: { id } })
  })
  await bumpStatsVersion()
}

export async function rerun(user, id, options = {}) {
  const analysis = await assertAnalysisAccess(user, id)
  if (ACTIVE_STATUSES.includes(analysis.status)) {
    throw conflict("CONFLICT", "Анализ уже выполняется")
  }
  assertQueueReady()
  await prisma.$transaction(async (tx) => {
    await tx.analysisSignal.deleteMany({ where: { analysisId: id } })
    await tx.analysis.update({
      where: { id },
      data: {
        status: "QUEUED",
        stage: "QUEUED",
        score: null,
        verdict: null,
        llmStatus: initialLlmStatus(),
        llmOpinion: Prisma.DbNull,
        errorCode: null,
        errorMessage: null
      }
    })
    await audit.record(
      {
        actorId: user.id,
        action: "analysis.rerun",
        entity: "Analysis",
        entityId: id,
        before: { score: analysis.score, verdict: analysis.verdict },
        requestId: options.requestId
      },
      tx
    )
  })
  if (flags.queue) {
    try {
      await enqueueAnalysis(analysis, { requestId: options.requestId, rerun: true })
    } catch (error) {
      const failure = error.code === "QUEUE_UNAVAILABLE" ? error : queueUnavailable()
      await markFailed(id, failure)
      throw failure
    }
    return { id, status: "QUEUED" }
  }
  await runAnalysisPipeline(id, { client: options.client, requestId: options.requestId })
  return buildReport(id)
}

export async function history(user, id) {
  const analysis = await assertAnalysisAccess(user, id)
  return prisma.analysis.findMany({
    where: { AND: [{ prKey: analysis.prKey }, analysisScopeWhere(user)] },
    select: {
      id: true,
      headSha: true,
      score: true,
      verdict: true,
      categoryPoints: true,
      status: true,
      createdAt: true
    },
    orderBy: { createdAt: "asc" }
  })
}

export async function getComment(user, id, tone) {
  const report = await getReport(user, id)
  if (report.status !== "DONE") {
    throw conflict("ANALYSIS_NOT_READY", "Комментарий доступен после завершения анализа")
  }
  return buildComment(report, tone)
}
