import { joinUrl, LlmError, postJson } from "./http.js"

const GEMINI_HOST = "generativelanguage.googleapis.com"

export function providerName(baseUrl) {
  return String(baseUrl).includes(GEMINI_HOST) ? "gemini" : "openai"
}

export function createOpenAiProvider({ baseUrl, apiKey, model, fetchImpl }) {
  return {
    name: providerName(baseUrl),
    model,
    retryInvalid: false,
    async complete(messages, { timeoutMs }) {
      const data = await postJson(joinUrl(baseUrl, "chat/completions"), {
        headers: { authorization: `Bearer ${apiKey}` },
        body: {
          model,
          messages,
          temperature: 0,
          response_format: { type: "json_object" }
        },
        timeoutMs,
        fetchImpl
      })
      const content = data?.choices?.[0]?.message?.content
      if (typeof content !== "string" || content.trim() === "") {
        throw new LlmError("LLM_BAD_RESPONSE", "В ответе провайдера нет текста")
      }
      return content
    }
  }
}
