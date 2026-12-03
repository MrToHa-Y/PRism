import { VERDICTS } from "@prism/shared"
import { computeScore, finalizeVerdict, pointsFor } from "../analyzer/scoring.js"
import { prisma } from "../config/prisma.js"
import { addDays } from "../utils/time.js"

const MAX_CHANGES = 50
const VERDICT_RANK = { CLEAN: 0, REVIEW: 1, SLOP: 2 }

function zeros() {
  return Object.fromEntries(VERDICTS.map((verdict) => [verdict, 0]))
}

export function recalculate(analysis, weights, enabled) {
  const signals = analysis.signals
    .filter((signal) => signal.status === "TRIGGERED" && enabled[signal.code] !== false)
    .map((signal) => ({
      category: signal.category,
      status: signal.status,
      points: pointsFor(weights[signal.code] ?? 0, signal.strength)
    }))
  const trust = analysis.trustStatus ? { status: analysis.trustStatus } : null
  const { score } = computeScore(signals, { trust })
  return { score, verdict: finalizeVerdict(score, analysis.repository) }
}

export function compareOutcomes(rows) {
  const before = zeros()
  const after = zeros()
  const changes = []
  let falsePositivesResolved = 0
  let truePositivesLost = 0
  for (const row of rows) {
    before[row.before.verdict] += 1
    after[row.after.verdict] += 1
    const verdictChanged = row.before.verdict !== row.after.verdict
    if (verdictChanged || row.before.score !== row.after.score) {
      changes.push({ ...row, verdictChanged })
    }
    const rankBefore = VERDICT_RANK[row.before.verdict]
    const rankAfter = VERDICT_RANK[row.after.verdict]
    if (row.decision === "FALSE_POSITIVE" && rankBefore > 0 && rankAfter < rankBefore) {
      falsePositivesResolved += 1
    }
    if (
      row.decision === "CONFIRMED_SLOP" &&
      row.before.verdict === "SLOP" &&
      row.after.verdict !== "SLOP"
    ) {
      truePositivesLost += 1
    }
  }
  changes.sort(
    (a, b) =>
      Number(b.verdictChanged) - Number(a.verdictChanged) ||
      Math.abs(b.after.score - b.before.score) - Math.abs(a.after.score - a.before.score) ||
      b.id - a.id
  )
  return {
    sampleSize: rows.length,
    before,
    after,
    changed: changes.length,
    falsePositivesResolved,
    truePositivesLost,
    changes: changes
      .slice(0, MAX_CHANGES)
      .map(({ verdictChanged: _verdictChanged, ...change }) => change)
  }
}

function loadSample({ days, limit }, now) {
  return prisma.analysis.findMany({
    where: {
      status: "DONE",
      isReference: false,
      score: { not: null },
      createdAt: { gte: addDays(now, -days) }
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    select: {
      id: true,
      prKey: true,
      title: true,
      decision: true,
      trustStatus: true,
      repository: { select: { reviewThreshold: true, slopThreshold: true } },
      signals: {
        select: { strength: true, status: true, rule: { select: { code: true, category: true } } }
      }
    }
  })
}

export async function simulate(body, now = new Date()) {
  const rules = await prisma.rule.findMany({ select: { code: true, weight: true, enabled: true } })
  const currentWeights = Object.fromEntries(rules.map((rule) => [rule.code, rule.weight]))
  const currentEnabled = Object.fromEntries(rules.map((rule) => [rule.code, rule.enabled]))
  const weights = { ...currentWeights, ...body.weights }
  const enabled = { ...currentEnabled, ...body.enabled }
  const sample = await loadSample(body, now)
  const rows = sample.map((analysis) => {
    const prepared = {
      ...analysis,
      signals: analysis.signals.map(({ rule, ...signal }) => ({ ...signal, ...rule }))
    }
    return {
      id: analysis.id,
      prKey: analysis.prKey,
      title: analysis.title,
      decision: analysis.decision,
      before: recalculate(prepared, currentWeights, currentEnabled),
      after: recalculate(prepared, weights, enabled)
    }
  })
  return compareOutcomes(rows)
}
