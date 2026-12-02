import { z } from "@prism/shared"
import { quote } from "../../format.js"

const FALLBACK = "Описание не соответствует изменениям"

export default {
  code: "LLM_DESC_MISMATCH",
  category: "llm",
  paramsSchema: z.object({}),
  defaultParams: {},
  evaluate(ctx) {
    const opinion = ctx.llmOpinion
    if (!opinion || opinion.claimsMatchDiff !== false) {
      return { triggered: false }
    }
    return {
      triggered: true,
      strength: opinion.confidence,
      evidence: quote(opinion.reasons?.[0] ?? FALLBACK, 300)
    }
  }
}
