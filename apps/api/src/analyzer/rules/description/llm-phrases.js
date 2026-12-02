import { z } from "@prism/shared"
import { LLM_PHRASES } from "../../dictionaries/llm-phrases.js"
import { escapeRegExp, plural } from "../../format.js"

const SHOWN = 4

const PATTERNS = LLM_PHRASES.map((phrase) => ({
  phrase,
  pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(phrase)}`, "iu")
}))

function isPartOfLonger(item, found) {
  return found.some(
    (other) => other.phrase.length > item.phrase.length && other.phrase.includes(item.phrase)
  )
}

export function findLlmPhrases(text) {
  const found = []
  for (const { phrase, pattern } of PATTERNS) {
    const match = pattern.exec(text)
    if (match) {
      found.push({
        phrase,
        index: match.index,
        text: text.slice(match.index, match.index + phrase.length)
      })
    }
  }
  return found.filter((item) => !isPartOfLonger(item, found)).sort((a, b) => a.index - b.index)
}

export default {
  code: "DESC_LLM_PHRASES",
  category: "description",
  paramsSchema: z.object({ minMatches: z.number().int().min(1).max(20) }),
  defaultParams: { minMatches: 3 },
  evaluate(ctx, params) {
    const found = findLlmPhrases(`${ctx.pr.title}\n${ctx.pr.body}`)
    if (found.length < params.minMatches) {
      return { triggered: false }
    }
    const shown = found
      .slice(0, SHOWN)
      .map((item) => `“${item.text}”`)
      .join(", ")
    const more = found.length > SHOWN ? ` и ещё ${found.length - SHOWN}` : ""
    const noun = plural(found.length, [
      "характерная фраза",
      "характерные фразы",
      "характерных фраз"
    ])
    return {
      triggered: true,
      strength: Math.min(1, found.length / 4),
      evidence: `Найдено ${found.length} ${noun}: ${shown}${more}`
    }
  }
}
