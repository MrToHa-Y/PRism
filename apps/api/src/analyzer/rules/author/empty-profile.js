import { z } from "@prism/shared"
import { countWith } from "../../format.js"

export default {
  code: "AUTHOR_EMPTY_PROFILE",
  category: "author",
  paramsSchema: z.object({}),
  defaultParams: {},
  evaluate(ctx) {
    const { name, bio, ownRepos, forkRepos } = ctx.author
    if (name?.trim() || bio?.trim() || ownRepos > 0) {
      return { triggered: false }
    }
    const forks = countWith(forkRepos, ["форк", "форка", "форков"])
    return {
      triggered: true,
      strength: 1,
      evidence: `Нет имени и bio, 0 собственных репозиториев, ${forks}`
    }
  }
}
