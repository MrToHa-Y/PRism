import { afterEach, describe, expect, it, vi } from "vitest"
import { env } from "../../src/config/env.js"
import { createAnthropicProvider } from "../../src/integrations/llm/anthropic.js"
import { createCachedProvider } from "../../src/integrations/llm/cached.js"
import { LlmError, postJson } from "../../src/integrations/llm/http.js"
import { createOllamaProvider } from "../../src/integrations/llm/ollama.js"
import { createOpenAiProvider } from "../../src/integrations/llm/openai-compatible.js"
import { getLlmProvider, resetLlmProvider } from "../../src/integrations/llm/provider.js"

const KEY = "test-key-should-never-leak"
const GEMINI = "https://generativelanguage.googleapis.com/v1beta/openai/"
const messages = [
  { role: "system", content: "правила" },
  { role: "user", content: "данные" }
]
const answer = '{"claimsMatchDiff":true,"confidence":0.8,"reasons":["ok"]}'

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  })
}

function fakeFetch(response) {
  return vi.fn(async () => (typeof response === "function" ? response() : response))
}

function requestOf(fetchImpl) {
  const [url, init] = fetchImpl.mock.calls[0]
  return { url, init, body: JSON.parse(init.body) }
}

async function codeOf(promise) {
  try {
    await promise
    return null
  } catch (error) {
    expect(error).toBeInstanceOf(LlmError)
    expect(error.message).not.toContain(KEY)
    return error.code
  }
}

describe("OpenAI-совместимый провайдер (Gemini)", () => {
  it("POST {base}/chat/completions, Bearer-ключ, temperature 0, response_format json_object", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ choices: [{ message: { content: answer } }] }))
    const provider = createOpenAiProvider({
      baseUrl: GEMINI,
      apiKey: KEY,
      model: "gemini-flash-latest",
      fetchImpl
    })
    expect(provider).toMatchObject({
      name: "gemini",
      model: "gemini-flash-latest",
      retryInvalid: false
    })
    expect(await provider.complete(messages, { timeoutMs: 1000 })).toBe(answer)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const { url, init, body } = requestOf(fetchImpl)
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")
    expect(init.method).toBe("POST")
    expect(init.headers).toMatchObject({
      authorization: `Bearer ${KEY}`,
      "content-type": "application/json"
    })
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(body).toEqual({
      model: "gemini-flash-latest",
      messages,
      temperature: 0,
      response_format: { type: "json_object" }
    })
  })

  it("обычный OpenAI называется openai, адрес без двойного слеша", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ choices: [{ message: { content: answer } }] }))
    const provider = createOpenAiProvider({
      baseUrl: "https://api.openai.com/v1",
      apiKey: KEY,
      model: "gpt-4o-mini",
      fetchImpl
    })
    await provider.complete(messages, { timeoutMs: 1000 })
    expect(provider.name).toBe("openai")
    expect(requestOf(fetchImpl).url).toBe("https://api.openai.com/v1/chat/completions")
  })

  it.each([
    [
      "429 → LLM_RATE_LIMITED",
      () => jsonResponse({ error: { code: 429 } }, 429),
      "LLM_RATE_LIMITED"
    ],
    ["401 → LLM_AUTH", () => jsonResponse({ error: "bad key" }, 401), "LLM_AUTH"],
    ["403 → LLM_AUTH", () => jsonResponse({ error: "forbidden" }, 403), "LLM_AUTH"],
    ["500 → LLM_HTTP_ERROR", () => jsonResponse({ error: "boom" }, 500), "LLM_HTTP_ERROR"],
    [
      "не JSON → LLM_BAD_RESPONSE",
      () => new Response("<html>", { status: 200 }),
      "LLM_BAD_RESPONSE"
    ],
    ["нет текста → LLM_BAD_RESPONSE", () => jsonResponse({ choices: [] }), "LLM_BAD_RESPONSE"],
    [
      "пустой текст → LLM_BAD_RESPONSE",
      () => jsonResponse({ choices: [{ message: { content: "  " } }] }),
      "LLM_BAD_RESPONSE"
    ]
  ])("%s, ровно один запрос", async (_, response, code) => {
    const fetchImpl = fakeFetch(response)
    const provider = createOpenAiProvider({ baseUrl: GEMINI, apiKey: KEY, model: "m", fetchImpl })
    expect(await codeOf(provider.complete(messages, { timeoutMs: 1000 }))).toBe(code)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it("таймаут → LLM_TIMEOUT, сеть недоступна → LLM_UNAVAILABLE", async () => {
    const timeout = vi.fn(async () => {
      throw new DOMException("The operation timed out", "TimeoutError")
    })
    const offline = vi.fn(async () => {
      throw new TypeError("fetch failed")
    })
    const make = (fetchImpl) =>
      createOpenAiProvider({ baseUrl: GEMINI, apiKey: KEY, model: "m", fetchImpl })
    expect(await codeOf(make(timeout).complete(messages, { timeoutMs: 1000 }))).toBe("LLM_TIMEOUT")
    expect(await codeOf(make(offline).complete(messages, { timeoutMs: 1000 }))).toBe(
      "LLM_UNAVAILABLE"
    )
  })

  it("настоящий таймаут AbortSignal прерывает долгий запрос", async () => {
    const slow = (url, init) =>
      new Promise((resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason))
      })
    expect(await codeOf(postJson("http://x", { body: {}, timeoutMs: 20, fetchImpl: slow }))).toBe(
      "LLM_TIMEOUT"
    )
  })

  it("текст ошибки провайдера обрезается до 200 символов", async () => {
    const fetchImpl = fakeFetch(() => new Response("x".repeat(1000), { status: 502 }))
    const error = await postJson("http://x", { body: {}, timeoutMs: 1000, fetchImpl }).catch(
      (e) => e
    )
    expect(error).toMatchObject({ code: "LLM_HTTP_ERROR", status: 502 })
    expect(error.message.length).toBeLessThan(250)
  })
})

