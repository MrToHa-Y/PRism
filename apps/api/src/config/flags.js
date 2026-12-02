import { env } from "./env.js"

const FLAG_KEYS = {
  AUTH_REFRESH: "authRefresh",
  GITHUB_APP: "githubApp",
  QUEUE_ENABLED: "queue",
  LLM_ENABLED: "llm",
  CHECK_RUNS: "checkRuns",
  METRICS_ENABLED: "metrics",
  DEMO_MODE: "demoMode"
}

export const flags = {
  authRefresh: env.AUTH_REFRESH,
  githubApp: env.GITHUB_APP,
  queue: env.QUEUE_ENABLED && env.REDIS_URL !== "",
  llm: env.LLM_ENABLED,
  checkRuns: env.CHECK_RUNS && env.GITHUB_APP,
  metrics: env.METRICS_ENABLED,
  demoMode: env.DEMO_MODE
}

function flagKey(name) {
  const key = FLAG_KEYS[name] ?? name
  if (!Object.hasOwn(flags, key)) {
    throw new Error(`Неизвестный флаг: ${name}`)
  }
  return key
}

export function isEnabled(name) {
  return flags[flagKey(name)]
}

export function publicFlags() {
  return Object.fromEntries(Object.entries(FLAG_KEYS).map(([name, key]) => [name, flags[key]]))
}

export function assertFlagName(name) {
  flagKey(name)
}
