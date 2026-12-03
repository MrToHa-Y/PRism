import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const envFile = join(root, "infra", ".env.demo")
const compose = ["compose", "-f", "infra/docker-compose.demo.yml", "--env-file", "infra/.env.demo"]
const LOCAL_ORIGIN = "http://localhost:8080"

function parseArgs(argv) {
  const [mode = "up", ...rest] = argv
  const index = rest.indexOf("--public-url")
  const publicUrl = index === -1 ? null : rest[index + 1]
  return { mode, publicUrl, history: rest.includes("--history") }
}

function corsOrigin(publicUrl) {
  if (!publicUrl) {
    return LOCAL_ORIGIN
  }
  const origin = new URL(publicUrl).origin
  return origin === LOCAL_ORIGIN ? LOCAL_ORIGIN : `${LOCAL_ORIGIN},${origin}`
}

function ensureEnvFile() {
  if (existsSync(envFile) && /^PRISM_JWT_SECRET=.{32,}$/m.test(readFileSync(envFile, "utf8"))) {
    return
  }
  writeFileSync(envFile, `PRISM_JWT_SECRET=${randomBytes(48).toString("hex")}\n`)
  console.log("infra/.env.demo: создан случайный JWT_SECRET для демо")
}

function docker(args, env = process.env) {
  const result = spawnSync("docker", args, {
    cwd: root,
    stdio: "inherit",
    env
  })
  if (result.error || result.status !== 0) {
    if (result.error?.code === "ENOENT") {
      console.error("Docker не найден. Установите Docker Desktop и запустите его.")
    }
    process.exit(result.status ?? 1)
  }
}

function main() {
  const { mode, publicUrl, history } = parseArgs(process.argv.slice(2))
  ensureEnvFile()
  if (mode === "down") {
    docker([...compose, "down", "-v"])
    return
  }
  if (mode === "logs") {
    docker([...compose, "logs", "-f", "--tail", "100"])
    return
  }
  const origin = corsOrigin(publicUrl)
  docker([...compose, "up", "--build", "-d", "--wait", "--wait-timeout", "600"], {
    ...process.env,
    PRISM_CORS_ORIGIN: origin,
    ...(history ? { PRISM_DEMO_HISTORY: "true" } : {})
  })
  console.log(
    "\nPRism: http://localhost:8080 · admin@prism.local / Admin12345! · maintainer@prism.local / Demo12345!"
  )
  if (publicUrl) {
    console.log(`Публичный адрес разрешён для входа: ${new URL(publicUrl).origin}`)
  }
  if (history) {
    console.log("Добавлена демо-история за 60 дней: удалить её можно только npm run demo:down")
  }
}

main()
