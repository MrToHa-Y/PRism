import { z } from "@prism/shared"
import { percent } from "../../format.js"

export default {
  code: "DIFF_COMMENT_RATIO",
  category: "diff",
  paramsSchema: z.object({
    maxRatio: z.number().gt(0).max(1),
    minAddedLines: z.number().int().min(1).max(10000)
  }),
  defaultParams: { maxRatio: 0.35, minAddedLines: 20 },
  evaluate(ctx, params) {
    const { addedCodeLines, commentRatio } = ctx.metrics
    if (addedCodeLines < params.minAddedLines || commentRatio <= params.maxRatio) {
      return { triggered: false }
    }
    return {
      triggered: true,
      strength: Math.min(1, commentRatio / 0.5),
      evidence: `${percent(commentRatio)} добавленных строк кода — комментарии`
    }
  }
}
