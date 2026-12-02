import { z } from "@prism/shared"

const EMOJI = /\p{Extended_Pictographic}/gu

export function countEmoji(text) {
  return (text.match(EMOJI) ?? []).length
}

export default {
  code: "DESC_EMOJI",
  category: "description",
  paramsSchema: z.object({ maxEmoji: z.number().int().min(0).max(100) }),
  defaultParams: { maxEmoji: 2 },
  evaluate(ctx, params) {
    const count = countEmoji(`${ctx.pr.title}\n${ctx.pr.body}`)
    if (count <= params.maxEmoji) {
      return { triggered: false }
    }
    return {
      triggered: true,
      strength: Math.min(1, count / 8),
      evidence: `${count} эмодзи в описании`
    }
  }
}
