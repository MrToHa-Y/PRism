import { envSchema } from "../src/config/env-schema.js"

export const TEST_DATABASE_URL =
  process.env.DATABASE_URL_TEST ?? "postgresql://prism:prism@localhost:5433/prism_test"

export const TEST_ENV = {
  NODE_ENV: "test",
  DATABASE_URL: TEST_DATABASE_URL,
  DATABASE_URL_TEST: TEST_DATABASE_URL,
  JWT_SECRET: "test-only-secret-that-is-long-enough-0123456789",
  BCRYPT_COST: "4",
  GITHUB_MODE: "fixtures",
  GITHUB_APP: "false",
  LLM_PROVIDER: "cached",
  QUEUE_ENABLED: "false",
  REDIS_URL: "",
  LOG_LEVEL: "silent"
}

export function assertTestDatabase(url) {
  const name = new URL(url).pathname
  if (!/test/i.test(name)) {
    throw new Error(`Тесты запускаются только на базе с "test" в имени, получено: ${name}`)
  }
}

const blanks = Object.fromEntries(Object.keys(envSchema.shape).map((key) => [key, ""]))

Object.assign(process.env, blanks, TEST_ENV)
