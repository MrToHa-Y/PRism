import { z } from "@prism/shared"
import { countWith, listFiles } from "../../format.js"

export default {
  code: "DIFF_TRIVIAL_DOCS",
  category: "diff",
  paramsSchema: z.object({ maxLines: z.number().int().min(1).max(10000) }),
  defaultParams: { maxLines: 20 },
  evaluate(ctx, params) {
    const lines = ctx.metrics.additions + ctx.metrics.deletions
    if (!ctx.metrics.onlyDocs || lines > params.maxLines) {
      return { triggered: false }
    }
    const names = listFiles(ctx.files.map((file) => file.filename))
    return {
      triggered: true,
      strength: 1,
      evidence: `Только ${names}, ${countWith(lines, ["строка", "строки", "строк"])}`
    }
  }
}
