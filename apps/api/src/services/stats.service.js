import { CATEGORY_KEYS, DECISIONS, VERDICTS, emptyCategoryPoints, roundPoints } from "@prism/shared"
import { Prisma } from "@prisma/client"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { getRedis, isRedisReady } from "../config/redis.js"
import { addDays, startOfDayUtc } from "../utils/time.js"
import { analysisScopeWhere, isAdmin } from "./access.service.js"
import { computePrecision } from "./rule.service.js"

const HISTOGRAM_BINS = 20
const BIN_SIZE = 5
const TOP_SIGNALS = 8
const SHARE_DIGITS = 10000
export const STATS_CACHE_SECONDS = 60
export const STATS_VERSION_KEY = "stats:v"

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

export function statsCacheKey(kind, user, { days, repositoryId }, version) {
  const owner = isAdmin(user) ? "admin" : `user:${user.id}`
  return `stats:${kind}:${owner}:${days}:${repositoryId ?? "all"}:v${version}`
}

export async function bumpStatsVersion() {
  if (!isRedisReady()) {
    return
  }
  try {
    await getRedis().incr(STATS_VERSION_KEY)
  } catch (error) {
    logger.warn({ err: error.message }, "Не удалось сбросить кэш статистики")
  }
}

async function withStatsCache(kind, user, params, compute) {
  if (!isRedisReady()) {
    return compute()
  }
  const redis = getRedis()
  let key
  try {
    const version = (await redis.get(STATS_VERSION_KEY)) ?? "0"
    key = statsCacheKey(kind, user, params, version)
    const hit = await redis.get(key)
    if (hit) {
      return JSON.parse(hit)
    }
  } catch {
    return compute()
  }
  const value = await compute()
  try {
    await redis.set(key, JSON.stringify(value), "EX", STATS_CACHE_SECONDS)
  } catch {
    return value
  }
  return value
}

export function overview(user, params) {
  return withStatsCache("overview", user, params, () => computeOverview(user, params))
}

export function trends(user, params) {
  return withStatsCache("trends", user, params, () => computeTrends(user, params))
}

function scopeSql(user, repositoryId) {
  const owner = isAdmin(user)
    ? Prisma.empty
    : Prisma.sql`AND (a."createdById" = ${user.id} OR r."addedById" = ${user.id})`
  const repository = repositoryId
    ? Prisma.sql`AND a."repositoryId" = ${repositoryId}`
    : Prisma.empty
  return Prisma.sql`AND a."isReference" = false ${owner} ${repository}`
}

export async function computeTrends(user, { days, repositoryId }, now = new Date()) {
  const { from, to } = period(days, now)
  const rows = await prisma.$queryRaw`
    WITH days AS (
      SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
    ),
    scoped AS (
      SELECT date_trunc('day', a."createdAt")::date AS day, a.verdict::text AS verdict
      FROM "Analysis" a
      JOIN "Repository" r ON r.id = a."repositoryId"
      WHERE a.status = 'DONE'
        AND a.verdict IS NOT NULL
        AND a."createdAt" >= ${from}
        AND a."createdAt" <= ${to}
        ${scopeSql(user, repositoryId)}
    )
    SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
      COUNT(s.verdict) FILTER (WHERE s.verdict = 'CLEAN')::int AS "CLEAN",
      COUNT(s.verdict) FILTER (WHERE s.verdict = 'REVIEW')::int AS "REVIEW",
      COUNT(s.verdict) FILTER (WHERE s.verdict = 'SLOP')::int AS "SLOP"
    FROM days d
    LEFT JOIN scoped s ON s.day = d.day
    GROUP BY d.day
    ORDER BY d.day
  `
  return rows
}

export async function computeOverview(user, { days, repositoryId }, now = new Date()) {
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
