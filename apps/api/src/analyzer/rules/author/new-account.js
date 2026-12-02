import { z } from "@prism/shared"

export default {
  code: "AUTHOR_NEW_ACCOUNT",
  category: "author",
  paramsSchema: z.object({ minAccountAgeDays: z.number().int().min(1).max(365) }),
  defaultParams: { minAccountAgeDays: 30 },
  evaluate(ctx, params) {
    const days = ctx.author.accountAgeDays
    const limit = params.minAccountAgeDays
    if (days >= limit) {
      return { triggered: false }
    }
    return {
      triggered: true,
      strength: 1 - days / limit,
      evidence: `Аккаунт создан ${days} дн. назад (порог ${limit})`
    }
  }
}
