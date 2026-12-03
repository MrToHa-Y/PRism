import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { z } from "@prism/shared"

export const EXAMPLE_JWT_SECRET = "change-me-to-a-random-string-of-at-least-32-characters"

const BOOLEAN_VALUES = ["true", "false", "1", "0"]
const LLM_PROVIDERS_WITH_KEY = ["openai", "anthropic"]

const blankToUndefined = (value) => (value === "" ? undefined : value)

const bool = (fallback) =>
  z
    .preprocess(
      blankToUndefined,
      z
        .enum(BOOLEAN_VALUES, { error: "Ожидается true, false, 1 или 0" })
        .default(fallback ? "true" : "false")
    )
    .transform((value) => value === "true" || value === "1")

const int = (fallback, min, max) =>
  z.preprocess(
    blankToUndefined,
    z.coerce
      .number({ error: "Ожидается целое число" })
      .int("Ожидается целое число")
      .min(min, `Не меньше ${min}`)
      .max(max, `Не больше ${max}`)
      .default(fallback)
  )

const text = (fallback) => z.preprocess(blankToUndefined, z.string().default(fallback))

const optionalText = z.preprocess(blankToUndefined, z.string().optional())

const duration = (fallback) =>
  z.preprocess(
    blankToUndefined,
    z
      .string()
      .regex(/^\d+[smhd]$/, "Ожидается длительность вида 15m, 1h, 30s или 7d")
      .default(fallback)
  )

const url = (fallback) => z.preprocess(blankToUndefined, z.url("Ожидается URL").default(fallback))

export const envSchema = z
  .object({
    NODE_ENV: z
      .preprocess(blankToUndefined, z.enum(["development", "test", "production"]))
      .default("development"),
    PORT: int(3000, 1, 65535),
    APP_URL: url("http://localhost:5173"),
    CORS_ORIGIN: text("http://localhost:5173").transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    ),
    TRUST_PROXY: bool(false),
    DATABASE_URL: text("postgresql://prism:prism@localhost:5433/prism"),
    DATABASE_URL_TEST: text("postgresql://prism:prism@localhost:5433/prism_test"),
    REDIS_URL: z.string().default("redis://localhost:6379"),
    JWT_SECRET: z
      .string({ error: "Обязательная переменная: случайная строка не короче 32 символов" })
      .min(32, "Должна быть не короче 32 символов"),
    ACCESS_TOKEN_TTL: duration("15m"),
    ACCESS_TOKEN_TTL_NO_REFRESH: duration("1h"),
    REFRESH_TOKEN_TTL_DAYS: int(30, 1, 365),
    BCRYPT_COST: int(12, 4, 15),
    GITHUB_MODE: z.preprocess(blankToUndefined, z.enum(["fixtures", "live"]).default("fixtures")),
    GITHUB_TOKEN: optionalText,
    GITHUB_APP_ID: optionalText,
    GITHUB_APP_SLUG: optionalText,
    GITHUB_APP_PRIVATE_KEY_PATH: text("./secrets/github-app.pem"),
    GITHUB_WEBHOOK_SECRET: optionalText,
    SMEE_URL: optionalText,
    LLM_PROVIDER: z.preprocess(
      blankToUndefined,
      z.enum(["openai", "anthropic", "ollama", "cached"]).default("cached")
    ),
    LLM_BASE_URL: url("https://api.openai.com/v1"),
    LLM_API_KEY: optionalText,
    LLM_MODEL: text("gpt-4o-mini"),
    LLM_DAILY_LIMIT: int(200, 0, 100000),
    LLM_TIMEOUT_MS: int(20000, 1000, 120000),
    AUTH_REFRESH: bool(true),
    GITHUB_APP: bool(false),
    QUEUE_ENABLED: bool(true),
    LLM_ENABLED: bool(true),
    CHECK_RUNS: bool(false),
    METRICS_ENABLED: bool(true),
    DEMO_MODE: bool(false),
    SEED_DEMO_HISTORY: bool(false),
    RETENTION_DAYS: int(180, 1, 3650),
    WORKER_CONCURRENCY: int(2, 1, 32),
    LOG_LEVEL: z.preprocess(
      blankToUndefined,
      z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info")
    )
  })
  .superRefine((env, ctx) => {
    const fail = (path, message) => ctx.addIssue({ code: "custom", path: [path], message })
    if (env.GITHUB_APP) {
      for (const name of ["GITHUB_APP_ID", "GITHUB_APP_SLUG", "GITHUB_WEBHOOK_SECRET"]) {
        if (!env[name]) {
          fail(name, "Обязательна при GITHUB_APP=true")
        }
      }
      if (!existsSync(resolve(env.GITHUB_APP_PRIVATE_KEY_PATH))) {
        fail("GITHUB_APP_PRIVATE_KEY_PATH", "Файл ключа не найден (нужен при GITHUB_APP=true)")
      }
    }
    if (env.LLM_ENABLED && LLM_PROVIDERS_WITH_KEY.includes(env.LLM_PROVIDER) && !env.LLM_API_KEY) {
      fail("LLM_API_KEY", `Обязательна при LLM_PROVIDER=${env.LLM_PROVIDER} и LLM_ENABLED=true`)
    }
    if (env.NODE_ENV === "production" && env.JWT_SECRET === EXAMPLE_JWT_SECRET) {
      fail("JWT_SECRET", "В production нельзя использовать значение из .env.example")
    }
  })

export function formatEnvIssues(issues) {
  return issues.map((issue) => `  - ${issue.path.join(".") || "env"}: ${issue.message}`).join("\n")
}
