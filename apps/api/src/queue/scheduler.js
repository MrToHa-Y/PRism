import { UnrecoverableError } from "bullmq"
import { logger } from "../config/logger.js"
import { processRetentionJob } from "./jobs/retention.job.js"

export const RETENTION_CRON = "0 3 * * *"
const DAY_MS = 24 * 60 * 60 * 1000

export async function registerSchedules(queues) {
  await queues.maintenance.upsertJobScheduler(
    "retention",
    { pattern: RETENTION_CRON, tz: "UTC" },
    { name: "retention", opts: { removeOnComplete: 30, removeOnFail: 30 } }
  )
}

export async function processMaintenanceJob(job) {
  if (job.name === "retention") {
    return processRetentionJob()
  }
  throw new UnrecoverableError(`Неизвестная служебная задача: ${job.name}`)
}

export function startInProcessScheduler({ intervalMs = DAY_MS } = {}) {
  const timer = setInterval(() => {
    processRetentionJob().catch((error) => logger.error({ err: error }, "Ретеншн не выполнен"))
  }, intervalMs)
  timer.unref()
  return () => clearInterval(timer)
}
