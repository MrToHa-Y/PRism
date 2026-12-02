import { joinUrl, LlmError, postJson } from "./http.js"

export function createOllamaProvider({ baseUrl, model, fetchImpl }) {
  return {
    name: "ollama",
    model,
    retryInvalid: true,
    async complete(messages, { timeoutMs }) {
      const data = await postJson(joinUrl(baseUrl, "api/chat"), {
        body: { model, messages, format: "json", stream: false, options: { temperature: 0 } },
        timeoutMs,
        fetchImpl
      })
      const content = data?.message?.content
      if (typeof content !== "string" || content.trim() === "") {
        throw new LlmError("LLM_BAD_RESPONSE", "В ответе Ollama нет текста")
      }
      return content
    }
  }
}
