import { z } from "../zod.js"
import { CATEGORY_KEYS } from "../constants/categories.js"
import { DECISIONS, TRUST_STATUSES, VERDICTS } from "../constants/enums.js"
import { analysisListItem, categoryPoints } from "./analysis.js"
import { isoDate } from "./common.js"
import { publicUser } from "./user.js"

const counts = (values) =>
  z.object(Object.fromEntries(values.map((value) => [value, z.number().int()])))

export const statsQuery = z.object({
  days: z.coerce.number().int().min(7).max(365).default(30),
  repositoryId: z.coerce.number().int().positive().optional()
})

export const overviewResponse = z
  .object({
    period: z.object({ days: z.number().int(), from: isoDate, to: isoDate }),
    total: z.number().int(),
    verdicts: counts(VERDICTS),
    slopShare: z.number(),
    decisions: counts(DECISIONS),
    pendingReview: z.number().int(),
    falsePositiveRate: z.number().nullable(),
    medianDurationMs: z.number().nullable(),
    inProgress: z.number().int(),
    avgCategoryPoints: categoryPoints,
    topSignals: z.array(
      z.object({
        ruleId: z.number().int(),
        code: z.string(),
        category: z.enum(CATEGORY_KEYS),
        count: z.number().int()
      })
    ),
    scoreHistogram: z.array(
      z.object({ from: z.number().int(), to: z.number().int(), count: z.number().int() })
    ),
    previous: z.object({
      total: z.number().int(),
      slopShare: z.number(),
      falsePositiveRate: z.number().nullable()
    })
  })
  .openapi("OverviewResponse")

export const trendsResponse = z
  .array(
    z.object({
      date: z.string().openapi({ example: "2026-11-02" }),
      CLEAN: z.number().int(),
      REVIEW: z.number().int(),
      SLOP: z.number().int()
    })
  )
  .openapi("TrendsResponse")

export const precisionResponse = z
  .array(
    z.object({
      ruleId: z.number().int(),
      code: z.string(),
      name: z.string(),
      category: z.enum(CATEGORY_KEYS),
      weight: z.number().int(),
      tp: z.number().int(),
      fp: z.number().int(),
      n: z.number().int(),
      precision: z.number().nullable(),
      lowPrecision: z.boolean(),
      enoughData: z.boolean()
    })
  )
  .openapi("PrecisionResponse")

export const contributorResponse = z
  .object({
    login: z.string(),
    avatarUrl: z.string().nullable(),
    accountAgeDays: z.number().int().nullable(),
    totals: z.object({ analyses: z.number().int(), avgScore: z.number().nullable() }),
    verdicts: counts(VERDICTS),
    decisions: counts(DECISIONS),
    trust: z
      .object({
        status: z.enum(TRUST_STATUSES),
        reason: z.string(),
        createdBy: publicUser.nullable(),
        createdAt: isoDate
      })
      .nullable(),
    analyses: z.array(analysisListItem)
  })
  .openapi("ContributorResponse")

export const loginParam = z.object({
  login: z.string().trim().min(1).max(100).openapi({ example: "code-helper-2026" })
})

export const searchQuery = z.object({ q: z.string().trim().min(2).max(100) })

export const searchResponse = z
  .object({
    analyses: z.array(
      z.object({
        id: z.number().int(),
        prKey: z.string(),
        title: z.string(),
        verdict: z.enum(VERDICTS).nullable()
      })
    ),
    authors: z.array(z.object({ login: z.string(), analyses: z.number().int() })),
    rules: z.array(
      z.object({
        id: z.number().int(),
        code: z.string(),
        name: z.string(),
        category: z.enum(CATEGORY_KEYS)
      })
    )
  })
  .openapi("SearchResponse")
