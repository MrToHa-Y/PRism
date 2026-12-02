import { buildLlmSignal, computeScore, finalizeVerdict } from "../analyzer/scoring.js"
import { env } from "../config/env.js"
import { flags } from "../config/flags.js"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { getGithubClient } from "../integrations/github/client.js"
import { cacheOpinion, getCachedOpinion, tryConsume } from "../integrations/llm/budget.js"
import { buildMessages, JSON_REMINDER } from "../integrations/llm/prompt.js"
import { getLlmProvider } from "../integrations/llm/provider.js"
import { parseLlmResponse } from "../integrations/llm/response-schema.js"
import { bumpStatsVersion } from "./stats.service.js"

export { getLlmProvider }

export function initialLlmStatus(provider = getLlmProvider()) {
  return flags.llm && provider ? "PENDING" : "DISABLED"
}

function toEngineSignal(signal) {
  return {
    ruleId: signal.ruleId,
    code: signal.rule.code,
    category: signal.rule.category,
    status: signal.status,
    strength: signal.strength,
    points: signal.points
  }
}

async function recalculate(tx, analysis) {
  const signals = await tx.analysisSignal.findMany({
    where: { analysisId: analysis.id },
    include: { rule: { select: { code: true, category: true } } }
  })
  const trust = analysis.trustStatus
    ? { status: analysis.trustStatus, reason: analysis.trustReason }
    : null
  const result = computeScore(signals.map(toEngineSignal), { trust })
  const score = Math.max(analysis.score ?? 0, result.score)
  return {
    score,
    verdict: finalizeVerdict(score, analysis.repository),
    categoryPoints: result.categoryPoints
  }
}

function setStatus(analysisId, llmStatus) {
  return prisma.analysis.update({ where: { id: analysisId }, data: { llmStatus } })
}

export async function collectPrData(analysis, client) {
  const github =
    client ?? (await getGithubClient({ installationId: analysis.repository.installationId }))
  const { owner, name } = analysis.repository
  const [pull, files, commits] = await Promise.all([
    github.getPull(owner, name, analysis.prNumber),
    github.listFiles(owner, name, analysis.prNumber),
    github.listCommits(owner, name, analysis.prNumber)
  ])
  return {
    title: pull.title,
    body: pull.body,
    files,
    commits: commits.map((commit) => ({ message: commit.commit?.message ?? "" }))
  }
}

export async function askProvider(provider, messages, { headSha, timeoutMs = env.LLM_TIMEOUT_MS }) {
  const options = { timeoutMs, metadata: { headSha } }
  const text = await provider.complete(messages, options)
  try {
    return parseLlmResponse(text)
  } catch (error) {
    if (!provider.retryInvalid) {
      throw error
    }
    const retry = [
      ...messages,
      { role: "assistant", content: String(text ?? "") },
      { role: "user", content: JSON_REMINDER }
    ]
    return parseLlmResponse(await provider.complete(retry, options))
  }
}

async function saveOpinion(analysis, opinion, provider, { fromCache }) {
  const rule = await prisma.rule.findUnique({ where: { code: "LLM_DESC_MISMATCH" } })
  const signal = rule?.enabled ? buildLlmSignal(rule, opinion) : null
  const saved = await prisma.$transaction(async (tx) => {
    await tx.analysisSignal.deleteMany({
      where: { analysisId: analysis.id, ruleId: rule?.id ?? -1 }
    })
    if (signal) {
      await tx.analysisSignal.create({
        data: {
          analysisId: analysis.id,
          ruleId: signal.ruleId,
          status: signal.status,
          strength: signal.strength,
          points: signal.points,
          evidence: signal.evidence
        }
      })
    }
    const totals = await recalculate(tx, analysis)
    return tx.analysis.update({
      where: { id: analysis.id },
      data: {
        ...totals,
        llmStatus: "DONE",
        llmOpinion: {
          claimsMatchDiff: opinion.claimsMatchDiff,
          confidence: opinion.confidence,
          reasons: opinion.reasons,
          model: provider.model,
          provider: provider.name,
          cached: fromCache || provider.name === "cached"
        }
      }
    })
  })
  await bumpStatsVersion()
  return saved
}

export async function requestLlmOpinion(
  analysisId,
  { provider = getLlmProvider(), force = false, client, useBudget = true, requestId } = {}
) {
  const analysis = await prisma.analysis.findUnique({
    where: { id: analysisId },
    include: { repository: true }
  })
  if (!analysis) {
    return null
  }
  if (!(force || flags.llm) || !provider) {
    return setStatus(analysisId, "DISABLED")
  }
  const log = logger.child({
    analysisId,
    requestId,
    provider: provider.name,
    model: provider.model
  })
  const cached = await getCachedOpinion(analysis.headSha, provider.model)
  if (cached) {
    return saveOpinion(analysis, cached, provider, { fromCache: true })
  }
  let opinion
  try {
    const messages = buildMessages(await collectPrData(analysis, client))
    if (useBudget && !(await tryConsume())) {
      log.warn("Дневной лимит LLM исчерпан, второе мнение пропущено")
      return setStatus(analysisId, "LIMITED")
    }
    opinion = await askProvider(provider, messages, { headSha: analysis.headSha })
  } catch (error) {
    if (error.code === "LLM_RATE_LIMITED") {
      log.warn("Провайдер LLM ответил 429, второе мнение пропущено без повтора")
      return setStatus(analysisId, "LIMITED")
    }
    log.warn(
      { code: error.code, status: error.status, err: error.message },
      "Мнение LLM не получено"
    )
    return setStatus(analysisId, "FAILED")
  }
  await cacheOpinion(analysis.headSha, provider.model, opinion)
  return saveOpinion(analysis, opinion, provider, { fromCache: false })
}
