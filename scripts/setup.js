import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const isWindows = process.platform === "win32"

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    stdio: "inherit",
    shell: isWindows
  })
  if (result.status !== 0) {
    console.error(`\nКоманда завершилась с ошибкой: ${command} ${args.join(" ")}`)
    process.exit(result.status ?? 1)
  }
}

function hasCommand(command, args) {
  const result = spawnSync(command, args, { stdio: "ignore", shell: isWindows })
  return result.status === 0
}

function prepareEnv(packageDir) {
  const example = join(root, packageDir, ".env.example")
  const target = join(root, packageDir, ".env")
  if (!existsSync(example)) {
    console.log(`${packageDir}: .env.example ещё нет, пропускаю`)
    return
  }
  if (existsSync(target)) {
    console.log(`${packageDir}: .env уже есть, не трогаю`)
    return
  }
  copyFileSync(example, target)
  const content = readFileSync(target, "utf8")
  const secret = randomBytes(48).toString("hex")
  writeFileSync(target, content.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`))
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
  console.log("\nПрименяю миграции и сид...")
  run("npx", ["prisma", "migrate", "deploy"], { cwd: join(root, "apps/api") })
  run("npx", ["prisma", "db", "seed"], { cwd: join(root, "apps/api") })
} else {
  console.log("\nСхемы Prisma ещё нет, миграции пропущены")
}

console.log("\nГотово. Запуск: npm run dev")
