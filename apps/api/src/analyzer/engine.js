import { RULE_CATEGORY } from "@prism/shared"
import { getRuleModule } from "./registry.js"
import { errorSignal, makeSignal } from "./scoring.js"
import { tracesFromContext } from "./traces.js"

const SKIPPED_CATEGORIES = new Set(["llm"])

function formatIssues(error) {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "params"}: ${issue.message}`)
    .join("; ")
}

export function evaluateRule(ctx, rule) {
  const module = getRuleModule(rule.code)
  if (!module) {
    return errorSignal(
      rule,
      rule.category ?? RULE_CATEGORY[rule.code] ?? "diff",
      "правило не найдено в реестре"
    )
  }
  const parsed = module.paramsSchema.safeParse({ ...module.defaultParams, ...(rule.params ?? {}) })
  if (!parsed.success) {
    return errorSignal(
      rule,
      module.category,
      `некорректные параметры (${formatIssues(parsed.error)})`
    )
  }
  try {
    const result = module.evaluate(ctx, parsed.data)
    return result?.triggered ? makeSignal(rule, module, result) : null
  } catch (error) {
    return errorSignal(rule, module.category, error.message)
  }
}

export function runEngine(ctx, rules, { trust } = {}) {
  const skipAuthor = trust?.status === "VOUCHED"
  const signals = []
  for (const rule of rules) {
    const category = getRuleModule(rule.code)?.category ?? rule.category
    if (rule.enabled === false || SKIPPED_CATEGORIES.has(category)) {
      continue
    }
    if (skipAuthor && category === "author") {
      continue
    }
    const signal = evaluateRule(ctx, rule)
    if (signal) {
      signals.push(signal)
    }
  }
  return { signals, aiTraces: tracesFromContext(ctx) }
}
