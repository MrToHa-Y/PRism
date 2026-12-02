export class LlmError extends Error {
  constructor(code, message, { status = null } = {}) {
    super(message)
    this.name = "LlmError"
    this.code = code
    this.status = status
  }
}

const DETAIL_LENGTH = 200

function isTimeout(error) {
  return error?.name === "TimeoutError" || error?.name === "AbortError"
}

async function readDetail(response) {
  try {
    const text = await response.text()
    return text.replace(/\s+/g, " ").slice(0, DETAIL_LENGTH)
  } catch {
    return ""
  }
}

export async function postJson(url, { headers = {}, body, timeoutMs, fetchImpl = fetch }) {
  let response
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch (error) {
    if (isTimeout(error)) {
      throw new LlmError("LLM_TIMEOUT", `LLM не ответил за ${timeoutMs} мс`)
    }
    throw new LlmError("LLM_UNAVAILABLE", "LLM-провайдер недоступен")
  }
  if (response.status === 429) {
    throw new LlmError("LLM_RATE_LIMITED", "Лимит запросов провайдера исчерпан", { status: 429 })
  }
  if (response.status === 401 || response.status === 403) {
    throw new LlmError("LLM_AUTH", "Провайдер отклонил ключ LLM_API_KEY", {
      status: response.status
    })
  }
  if (!response.ok) {
    const detail = await readDetail(response)
    throw new LlmError("LLM_HTTP_ERROR", `Провайдер ответил ${response.status}: ${detail}`, {
      status: response.status
    })
  }
  try {
    return await response.json()
  } catch {
    throw new LlmError("LLM_BAD_RESPONSE", "Провайдер вернул не JSON")
  }
}

export function joinUrl(base, path) {
  return `${String(base).replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`
}
