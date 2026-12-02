import { z } from "../zod.js"
import { CATEGORY_KEYS } from "../constants/categories.js"
import {
  ANALYSIS_STAGES,
  ANALYSIS_STATUSES,
  COMMENT_TONES,
  DECISIONS,
  LLM_STATUSES,
  SIGNAL_STATUSES,
  TRIGGERS,
  TRUST_STATUSES,
  VERDICTS
} from "../constants/enums.js"
import { csvEnum, isoDate, paginationQuery, prUrl } from "./common.js"
import { publicUser } from "./user.js"

export const categoryPoints = z
  .object(Object.fromEntries(CATEGORY_KEYS.map((key) => [key, z.number()])))
  .partial()
  .openapi("CategoryPoints")

export const createAnalysisBody = z.object({ prUrl }).strict().openapi("CreateAnalysisBody")

export const listAnalysesQuery = paginationQuery
  .extend({
    verdict: csvEnum(VERDICTS).optional(),
    repositoryId: z.coerce.number().int().positive().optional(),
    author: z.string().trim().min(1).max(60).optional(),
    minScore: z.coerce.number().int().min(0).max(100).optional(),
    maxScore: z.coerce.number().int().min(0).max(100).optional(),
    decision: z.enum(DECISIONS).optional(),
    status: z.enum(ANALYSIS_STATUSES).optional(),
    trigger: z.enum(TRIGGERS).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    sort: z.enum(["createdAt", "score"]).default("createdAt"),
    order: z.enum(["asc", "desc"]).default("desc")
  })
  .refine(
    (query) => query.minScore == null || query.maxScore == null || query.minScore <= query.maxScore,
    {
      message: "minScore не может быть больше maxScore",
      path: ["minScore"]
    }
  )

export const decisionBody = z
  .object({
    decision: z.enum(DECISIONS),
    notes: z.string().trim().max(2000).nullable().optional()
  })
  .strict()
  .openapi("DecisionBody")

export const commentQuery = z.object({ tone: z.enum(COMMENT_TONES).default("neutral") })

export const commentResponse = z
  .object({ tone: z.enum(COMMENT_TONES), markdown: z.string() })
  .openapi("CommentResponse")

export const ruleRef = z
  .object({
    id: z.number().int(),
    code: z.string(),
    name: z.string(),
    category: z.enum(CATEGORY_KEYS),
    weight: z.number().int(),
    description: z.string(),
    howToAvoid: z.string()
  })
  .openapi("RuleRef")

export const signalItem = z
  .object({
    id: z.number().int(),
    ruleId: z.number().int(),
    status: z.enum(SIGNAL_STATUSES),
    strength: z.number(),
    points: z.number(),
    evidence: z.string(),
    rule: ruleRef
  })
  .openapi("SignalItem")

const repositoryRef = z.object({ id: z.number().int(), fullName: z.string() })

export const analysisListItem = z
  .object({
    id: z.number().int(),
    prKey: z.string().openapi({ example: "openfield/tinyparse#427" }),
    prUrl: z.string(),
    title: z.string(),
    authorLogin: z.string(),
    authorAvatar: z.string().nullable(),
    headSha: z.string(),
    status: z.enum(ANALYSIS_STATUSES),
    stage: z.enum(ANALYSIS_STAGES),
    trigger: z.enum(TRIGGERS),
    score: z.number().int().nullable(),
    verdict: z.enum(VERDICTS).nullable(),
    categoryPoints,
    aiTraces: z.array(z.string()),
    decision: z.enum(DECISIONS),
    llmStatus: z.enum(LLM_STATUSES),
    createdAt: isoDate,
    repository: repositoryRef
  })
  .openapi("AnalysisListItem")

export const llmOpinion = z
  .object({
    claimsMatchDiff: z.boolean(),
    confidence: z.number().min(0).max(1),
    reasons: z.array(z.string()),
    model: z.string().optional(),
    provider: z.string().optional(),
    cached: z.boolean().optional()
  })
  .openapi("LlmOpinion")

export const analysisReport = analysisListItem
  .extend({
    prNumber: z.number().int(),
    headRef: z.string().nullable(),
    baseRef: z.string().nullable(),
    additions: z.number().int(),
    deletions: z.number().int(),
    changedFiles: z.number().int(),
    metrics: z.record(z.string(), z.unknown()),
    trustStatus: z.enum(TRUST_STATUSES).nullable(),
    trustReason: z.string().nullable(),
    llmOpinion: llmOpinion.nullable(),
    notes: z.string().nullable(),
    decidedAt: isoDate.nullable(),
    errorCode: z.string().nullable(),
    errorMessage: z.string().nullable(),
    engineVersion: z.string().nullable(),
    rulesHash: z.string().nullable(),
    durationMs: z.number().int().nullable(),
    isReference: z.boolean(),
    startedAt: isoDate.nullable(),
    finishedAt: isoDate.nullable(),
    updatedAt: isoDate,
    repository: repositoryRef.extend({
      reviewThreshold: z.number().int(),
      slopThreshold: z.number().int(),
      installationId: z.number().int().nullable(),
      checkRunEnabled: z.boolean()
    }),
    createdBy: publicUser.nullable(),
    decidedBy: publicUser.nullable(),
    signals: z.array(signalItem),
    notTriggered: z.array(ruleRef)
  })
  .openapi("AnalysisReport")

export const analysisHistoryItem = z
  .object({
    id: z.number().int(),
    headSha: z.string(),
    score: z.number().int().nullable(),
    verdict: z.enum(VERDICTS).nullable(),
    status: z.enum(ANALYSIS_STATUSES),
    categoryPoints,
    createdAt: isoDate
  })
  .openapi("AnalysisHistoryItem")

export const asyncAccepted = z
  .object({ id: z.number().int(), status: z.enum(ANALYSIS_STATUSES) })
  .openapi("AsyncAccepted")

export const streamTicketResponse = z
  .object({
    ticket: z.string().openapi({ example: "bJ3x0Gm2c1y7Qe5uWn8sVq4kRt6pLh9a" }),
    expiresIn: z.number().int().openapi({ example: 30 })
  })
  .openapi("StreamTicketResponse")

export const streamQuery = z.object({ ticket: z.string().trim().max(128).optional() })
