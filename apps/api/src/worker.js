import { Worker } from "bullmq"
import { env } from "./config/env.js"
import { flags } from "./config/flags.js"
import { logger } from "./config/logger.js"
import { prisma } from "./config/prisma.js"
import { closeRedis, createBullConnection, waitForRedis } from "./config/redis.js"
import { processAnalyzeJob } from "./queue/jobs/analyze-pr.job.js"
import { processLlmJob } from "./queue/jobs/llm-opinion.job.js"
import {
  ANALYSIS_QUEUE,
  LLM_QUEUE,
  MAINTENANCE_QUEUE,
  QUEUE_PREFIX,
  closeQueues,
  getQueues
} from "./queue/queues.js"
import { processMaintenanceJob, registerSchedules } from "./queue/scheduler.js"

const SHUTDOWN_TIMEOUT_MS = 30000

function createWorker(name, processor, concurrency) {
  const worker = new Worker(name, processor, {
    connection: createBullConnection(`worker:${name}`),
    prefix: QUEUE_PREFIX,
    concurrency
  })
  worker.on("error", (error) => logger.debug({ err: error.message, queue: name }, "Ошибка воркера"))
  worker.on("failed", (job, error) =>
    logger.warn(
      { queue: name, jobId: job?.id, attempt: job?.attemptsMade, err: error.message },
      "Задача завершилась ошибкой"
    )
  )
  return worker
}

async function start() {
  if (!(await waitForRedis())) {
    logger.warn(
      "Redis пока недоступен: задачи второго мнения LLM не будут ставиться, пока он не подключится"
    )
  }
  const workers = [
    createWorker(ANALYSIS_QUEUE, processAnalyzeJob, env.WORKER_CONCURRENCY),
    createWorker(LLM_QUEUE, processLlmJob, 1),
    createWorker(MAINTENANCE_QUEUE, processMaintenanceJob, 1)
  ]
  registerSchedules(getQueues()).catch((error) =>
    logger.error({ err: error }, "Не удалось зарегистрировать расписание ретеншна")
  )
  logger.info(
    `Воркер PRism запущен: очереди ${ANALYSIS_QUEUE}, ${LLM_QUEUE} и ${MAINTENANCE_QUEUE}, параллельность анализа ${env.WORKER_CONCURRENCY}`
  )

  let stopping = false
  async function shutdown(signal) {
    if (stopping) {
      return
    }
    stopping = true
    logger.info(`Получен ${signal}, дожидаюсь текущих задач`)
    const force = setTimeout(() => {
      logger.error("Задачи не завершились за 30 с, выхожу принудительно")
      process.exit(1)
    }, SHUTDOWN_TIMEOUT_MS)
    force.unref()
    await Promise.all(workers.map((worker) => worker.close()))
    await closeQueues()
    await prisma.$disconnect()
    await closeRedis()
    process.exit(0)
  }

  process.on("SIGTERM", () => shutdown("SIGTERM"))
  process.on("SIGINT", () => shutdown("SIGINT"))
}

if (flags.queue) {
  await start()
} else {
  logger.info(
    "Очередь выключена (QUEUE_ENABLED=false или пустой REDIS_URL): воркер не нужен, анализы выполняет API синхронно"
  )
}