describe("Anthropic", () => {
  it("нативный Messages API: x-api-key, версия, system отдельно, без temperature", async () => {
    const fetchImpl = fakeFetch(
      jsonResponse({ content: [{ type: "thinking" }, { type: "text", text: answer }] })
    )
    const provider = createAnthropicProvider({ apiKey: KEY, model: "claude-haiku-5-5", fetchImpl })
    expect(await provider.complete(messages, { timeoutMs: 1000 })).toBe(answer)
    const { url, init, body } = requestOf(fetchImpl)
    expect(url).toBe("https://api.anthropic.com/v1/messages")
    expect(init.headers).toMatchObject({ "x-api-key": KEY, "anthropic-version": "2023-06-01" })
    expect(body).toEqual({
      model: "claude-haiku-5-5",
      max_tokens: 800,
      system: "правила",
      messages: [{ role: "user", content: "данные" }]
    })
    expect(body).not.toHaveProperty("temperature")
  })

  it("нет текстового блока → LLM_BAD_RESPONSE; 429 → LLM_RATE_LIMITED", async () => {
    const empty = createAnthropicProvider({
      apiKey: KEY,
      model: "m",
      fetchImpl: fakeFetch(jsonResponse({ content: [] }))
    })
    expect(await codeOf(empty.complete(messages, { timeoutMs: 1000 }))).toBe("LLM_BAD_RESPONSE")
    const limited = createAnthropicProvider({
      apiKey: KEY,
      model: "m",
      fetchImpl: fakeFetch(() => jsonResponse({}, 429))
    })
    expect(await codeOf(limited.complete(messages, { timeoutMs: 1000 }))).toBe("LLM_RATE_LIMITED")
  })
})

describe("Ollama", () => {
  it("POST {base}/api/chat, format json, без стрима, temperature 0, повтор разрешён", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ message: { role: "assistant", content: answer } }))
    const provider = createOllamaProvider({
      baseUrl: "http://localhost:11434/",
      model: "qwen2.5:7b",
      fetchImpl
    })
    expect(provider).toMatchObject({ name: "ollama", retryInvalid: true })
    expect(await provider.complete(messages, { timeoutMs: 1000 })).toBe(answer)
    const { url, init, body } = requestOf(fetchImpl)
    expect(url).toBe("http://localhost:11434/api/chat")
    expect(init.headers).not.toHaveProperty("authorization")
    expect(body).toEqual({
      model: "qwen2.5:7b",
      messages,
      format: "json",
      stream: false,
      options: { temperature: 0 }
    })
  })

  it("пустой ответ → LLM_BAD_RESPONSE", async () => {
    const provider = createOllamaProvider({
      baseUrl: "http://localhost:11434",
      model: "m",
      fetchImpl: fakeFetch(jsonResponse({ message: {} }))
    })
    expect(await codeOf(provider.complete(messages, { timeoutMs: 1000 }))).toBe("LLM_BAD_RESPONSE")
  })
})

describe("cached и фабрика провайдеров", () => {
  const saved = { ...env }

  afterEach(() => {
    Object.assign(env, saved)
    resetLlmProvider()
  })

  it("cached отдаёт сохранённый ответ по headSha, иначе нейтральный", async () => {
    const provider = createCachedProvider()
    const stored = JSON.parse(
      await provider.complete([], {
        metadata: { headSha: "71f77d29ca184a9c061a2c2637c7f30dc6ca3e16" }
      })
    )
    expect(stored).toMatchObject({ claimsMatchDiff: false, confidence: 0.53 })
    const unknown = JSON.parse(await provider.complete([], { metadata: { headSha: "nope" } }))
    expect(unknown).toEqual({
      claimsMatchDiff: true,
      confidence: 0,
      reasons: ["нет сохранённого ответа"]
    })
  })

  it("LLM_PROVIDER выбирает провайдера; один объект, пока настройки не меняются", () => {
    env.LLM_PROVIDER = "cached"
    const cached = getLlmProvider()
    expect(cached.name).toBe("cached")
    expect(getLlmProvider()).toBe(cached)

    Object.assign(env, {
      LLM_PROVIDER: "openai",
      LLM_BASE_URL: GEMINI,
      LLM_API_KEY: KEY,
      LLM_MODEL: "gemini-flash-latest"
    })
    expect(getLlmProvider()).toMatchObject({ name: "gemini", model: "gemini-flash-latest" })

    env.LLM_PROVIDER = "anthropic"
    env.LLM_MODEL = "claude-haiku-5-5"
    expect(getLlmProvider()).toMatchObject({ name: "anthropic", model: "claude-haiku-5-5" })

    Object.assign(env, {
      LLM_PROVIDER: "ollama",
      LLM_BASE_URL: "http://localhost:11434",
      LLM_API_KEY: undefined
    })
    expect(getLlmProvider().name).toBe("ollama")
  })

  it("openai и anthropic без ключа → null (второе мнение выключено)", () => {
    Object.assign(env, { LLM_PROVIDER: "openai", LLM_API_KEY: undefined })
    expect(getLlmProvider()).toBeNull()
    env.LLM_PROVIDER = "anthropic"
    expect(getLlmProvider()).toBeNull()
  })
})
