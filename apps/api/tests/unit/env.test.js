import { describe, expect, it } from "vitest"
import { EXAMPLE_JWT_SECRET, formatEnvIssues, parseEnv } from "../../src/config/env.js"

const SECRET = "x".repeat(32)

function issuePaths(result) {
  return result.error.issues.map((issue) => issue.path.join("."))
}

describe("envSchema", () => {
  it("применяет значения по умолчанию", () => {
    const result = parseEnv({ JWT_SECRET: SECRET })
    expect(result.success).toBe(true)
    expect(result.data).toMatchObject({
      NODE_ENV: "development",
      PORT: 3000,
      GITHUB_MODE: "fixtures",
      LLM_PROVIDER: "cached",
      AUTH_REFRESH: true,
      GITHUB_APP: false,
      QUEUE_ENABLED: true,
      BCRYPT_COST: 12,
      CORS_ORIGIN: ["http://localhost:5173"]
    })
  })

  it("без JWT_SECRET возвращает понятную ошибку", () => {
    const result = parseEnv({})
    expect(result.success).toBe(false)
    expect(issuePaths(result)).toContain("JWT_SECRET")
    expect(formatEnvIssues(result.error.issues)).toMatch(/JWT_SECRET: Обязательная переменная/)
  })

  it("отклоняет короткий JWT_SECRET", () => {
    const result = parseEnv({ JWT_SECRET: "short" })
    expect(issuePaths(result)).toEqual(["JWT_SECRET"])
  })

  it("читает булевы флаги из true/false/1/0, пустое значение — по умолчанию", () => {
    const result = parseEnv({
      JWT_SECRET: SECRET,
      AUTH_REFRESH: "0",
      GITHUB_APP: "",
      DEMO_MODE: "1",
      METRICS_ENABLED: "false"
    })
    expect(result.data).toMatchObject({
      AUTH_REFRESH: false,
      GITHUB_APP: false,
      DEMO_MODE: true,
      METRICS_ENABLED: false
    })
  })

  it("отклоняет флаг с другим значением", () => {
    const result = parseEnv({ JWT_SECRET: SECRET, QUEUE_ENABLED: "yes" })
    expect(issuePaths(result)).toEqual(["QUEUE_ENABLED"])
  })

  it("пустой REDIS_URL означает работу без Redis", () => {
    expect(parseEnv({ JWT_SECRET: SECRET, REDIS_URL: "" }).data.REDIS_URL).toBe("")
  })

  it("разбивает CORS_ORIGIN по запятым", () => {
    const result = parseEnv({ JWT_SECRET: SECRET, CORS_ORIGIN: "http://a.test, http://b.test," })
    expect(result.data.CORS_ORIGIN).toEqual(["http://a.test", "http://b.test"])
  })

  it("проверяет формат длительности и диапазон чисел", () => {
    const result = parseEnv({ JWT_SECRET: SECRET, ACCESS_TOKEN_TTL: "15 minutes", PORT: "70000" })
    expect(issuePaths(result).sort()).toEqual(["ACCESS_TOKEN_TTL", "PORT"])
  })

  it("при GITHUB_APP=true требует ID, slug, секрет вебхука и файл ключа", () => {
    const result = parseEnv({
      JWT_SECRET: SECRET,
      GITHUB_APP: "true",
      GITHUB_APP_PRIVATE_KEY_PATH: "./missing/key.pem"
    })
    expect(issuePaths(result).sort()).toEqual([
      "GITHUB_APP_ID",
      "GITHUB_APP_PRIVATE_KEY_PATH",
      "GITHUB_APP_SLUG",
      "GITHUB_WEBHOOK_SECRET"
    ])
  })

  it("требует LLM_API_KEY для openai и anthropic, но не для ollama и cached", () => {
    expect(issuePaths(parseEnv({ JWT_SECRET: SECRET, LLM_PROVIDER: "openai" }))).toEqual([
      "LLM_API_KEY"
    ])
    expect(issuePaths(parseEnv({ JWT_SECRET: SECRET, LLM_PROVIDER: "anthropic" }))).toEqual([
      "LLM_API_KEY"
    ])
    expect(parseEnv({ JWT_SECRET: SECRET, LLM_PROVIDER: "ollama" }).success).toBe(true)
    expect(
      parseEnv({ JWT_SECRET: SECRET, LLM_PROVIDER: "openai", LLM_ENABLED: "false" }).success
    ).toBe(true)
  })

  it("в production запрещает JWT_SECRET из примера", () => {
    const result = parseEnv({ JWT_SECRET: EXAMPLE_JWT_SECRET, NODE_ENV: "production" })
    expect(issuePaths(result)).toEqual(["JWT_SECRET"])
    expect(parseEnv({ JWT_SECRET: EXAMPLE_JWT_SECRET }).success).toBe(true)
  })

  it("не выводит значения переменных в тексте ошибок", () => {
    const result = parseEnv({ JWT_SECRET: "secret-value", LLM_PROVIDER: "openai" })
    expect(formatEnvIssues(result.error.issues)).not.toContain("secret-value")
  })
})
