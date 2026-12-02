import { z } from "../zod.js"
import { CATEGORY_KEYS } from "../constants/categories.js"
import { DECISIONS, VERDICTS } from "../constants/enums.js"
import { MAX_RULE_WEIGHT, RULE_CODES } from "../constants/rules.js"
import { isoDate } from "./common.js"

const weight = z.number().int().min(0).max(MAX_RULE_WEIGHT)

export const updateRuleBody = z
  .object({
    weight: weight.optional(),
    enabled: z.boolean().optional(),
    params: z.record(z.string(), z.unknown()).optional()
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: "Нет полей для изменения" })
  .openapi("UpdateRuleBody")

export const simulateBody = z
  .object({
    weights: z.partialRecord(z.enum(RULE_CODES), weight).default({}),
    enabled: z.partialRecord(z.enum(RULE_CODES), z.boolean()).optional(),
    days: z.number().int().min(7).max(365).default(30),
    limit: z.number().int().min(50).max(2000).default(500)
  })
  .strict()
  .openapi("SimulateBody")

export const ruleItem = z
  .object({
    id: z.number().int(),
    code: z.enum(RULE_CODES),
    name: z.string(),
    category: z.enum(CATEGORY_KEYS),
    description: z.string(),
    howToAvoid: z.string(),
    exampleEvidence: z.string(),
    weight: z.number().int(),
    enabled: z.boolean(),
    params: z.record(z.string(), z.unknown()),
    updatedAt: isoDate
  })
  .openapi("RuleItem")

const verdictCounts = z.object(
  Object.fromEntries(VERDICTS.map((verdict) => [verdict, z.number().int()]))
)

const scoreVerdict = z.object({ score: z.number().int(), verdict: z.enum(VERDICTS) })

export const simulationResult = z
  .object({
    sampleSize: z.number().int(),
    before: verdictCounts,
    after: verdictCounts,
    changed: z.number().int(),
    falsePositivesResolved: z.number().int(),
    truePositivesLost: z.number().int(),
    changes: z.array(
      z.object({
        id: z.number().int(),
        prKey: z.string(),
        title: z.string(),
        decision: z.enum(DECISIONS).optional(),
        before: scoreVerdict,
        after: scoreVerdict
      })
    )
  })
  .openapi("SimulationResult")
