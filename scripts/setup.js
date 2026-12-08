import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const isWindows = process.platform === "win32"

function spawnCommand(command, args, options) {
  return isWindows
    ? spawnSync([command, ...args].join(" "), { ...options, shell: true })
    : spawnSync(command, args, options)
}

function run(command, args, options = {}) {
  const result = spawnCommand(command, args, { cwd: options.cwd ?? root, stdio: "inherit" })
  if (result.status !== 0) {
    console.error(`\nКоманда завершилась с ошибкой: ${command} ${args.join(" ")}`)
    process.exit(result.status ?? 1)
  }
}

function hasCommand(command, args) {
  const result = spawnCommand(command, args, { stdio: "ignore" })
  return result.status === 0
}

const ENV_LINE = /^([A-Z][A-Z0-9_]*)=(.*)$/

function envEntries(content) {
  return content
    .split(/\r?\n/)
    .map((line) => line.match(ENV_LINE))
    .filter(Boolean)
    .map(([, key, value]) => [key, value])
}

function withSecret(key, value) {
  return key === "JWT_SECRET" ? randomBytes(48).toString("hex") : value
}

function addMissingKeys(example, target, packageDir) {
  const current = readFileSync(target, "utf8")
  const present = new Set(envEntries(current).map(([key]) => key))
  const missing = envEntries(readFileSync(example, "utf8")).filter(([key]) => !present.has(key))
  if (missing.length === 0) {
    console.log(`${packageDir}: .env уже есть, все переменные на месте`)
    return
  }
  const lines = missing.map(([key, value]) => `${key}=${withSecret(key, value)}`)
  const separator = current.length === 0 || current.endsWith("\n") ? "" : "\n"
  writeFileSync(target, `${current}${separator}${lines.join("\n")}\n`)
  console.log(
    `${packageDir}: в .env добавлены переменные: ${missing.map(([key]) => key).join(", ")}`
  )
}

function prepareEnv(packageDir) {
  const example = join(root, packageDir, ".env.example")
  const target = join(root, packageDir, ".env")
  if (!existsSync(example)) {
    console.log(`${packageDir}: .env.example ещё нет, пропускаю`)
    return
  }
  if (existsSync(target)) {
    addMissingKeys(example, target, packageDir)
    return
  }
  copyFileSync(example, target)
  const content = readFileSync(target, "utf8")
  writeFileSync(
    target,
    content.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${withSecret("JWT_SECRET")}`)
  )
  console.log(`${packageDir}: создан .env (JWT_SECRET сгенерирован)`)
}

console.log("PRism setup\n")
prepareEnv("apps/api")
prepareEnv("apps/web")

if (!hasCommand("docker", ["compose", "version"])) {
  console.error(
    "\nDocker с Compose не найден. Установите Docker Desktop (https://www.docker.com/products/docker-desktop/) и запустите setup снова."
  )
  process.exit(1)
}

console.log("\nПоднимаю PostgreSQL и Redis...")
run("docker", ["compose", "-f", "infra/docker-compose.dev.yml", "up", "-d", "--wait"])

const schema = join(root, "apps/api/prisma/schema.prisma")
if (existsSync(schema)) {
  console.log("\nГенерирую клиент Prisma...")
  run("npx", ["prisma", "generate"], { cwd: join(root, "apps/api") })
  console.log("\nПрименяю миграции и сид...")
  run("npx", ["prisma", "migrate", "deploy"], { cwd: join(root, "apps/api") })
  run("npx", ["prisma", "db", "seed"], { cwd: join(root, "apps/api") })
} else {
  console.log("\nСхемы Prisma ещё нет, миграции пропущены")
}

console.log("\nГотово. Запуск: npm run dev")
