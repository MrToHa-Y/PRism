import { z } from "@prism/shared"
import { countWith } from "../../format.js"

export default {
  code: "DIFF_NO_TESTS",
  category: "diff",
  paramsSchema: z.object({ minCodeFiles: z.number().int().min(1).max(1000) }),
  defaultParams: { minCodeFiles: 1 },
  evaluate(ctx, params) {
    const { codeFiles, testFiles } = ctx.metrics
    if (codeFiles < params.minCodeFiles || testFiles > 0) {
      return { triggered: false }
    }
    return {
      triggered: true,
      strength: Math.min(1, codeFiles / 5),
      evidence: `${countWith(codeFiles, ["файл", "файла", "файлов"])} кода, 0 тестовых`
    }
  }
}
