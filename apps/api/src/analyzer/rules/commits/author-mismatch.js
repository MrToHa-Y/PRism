import { z } from "@prism/shared"
import { plural } from "../../format.js"

export default {
  code: "COMMIT_AUTHOR_MISMATCH",
  category: "commits",
  paramsSchema: z.object({ minShare: z.number().gt(0).max(1) }),
  defaultParams: { minShare: 0.5 },
  evaluate(ctx, params) {
    const total = ctx.commits.length
    const author = ctx.author.login.toLowerCase()
    const foreign = ctx.commits.filter((commit) => {
      const login = commit.authorLogin?.toLowerCase()
      return Boolean(login) && !login.endsWith("[bot]") && login !== author
    }).length
    if (foreign === 0 || foreign / total < params.minShare) {
      return { triggered: false }
    }
    const noun = plural(total, ["коммита", "коммитов", "коммитов"])
    return {
      triggered: true,
      strength: foreign / total,
      evidence: `${foreign} из ${total} ${noun} от другого автора`
    }
  }
}
