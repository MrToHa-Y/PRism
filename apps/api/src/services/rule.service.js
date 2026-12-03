import { createHash } from "node:crypto"
import { CATEGORY_KEYS } from "@prism/shared"
import { getRuleModule } from "../analyzer/registry.js"
import { prisma } from "../config/prisma.js"
import { badRequest, notFound } from "../utils/HttpError.js"
import * as audit from "./audit.service.js"

const ENABLED_CACHE_MS = 30 * 1000
const MIN_PRECISION_SAMPLE = 10
const LOW_PRECISION = 0.5

let enabledCache = null

const categoryOrder = (category) => CATEGORY_KEYS.indexOf(category)

function sortRules(rules) {
  return [...rules].sort(
    (a, b) => categoryOrder(a.category) - categoryOrder(b.category) || a.id - b.id
  )
}

export function clearRulesCache() {
  enabledCache = null
}

export async function listRules({ includeDisabled = true } = {}) {
  const rules = await prisma.rule.findMany({
    where: includeDisabled ? {} : { enabled: true }
  })
  return sortRules(rules)
}

export async function getRule(id) {
  const rule = await prisma.rule.findUnique({ where: { id } })
  if (!rule) {
    throw notFound("NOT_FOUND", "Правило не найдено")
  }
  return rule
}

function validateParams(rule, params) {
  const module = getRuleModule(rule.code)
  const parsed = module.paramsSchema.strict().safeParse({ ...module.defaultParams, ...params })
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      path: ["params", ...issue.path].join("."),
      message: issue.message
    }))
    throw badRequest("VALIDATION_ERROR", "Некорректные параметры правила", details)
  }
  return parsed.data
}

export async function updateRule(user, id, body, { requestId } = {}) {
  const rule = await getRule(id)
  const data = { ...body }
  if (body.params !== undefined) {
    data.params = validateParams(rule, body.params)
  }
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.rule.update({ where: { id }, data })
    const diff = audit.changedFields(rule, result, Object.keys(data))
    if (diff.changed) {
      await audit.record(
        {
          actorId: user.id,
          action: "rule.update",
          entity: "Rule",
          entityId: id,
          before: diff.before,
          after: diff.after,
          requestId
        },
        tx
      )
    }
    return result
  })
  clearRulesCache()
  return updated
}

export async function getEnabledRules() {
  if (enabledCache && enabledCache.expiresAt > Date.now()) {
    return enabledCache.rules
  }
  const rules = await listRules({ includeDisabled: false })
  enabledCache = { rules, expiresAt: Date.now() + ENABLED_CACHE_MS }
  return rules
}

export function rulesHash(rules) {
  const payload = [...rules]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((rule) => [rule.code, rule.weight, rule.enabled, rule.params ?? {}])
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex")
}

export async function computePrecision() {
  const [rules, rows] = await Promise.all([
    listRules(),
    prisma.$queryRaw`
      SELECT s."ruleId" AS "ruleId",
             COUNT(*) FILTER (WHERE a.decision = 'CONFIRMED_SLOP')::int AS tp,
             COUNT(*) FILTER (WHERE a.decision = 'FALSE_POSITIVE')::int AS fp
      FROM "AnalysisSignal" s
      JOIN "Analysis" a ON a.id = s."analysisId"
      WHERE s.status = 'TRIGGERED' AND a."isReference" = false
      GROUP BY s."ruleId"
    `
  ])
  const byRule = new Map(rows.map((row) => [row.ruleId, row]))
  return rules.map((rule) => {
    const tp = byRule.get(rule.id)?.tp ?? 0
    const fp = byRule.get(rule.id)?.fp ?? 0
    const n = tp + fp
    const precision = n > 0 ? Math.round((tp / n) * 1000) / 1000 : null
    const enoughData = n >= MIN_PRECISION_SAMPLE
    return {
      ruleId: rule.id,
      code: rule.code,
      name: rule.name,
      category: rule.category,
      weight: rule.weight,
      tp,
      fp,
      n,
      precision,
      lowPrecision: enoughData && precision < LOW_PRECISION,
      enoughData
    }
  })
}
