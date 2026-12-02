import { env } from "../../config/env.js"
import { createAnthropicProvider } from "./anthropic.js"
import { createCachedProvider } from "./cached.js"
import { createOllamaProvider } from "./ollama.js"
import { createOpenAiProvider } from "./openai-compatible.js"

const NEEDS_KEY = new Set(["openai", "anthropic"])

let current = null
let currentKey = null

function createProvider() {
  const config = { baseUrl: env.LLM_BASE_URL, apiKey: env.LLM_API_KEY, model: env.LLM_MODEL }
  switch (env.LLM_PROVIDER) {
    case "openai":
      return createOpenAiProvider(config)
    case "anthropic":
      return createAnthropicProvider(config)
    case "ollama":
      return createOllamaProvider(config)
    default:
      return createCachedProvider()
  }
}

export function getLlmProvider() {
  if (NEEDS_KEY.has(env.LLM_PROVIDER) && !env.LLM_API_KEY) {
    return null
  }
  const key = [env.LLM_PROVIDER, env.LLM_BASE_URL, env.LLM_MODEL, env.LLM_API_KEY].join("|")
  if (key !== currentKey) {
    current = createProvider()
    currentKey = key
  }
  return current
}

export function resetLlmProvider() {
  current = null
  currentKey = null
}
