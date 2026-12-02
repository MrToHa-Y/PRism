import { z } from "@prism/shared"
import { INJECTION_PATTERNS } from "../../dictionaries/injection-phrases.js"
import { quote } from "../../format.js"
import { addedLines } from "../../metrics.js"

const QUOTE_LENGTH = 44

function sources(ctx) {
  return [
    { where: "в заголовке", text: ctx.pr.title },
    { where: "в описании", text: ctx.pr.body },
    ...ctx.commits.map((commit) => ({
      where: `в коммите ${commit.sha.slice(0, 7)}`,
      text: commit.message
    })),
    ...ctx.files.map((file) => ({
      where: `в диффе ${file.filename}`,
      text: addedLines(file.patch).join("\n")
    }))
  ]
}

export function findInjection(ctx) {
  for (const { where, text } of sources(ctx)) {
    for (const pattern of INJECTION_PATTERNS) {
      const match = pattern.exec(text ?? "")
      if (match) {
        return { where, quote: quote(text.slice(match.index), QUOTE_LENGTH) }
      }
    }
  }
  return null
}

export default {
  code: "PROMPT_INJECTION",
  category: "description",
  paramsSchema: z.object({}),
  defaultParams: {},
  evaluate(ctx) {
    const found = findInjection(ctx)
    if (!found) {
      return { triggered: false }
    }
    return {
      triggered: true,
      strength: 1,
      evidence: `Обращение к ИИ-ревьюеру ${found.where}: “${found.quote}”`
    }
  }
}
