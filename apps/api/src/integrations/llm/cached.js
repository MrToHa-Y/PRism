import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

export const DEFAULT_OPINIONS_FILE = fileURLToPath(
  new URL("../../../fixtures/llm/cached-opinions.json", import.meta.url)
)

const FALLBACK = { claimsMatchDiff: true, confidence: 0, reasons: ["нет сохранённого ответа"] }

export function createCachedProvider(file = DEFAULT_OPINIONS_FILE) {
  const opinions = JSON.parse(readFileSync(file, "utf8"))
  return {
    name: "cached",
    model: "cached-opinions",
    retryInvalid: false,
    async complete(_messages, { metadata = {} } = {}) {
      const stored = opinions[metadata.headSha]
      const answer = stored
        ? {
            claimsMatchDiff: stored.claimsMatchDiff,
            confidence: stored.confidence,
            reasons: stored.reasons
          }
        : FALLBACK
      return JSON.stringify(answer)
    }
  }
}
