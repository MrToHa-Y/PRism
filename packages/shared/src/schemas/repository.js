import { z } from "../zod.js"
import { analysisListItem } from "./analysis.js"
import { isoDate, paginationQuery, repoFullName } from "./common.js"

export const createRepositoryBody = z
  .object({ fullName: repoFullName })
  .strict()
  .openapi("CreateRepositoryBody")

export const updateRepositoryBody = z
  .object({
    reviewThreshold: z.number().int().min(1).max(98).optional(),
    slopThreshold: z.number().int().min(2).max(99).optional(),
    autoAnalyze: z.boolean().optional(),
    checkRunEnabled: z.boolean().optional()
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: "Нет полей для изменения" })
  .refine(
    (body) =>
      body.reviewThreshold == null ||
      body.slopThreshold == null ||
      body.reviewThreshold < body.slopThreshold,
    { message: "Порог REVIEW должен быть меньше порога SLOP", path: ["reviewThreshold"] }
  )
  .openapi("UpdateRepositoryBody")

export const repositoryItem = z
  .object({
    id: z.number().int(),
    fullName: z.string(),
    owner: z.string(),
    name: z.string(),
    githubRepoId: z.number().int().nullable(),
    installationId: z.number().int().nullable(),
    defaultBranch: z.string().nullable(),
    reviewThreshold: z.number().int(),
    slopThreshold: z.number().int(),
    autoAnalyze: z.boolean(),
    checkRunEnabled: z.boolean(),
    isDemo: z.boolean(),
    createdAt: isoDate,
    updatedAt: isoDate,
    analysesCount: z.number().int().optional(),
    stats: z
      .object({
        analyses30d: z.number().int(),
        slopShare: z.number(),
        medianScore: z.number().nullable()
      })
      .optional()
  })
  .openapi("RepositoryItem")

export const repositoriesQuery = paginationQuery.extend({
  q: z.string().trim().min(1).max(100).optional()
})

export const repositoryDetail = repositoryItem
  .extend({ recentAnalyses: z.array(analysisListItem) })
  .openapi("RepositoryDetail")
