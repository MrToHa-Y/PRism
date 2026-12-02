import { computeScore, buildLlmSignal, finalizeVerdict } from "../analyzer/scoring.js"
import { env } from "../config/env.js"
import { flags } from "../config/flags.js"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { createCachedProvider } from "../integrations/llm/cached.js"
import { parseLlmResponse } from "../integrations/llm/response-schema.js"

let cachedProvider

export function getLlmProvider() {
  if (env.LLM_PROVIDER !== "cached") {
    return null
  }
  cachedProvider ??= createCachedProvider()
  return cachedProvider
}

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

export async function requestLlmOpinion(
  analysisId,
  { provider = getLlmProvider(), force = false } = {}
) {
  const analysis = await prisma.analysis.findUnique({
    where: { id: analysisId },
    include: { repository: true }
  })
  if (!(force || flags.llm) || !provider) {
    return prisma.analysis.update({ where: { id: analysisId }, data: { llmStatus: "DISABLED" } })
  }
  let opinion
  try {
    const text = await provider.complete([], {
      timeoutMs: env.LLM_TIMEOUT_MS,
      metadata: { headSha: analysis.headSha }
    })
    opinion = parseLlmResponse(text)
  } catch (error) {
    logger.warn({ analysisId, err: error.message }, "Мнение LLM не получено")
    return prisma.analysis.update({ where: { id: analysisId }, data: { llmStatus: "FAILED" } })
  }
  const rule = await prisma.rule.findUnique({ where: { code: "LLM_DESC_MISMATCH" } })
  const signal = rule?.enabled ? buildLlmSignal(rule, opinion) : null
  return prisma.$transaction(async (tx) => {
    await tx.analysisSignal.deleteMany({ where: { analysisId, ruleId: rule?.id ?? -1 } })
    if (signal) {
      await tx.analysisSignal.create({
        data: {
          analysisId,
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
      where: { id: analysisId },
      data: {
        ...totals,
        llmStatus: "DONE",
        llmOpinion: {
          ...opinion,
          model: provider.model,
          provider: provider.name,
          cached: provider.name === "cached"
        }
      }
    })
  })
}
