import { z } from "@prism/shared"

const ISSUE_PATTERNS = [
  /(^|[^\w&/])#\d+\b/,
  /(?<![\w./:-])[\w.-]+\/[\w.-]+#\d+\b/,
  /https?:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(issues|discussions)\/\d+/i,
  /\b(fix(es|ed)?|close[sd]?|resolve[sd]?)\s+#?\d+\b/i
]

export function hasIssueLink(text) {
  return ISSUE_PATTERNS.some((pattern) => pattern.test(text))
}

export default {
  code: "DESC_NO_ISSUE",
  category: "description",
  paramsSchema: z.object({}),
  defaultParams: {},
  evaluate(ctx) {
    if (hasIssueLink(`${ctx.pr.title}\n${ctx.pr.body}`)) {
      return { triggered: false }
    }
    return { triggered: true, strength: 1, evidence: "Связанный issue не указан" }
  }
}
