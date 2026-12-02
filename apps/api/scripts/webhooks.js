import SmeeClient from "smee-client"

const source = process.env.SMEE_URL?.trim()
const port = process.env.PORT?.trim() || "3000"
const target = process.env.WEBHOOK_TARGET?.trim() || `http://localhost:${port}/api/webhooks/github`

if (!source) {
  console.error(
    [
      "SMEE_URL не задан.",
      "1. Откройте https://smee.io и нажмите «Start a new channel».",
      "2. Скопируйте адрес канала в apps/api/.env: SMEE_URL=https://smee.io/<канал>",
      "3. Тот же адрес укажите как Webhook URL в настройках GitHub App.",
      "Подробно: docs/github-app.md"
    ].join("\n")
  )
  process.exit(1)
}

if (!source.startsWith("https://smee.io/")) {
  console.error(`SMEE_URL должен начинаться с https://smee.io/, получено: ${source}`)
  process.exit(1)
}

const smee = new SmeeClient({
  source,
  target,
  logger: {
    info: (...args) => console.log("[smee]", ...args),
    error: (...args) => console.error("[smee]", ...args)
  }
})

console.log(`Пересылаю вебхуки: ${source} → ${target}`)
console.log("Остановить: Ctrl+C")

await smee.start()

async function stop() {
  await smee.stop()
  process.exit(0)
}

process.on("SIGINT", stop)
process.on("SIGTERM", stop)
