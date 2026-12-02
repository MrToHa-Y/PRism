import { envSchema, formatEnvIssues } from "./env-schema.js"

export { EXAMPLE_JWT_SECRET, envSchema, formatEnvIssues } from "./env-schema.js"

export function parseEnv(source) {
  return envSchema.safeParse(source)
}

function loadEnv(source) {
  const result = parseEnv(source)
  if (result.success) {
    return result.data
  }
  console.error(
    `Ошибка конфигурации: проверьте apps/api/.env (образец — .env.example)\n${formatEnvIssues(result.error.issues)}`
  )
  process.exit(1)
}

export const env = loadEnv(process.env)
