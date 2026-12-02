import { z } from "@prism/shared"
import { percent } from "../../format.js"

export default {
  code: "AUTHOR_LOW_MERGE_RATIO",
  category: "author",
  paramsSchema: z.object({
    minMergeRatio: z.number().gt(0).max(1),
    minSample: z.number().int().min(1).max(100)
  }),
  defaultParams: { minMergeRatio: 0.3, minSample: 10 },
  evaluate(ctx, params) {
    const { recentPrs, mergedRecent } = ctx.authorActivity
    if (recentPrs < params.minSample) {
      return { triggered: false }
    }
    const ratio = mergedRecent / recentPrs
    if (ratio >= params.minMergeRatio) {
      return { triggered: false }
    }
    return {
      triggered: true,
      strength: 1 - ratio / params.minMergeRatio,
      evidence: `Смержено ${mergedRecent} из ${recentPrs} (${percent(ratio)})`
    }
  }
}
