import { CATEGORY_KEYS, DECISIONS, VERDICTS, emptyCategoryPoints, roundPoints } from "@prism/shared"
import { prisma } from "../config/prisma.js"
import { addDays, startOfDayUtc } from "../utils/time.js"
import { analysisScopeWhere } from "./access.service.js"
import { computePrecision } from "./rule.service.js"

const HISTOGRAM_BINS = 20
const BIN_SIZE = 5
const TOP_SIGNALS = 8
const SHARE_DIGITS = 10000

const share = (part, whole) =>
  whole > 0 ? Math.round((part / whole) * SHARE_DIGITS) / SHARE_DIGITS : 0

function zeros(keys) {
  return Object.fromEntries(keys.map((key) => [key, 0]))
}

export function median(values) {
  if (values.length === 0) {
    return null
  }
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export function histogram(scores) {
  const bins = Array.from({ length: HISTOGRAM_BINS }, (_, index) => ({
    from: index * BIN_SIZE,
    to: index === HISTOGRAM_BINS - 1 ? 100 : index * BIN_SIZE + BIN_SIZE - 1,
    count: 0
  }))
  for (const score of scores) {
    bins[Math.min(HISTOGRAM_BINS - 1, Math.floor(score / BIN_SIZE))].count += 1
  }
  return bins
}

export function period(days, now = new Date()) {
  const today = startOfDayUtc(now)
  const to = new Date(addDays(today, 1).getTime() - 1)
  const from = addDays(today, -days)
  return { from, to, previousFrom: addDays(from, -days) }
}

function scopeWhere(user, repositoryId) {
  return { AND: [analysisScopeWhere(user), repositoryId ? { repositoryId } : {}] }
}

function summarize(rows) {
  const verdicts = zeros(VERDICTS)
  const decisions = zeros(DECISIONS)
  let pendingReview = 0
  for (const row of rows) {
    verdicts[row.verdict] += 1
    decisions[row.decision] += 1
    if (row.decision === "PENDING" && row.verdict !== "CLEAN") {
      pendingReview += 1
    }
  }
  const decided = decisions.CONFIRMED_SLOP + decisions.FALSE_POSITIVE
  return {
    total: rows.length,
    verdicts,
    decisions,
    pendingReview,
    slopShare: share(verdicts.SLOP, rows.length),
    falsePositiveRate: decided > 0 ? share(decisions.FALSE_POSITIVE, decided) : null
  }
}

function averageCategories(rows) {
  const sums = emptyCategoryPoints()
  for (const row of rows) {
    for (const key of CATEGORY_KEYS) {
      sums[key] += Number(row.categoryPoints?.[key] ?? 0)
    }
  }
  return Object.fromEntries(
    CATEGORY_KEYS.map((key) => [key, rows.length ? roundPoints(sums[key] / rows.length) : 0])
  )
}

async function topSignals(where) {
  const groups = await prisma.analysisSignal.groupBy({
    by: ["ruleId"],
    where: { status: "TRIGGERED", analysis: where },
    _count: { ruleId: true },
    orderBy: [{ _count: { ruleId: "desc" } }, { ruleId: "asc" }],
    take: TOP_SIGNALS
  })
  const rules = await prisma.rule.findMany({
    where: { id: { in: groups.map((group) => group.ruleId) } },
    select: { id: true, code: true, category: true }
  })
  const byId = new Map(rules.map((rule) => [rule.id, rule]))
  return groups.map((group) => ({
    ruleId: group.ruleId,
    code: byId.get(group.ruleId).code,
    category: byId.get(group.ruleId).category,
    count: group._count.ruleId
  }))
}

export async function overview(user, { days, repositoryId }, now = new Date()) {
  const { from, to, previousFrom } = period(days, now)
  const scope = scopeWhere(user, repositoryId)
  const done = (gte, lte) => ({ AND: [scope, { status: "DONE", createdAt: { gte, lte } }] })
  const currentWhere = done(from, to)
  const select = {
    verdict: true,
    decision: true,
    score: true,
    durationMs: true,
    categoryPoints: true
  }
  const [rows, previousRows, inProgress, signals] = await Promise.all([
    prisma.analysis.findMany({ where: currentWhere, select }),
    prisma.analysis.findMany({
      where: { AND: [scope, { status: "DONE", createdAt: { gte: previousFrom, lt: from } }] },
      select: { verdict: true, decision: true }
    }),
    prisma.analysis.count({ where: { AND: [scope, { status: { in: ["QUEUED", "RUNNING"] } }] } }),
    topSignals(currentWhere)
  ])
  const current = summarize(rows)
  const previous = summarize(previousRows)
  return {
    period: { days, from: from.toISOString(), to: to.toISOString() },
    ...current,
    medianDurationMs: median(rows.map((row) => row.durationMs).filter((value) => value != null)),
    inProgress,
    avgCategoryPoints: averageCategories(rows),
    topSignals: signals,
    scoreHistogram: histogram(rows.map((row) => row.score ?? 0)),
    previous: {
      total: previous.total,
      slopShare: previous.slopShare,
      falsePositiveRate: previous.falsePositiveRate
    }
  }
}

export function rulesPrecision() {
  return computePrecision()
}
