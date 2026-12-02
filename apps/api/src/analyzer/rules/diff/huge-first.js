import { z } from "@prism/shared"
import { countWith } from "../../format.js"

export default {
  code: "DIFF_HUGE_FIRST",
  category: "diff",
  paramsSchema: z.object({
    maxFiles: z.number().int().min(1).max(3000),
    maxLines: z.number().int().min(1).max(1000000)
  }),
  defaultParams: { maxFiles: 50, maxLines: 1000 },
  evaluate(ctx, params) {
    const files = ctx.metrics.filesChanged
    const lines = ctx.metrics.additions + ctx.metrics.deletions
    const huge = files > params.maxFiles || lines > params.maxLines
    if (!ctx.authorActivity.isFirstContribution || !huge) {
      return { triggered: false }
    }
    const filesText = countWith(files, ["файл", "файла", "файлов"])
    const linesText = countWith(lines, ["строка", "строки", "строк"])
    return {
      triggered: true,
      strength: Math.min(1, Math.max(files / (2 * params.maxFiles), lines / (2 * params.maxLines))),
      evidence: `Первый PR: ${filesText}, ${linesText}`
    }
  }
}
