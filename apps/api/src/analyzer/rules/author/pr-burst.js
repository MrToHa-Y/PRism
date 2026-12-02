import { z } from "@prism/shared"
import { countWith } from "../../format.js"

export default {
  code: "AUTHOR_PR_BURST",
  category: "author",
  paramsSchema: z.object({ maxPrsPerDay: z.number().int().min(1).max(1000) }),
  defaultParams: { maxPrsPerDay: 10 },
  evaluate(ctx, params) {
    const count = ctx.authorActivity.prsLast24h
    const limit = params.maxPrsPerDay
    if (count <= limit) {
      return { triggered: false }
    }
    const repos = countWith(ctx.authorActivity.reposLast24h, [
      "репозиторий",
      "репозитория",
      "репозиториев"
    ])
    return {
      triggered: true,
      strength: Math.min(1, count / (2 * limit)),
      evidence: `${count} PR в ${repos} за сутки (порог ${limit})`
    }
  }
}
