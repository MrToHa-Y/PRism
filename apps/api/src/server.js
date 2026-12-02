import app from "./app.js"
import { env } from "./config/env.js"
import { logger } from "./config/logger.js"
import { prisma } from "./config/prisma.js"

const SHUTDOWN_TIMEOUT_MS = 10000

async function connectDatabase() {
  try {
    await prisma.$connect()
    logger.info("PostgreSQL подключён")
  } catch (error) {
    logger.warn(
      { err: error },
      "PostgreSQL недоступен: API работает, /api/ready отвечает 503 до восстановления базы"
    )
  }
}

await connectDatabase()

const server = app.listen(env.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error }, `Не удалось занять порт ${env.PORT}`)
    process.exit(1)
  }
  logger.info(`PRism API: http://localhost:${env.PORT}/api, документация: /api/docs`)
})

let shuttingDown = false

function shutdown(signal) {
  if (shuttingDown) {
    return
  }
  shuttingDown = true
  logger.info(`Получен ${signal}, завершаю работу`)
  const force = setTimeout(() => {
    logger.error("Остановка заняла больше 10 с, выхожу принудительно")
    process.exit(1)
  }, SHUTDOWN_TIMEOUT_MS)
  force.unref()
  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  server.closeIdleConnections()
}

process.on("SIGTERM", () => shutdown("SIGTERM"))
process.on("SIGINT", () => shutdown("SIGINT"))
