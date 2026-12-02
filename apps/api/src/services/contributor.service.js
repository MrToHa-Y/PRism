import { DECISIONS, VERDICTS, roundPoints } from "@prism/shared"
import { prisma } from "../config/prisma.js"
import { notFound } from "../utils/HttpError.js"
import { publicUserSelect } from "../utils/publicUser.js"
import { analysisScopeWhere } from "./access.service.js"
import { ANALYSIS_LIST_SELECT } from "./analysis.service.js"

const RECENT_ANALYSES = 50

function counts(keys, values) {
  const result = Object.fromEntries(keys.map((key) => [key, 0]))
  for (const value of values) {
    if (value in result) {
      result[value] += 1
    }
  }
  return result
}

function average(values) {
  return values.length > 0
    ? roundPoints(values.reduce((sum, value) => sum + value, 0) / values.length)
    : null
}

async function trustFor(login) {
  const entry = await prisma.trustEntry.findUnique({
    where: { login: login.toLowerCase() },
    include: { createdBy: { select: publicUserSelect } }
  })
  return entry
    ? {
        status: entry.status,
        reason: entry.reason,
        createdBy: entry.createdBy,
        createdAt: entry.createdAt
      }
    : null
}

export async function getContributor(user, login) {
  const rows = await prisma.analysis.findMany({
    where: {
      AND: [analysisScopeWhere(user), { authorLogin: { equals: login, mode: "insensitive" } }]
    },
    select: { ...ANALYSIS_LIST_SELECT, metrics: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }]
  })
  if (rows.length === 0) {
    throw notFound("NOT_FOUND", `Анализов PR автора ${login} нет`)
  }
  const withAge = rows.find((row) => Number.isInteger(row.metrics?.accountAgeDays))
  const scores = rows.map((row) => row.score).filter((score) => score != null)
  return {
    login: rows[0].authorLogin,
    avatarUrl: rows.find((row) => row.authorAvatar)?.authorAvatar ?? null,
    accountAgeDays: withAge?.metrics.accountAgeDays ?? null,
    totals: { analyses: rows.length, avgScore: average(scores) },
    verdicts: counts(
      VERDICTS,
      rows.map((row) => row.verdict)
    ),
    decisions: counts(
      DECISIONS,
      rows.map((row) => row.decision)
    ),
    trust: await trustFor(rows[0].authorLogin),
    analyses: rows.slice(0, RECENT_ANALYSES).map(({ metrics: _metrics, ...row }) => row)
  }
}
