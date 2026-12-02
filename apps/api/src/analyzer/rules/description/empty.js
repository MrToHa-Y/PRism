import { z } from "@prism/shared"

const HTML_COMMENT = /<!--[\s\S]*?(-->|$)/g
const TEMPLATE_HEADING = /^\s{0,3}#{1,6}\s.*$/gm

export function meaningfulText(body) {
  return (body ?? "")
    .replace(HTML_COMMENT, "")
    .replace(TEMPLATE_HEADING, "")
    .replace(/\s+/g, " ")
    .trim()
}

export default {
  code: "DESC_EMPTY",
  category: "description",
  paramsSchema: z.object({ minLength: z.number().int().min(1).max(1000) }),
  defaultParams: { minLength: 20 },
  evaluate(ctx, params) {
    const text = meaningfulText(ctx.pr.body)
    if (text.length >= params.minLength) {
      return { triggered: false }
    }
    const evidence =
      text.length === 0
        ? "Описание пустое"
        : `Описание из ${text.length} символов (порог ${params.minLength})`
    return { triggered: true, strength: 1, evidence }
  }
}
