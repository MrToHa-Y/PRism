import { z } from "@prism/shared"
import { listFiles } from "../../format.js"

export default {
  code: "DIFF_SENSITIVE_PATHS",
  category: "diff",
  paramsSchema: z.object({}),
  defaultParams: {},
  evaluate(ctx) {
    const files = ctx.metrics.sensitiveFiles
    if (!ctx.authorActivity.isFirstContribution || files.length === 0) {
      return { triggered: false }
    }
    return { triggered: true, strength: 1, evidence: `Изменены: ${listFiles(files, 5)}` }
  }
}
