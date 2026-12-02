import {
  DEFAULT_THRESHOLDS,
  emptyCategoryPoints,
  roundPoints,
  roundScore,
  verdictFor
} from "@prism/shared"
import { getRuleModule } from "./registry.js"

const MAX_SCORE = 100
const STRENGTH_DIGITS = 10000

export function clampStrength(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) {
    return 0
  }
  return Math.round(Math.min(1, Math.max(0, number)) * STRENGTH_DIGITS) / STRENGTH_DIGITS
}

export function pointsFor(weight, strength) {
  return roundPoints(weight * strength)
}

export function makeSignal(rule, module, result) {
  const strength = clampStrength(result.strength)
  return {
    ruleId: rule.id,
    code: module.code,
    category: module.category,
    status: "TRIGGERED",
    strength,
    points: pointsFor(rule.weight, strength),
    evidence: result.evidence
  }
}

export function errorSignal(rule, category, message) {
  return {
    ruleId: rule.id,
    code: rule.code,
    category,
    status: "ERROR",
    strength: 0,
    points: 0,
    evidence: `Ошибка правила: ${message}`
  }
}

export function applyTrust(signals, trust) {
  if (trust?.status === "VOUCHED") {
    return signals.filter((signal) => signal.category !== "author")
  }
  return signals
}

export function computeScore(signals, { trust } = {}) {
  const counted = applyTrust(signals, trust).filter((signal) => signal.status !== "ERROR")
  const categoryPoints = emptyCategoryPoints()
  let total = 0
  for (const signal of counted) {
    total += signal.points
    categoryPoints[signal.category] = roundPoints(
      (categoryPoints[signal.category] ?? 0) + signal.points
    )
  }
  const rawPoints = roundPoints(total)
  const denounced = trust?.status === "DENOUNCED"
  return {
    score: denounced ? MAX_SCORE : roundScore(Math.min(MAX_SCORE, rawPoints)),
    rawPoints,
    categoryPoints,
    trustReason: denounced ? trust.reason : null
  }
}

export function finalizeVerdict(score, repository = {}) {
  return verdictFor(score, {
    reviewThreshold: repository?.reviewThreshold ?? DEFAULT_THRESHOLDS.reviewThreshold,
    slopThreshold: repository?.slopThreshold ?? DEFAULT_THRESHOLDS.slopThreshold
  })
}

export function buildLlmSignal(rule, opinion) {
  const module = getRuleModule("LLM_DESC_MISMATCH")
  const result = module.evaluate({ llmOpinion: opinion }, module.defaultParams)
  return result.triggered ? makeSignal(rule, module, result) : null
}
