import { LlmError, postJson } from "./http.js"

export const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
export const ANTHROPIC_VERSION = "2023-06-01"
const MAX_TOKENS = 800

export function createAnthropicProvider({ apiKey, model, fetchImpl }) {
  return {
    name: "anthropic",
    model,
    retryInvalid: false,
    async complete(messages, { timeoutMs }) {
      const system = messages
        .filter((message) => message.role === "system")
        .map((message) => message.content)
        .join("\n\n")
      const data = await postJson(ANTHROPIC_URL, {
        headers: { "x-api-key": apiKey, "anthropic-version": ANTHROPIC_VERSION },
        body: {
          model,
          max_tokens: MAX_TOKENS,
          system,
          messages: messages.filter((message) => message.role !== "system")
        },
        timeoutMs,
        fetchImpl
      })
      const block = data?.content?.find((item) => item.type === "text")
      if (!block?.text) {
        throw new LlmError("LLM_BAD_RESPONSE", "В ответе провайдера нет текста")
      }
      return block.text
    }
  }
}
