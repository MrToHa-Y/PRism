import { Prisma } from "@prisma/client"
import { buildContext } from "../analyzer/context.js"
import { runEngine } from "../analyzer/engine.js"
import { computeScore, finalizeVerdict } from "../analyzer/scoring.js"
import { flags } from "../config/flags.js"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { ENGINE_VERSION } from "../config/version.js"
import { getGithubClient } from "../integrations/github/client.js"
import { enqueueLlm } from "../queue/queues.js"
import { HttpError } from "../utils/HttpError.js"
import { publishCheckRun } from "./checkrun.service.js"
import { getLlmProvider, requestLlmOpinion } from "./llm.service.js"
import { getEnabledRules, rulesHash } from "./rule.service.js"
import { getTrustStatus } from "./trust.service.js"
import { bumpStatsVersion } from "./stats.service.js"
import { recordAnalysisFinished, recordLlmFinished } from "../metrics/prometheus.js"

const GENERIC_ERROR = "Не удалось выполнить анализ, попробуйте перезапустить"

async function setStage(analysisId, stage, onStage, data = {}) {
  await prisma.analysis.update({ where: { id: analysisId }, data: { stage, ...data } })
  await onStage?.(stage)
}

export async function markFailed(analysisId, error) {
  const known = error instanceof HttpError
  if (!known) {
    logger.error({ analysisId, err: error }, "Анализ завершился ошибкой")
  }
  return prisma.analysis.update({
    where: { id: analysisId },
    data: {
      status: "FAILED",
      stage: "FAILED",
      errorCode: known ? error.code : "INTERNAL_ERROR",
      errorMessage: known ? error.message : GENERIC_ERROR,
      finishedAt: new Date()
    }
  })
}

function signalRows(analysisId, signals) {
  return signals.map((signal) => ({
    analysisId,
    ruleId: signal.ruleId,
    status: signal.status,
    strength: signal.strength,
    points: signal.points,
    evidence: signal.evidence
  }))
}

async function analyze(analysis, options) {
  const { onStage } = options
  const startedAt = new Date()
  await setStage(analysis.id, "FETCHING", onStage, {
    status: "RUNNING",
    startedAt,
    finishedAt: null,
    errorCode: null,
    errorMessage: null
  })
  const client =
    options.client ??
    (await getGithubClient({ installationId: analysis.repository.installationId }))
  const ctx = await buildContext(client, {
    owner: analysis.repository.owner,
    repo: analysis.repository.name,
    number: analysis.prNumber
  })

  await setStage(analysis.id, "ANALYZING", onStage)
  const trust = await getTrustStatus(analysis.authorLogin)
  const rules = await getEnabledRules()
  const { signals, aiTraces } = runEngine(ctx, rules, { trust })
  const { score, categoryPoints, trustReason } = computeScore(signals, { trust })
  const verdict = finalizeVerdict(score, analysis.repository)

  await setStage(analysis.id, "SAVING", onStage)
  const provider = options.llmProvider ?? getLlmProvider()
  const llmEnabled = (options.forceLlm || flags.llm) && Boolean(provider)
  await prisma.$transaction([
    prisma.analysisSignal.deleteMany({ where: { analysisId: analysis.id } }),
    prisma.analysisSignal.createMany({ data: signalRows(analysis.id, signals) }),
    prisma.analysis.update({
      where: { id: analysis.id },
      data: {
        score,
        verdict,
        categoryPoints,
        aiTraces,
        metrics: { ...ctx.metrics, accountAgeDays: ctx.author.accountAgeDays },
        trustStatus: trust?.status ?? null,
        trustReason: trust?.status === "DENOUNCED" ? trustReason : null,
        additions: ctx.pr.additions,
        deletions: ctx.pr.deletions,
        changedFiles: ctx.pr.changedFiles,
        title: ctx.pr.title,
        authorAvatar: ctx.author.avatarUrl,
        headRef: ctx.pr.headRef,
        baseRef: ctx.pr.baseRef,
        engineVersion: ENGINE_VERSION,
        rulesHash: rulesHash(rules),
        llmStatus: llmEnabled ? "PENDING" : "DISABLED",
        llmOpinion: Prisma.DbNull
      }
    })
  ])

  const deferLlm = llmEnabled && options.deferLlm
  if (llmEnabled && !deferLlm) {
    await setStage(analysis.id, "LLM", onStage)
    await requestLlmOpinion(analysis.id, {
      provider,
      force: options.forceLlm,
      client,
      useBudget: options.llmBudget ?? true,
      requestId: options.requestId
    })
  }

  const finishedAt = new Date()
  await setStage(analysis.id, "DONE", onStage, {
    status: "DONE",
    finishedAt,
    durationMs: finishedAt.getTime() - startedAt.getTime()
  })
  await bumpStatsVersion()
  await publishCheckRun(analysis.id)
  if (deferLlm) {
    await deferOpinion(analysis, options.requestId)
  }
}

async function deferOpinion(analysis, requestId) {
  try {
    await enqueueLlm(analysis, { requestId })
  } catch (error) {
    logger.warn(
      { analysisId: analysis.id, requestId, err: error.message },
      "Не удалось поставить задачу второго мнения LLM"
    )
    await prisma.analysis.update({ where: { id: analysis.id }, data: { llmStatus: "FAILED" } })
  }
}

export async function runAnalysisPipeline(analysisId, options = {}) {
  const analysis = await prisma.analysis.findUnique({
    where: { id: analysisId },
    include: { repository: true }
  })
  try {
    await analyze(analysis, options)
  } catch (error) {
    if (options.markOnError === false) {
      throw error
    }
    await markFailed(analysisId, error)
    if (options.throwOnError) {
      throw error
    }
  }
  const finished = await prisma.analysis.findUnique({ where: { id: analysisId } })
  if (options.recordMetrics !== false) {
    recordAnalysisFinished(finished)
    recordLlmFinished(finished)
  }
  return finished
}
