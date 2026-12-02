import { z } from "@prism/shared"
import { countWith } from "../../format.js"

const SYMBOLS = ["символ", "символа", "символов"]

export default {
  code: "COMMIT_VERBOSE",
  category: "commits",
  paramsSchema: z.object({ maxMessageLength: z.number().int().min(50).max(20000) }),
  defaultParams: { maxMessageLength: 500 },
  evaluate(ctx, params) {
    let longest = null
    for (const commit of ctx.commits) {
      if (!longest || commit.message.length > longest.message.length) {
        longest = commit
      }
    }
    if (!longest || longest.message.length <= params.maxMessageLength) {
      return { triggered: false }
    }
    const length = longest.message.length
    return {
      triggered: true,
      strength: Math.min(1, length / (2 * params.maxMessageLength)),
      evidence: `Коммит ${longest.sha.slice(0, 7)}: ${countWith(length, SYMBOLS)}`
    }
  }
}
