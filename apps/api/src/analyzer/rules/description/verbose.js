import { z } from "@prism/shared"
import { countWith } from "../../format.js"

export default {
  code: "DESC_VERBOSE",
  category: "description",
  paramsSchema: z.object({ maxLength: z.number().int().min(100).max(100000) }),
  defaultParams: { maxLength: 2500 },
  evaluate(ctx, params) {
    const length = ctx.pr.body.length
    if (length <= params.maxLength) {
      return { triggered: false }
    }
    const lines = countWith(ctx.metrics.additions + ctx.metrics.deletions, [
      "строки",
      "строк",
      "строк"
    ])
    return {
      triggered: true,
      strength: Math.min(1, length / (2 * params.maxLength)),
      evidence: `${countWith(length, ["символ", "символа", "символов"])} описания на дифф из ${lines}`
    }
  }
}
