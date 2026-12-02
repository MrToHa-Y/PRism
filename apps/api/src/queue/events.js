import { Job, QueueEvents } from "bullmq"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { createBullConnection } from "../config/redis.js"
import { finishEvents, statusForStage, updatedEvent } from "../realtime/analysis-events.js"
import { publishAnalysisEvent, publishUserEvent } from "../realtime/hub.js"
import { analysisAudience } from "../services/access.service.js"
import { ANALYSIS_QUEUE, QUEUE_PREFIX, getQueues } from "./queues.js"

let queueEvents

function loadAnalysis(analysisId) {
  return prisma.analysis.findUnique({
    where: { id: analysisId },
    include: { repository: { select: { id: true, fullName: true, addedById: true } } }
  })
}

async function notifyInbox(analysis) {
  publishUserEvent(await analysisAudience(analysis), "analysis.updated", updatedEvent(analysis))
}

export async function handleProgress({ analysisId, stage } = {}) {
  if (!analysisId || !stage) {
    return
  }
  publishAnalysisEvent(analysisId, "status", {
    id: analysisId,
    status: statusForStage(stage),
    stage
  })
  const analysis = await loadAnalysis(analysisId)
  if (analysis) {
    await notifyInbox(analysis)
  }
}

export async function handleFinished(analysisId) {
  const analysis = await loadAnalysis(analysisId)
  if (!analysis) {
    return
  }
  for (const event of finishEvents(analysis)) {
    publishAnalysisEvent(analysis.id, event.type, event.data, { final: event.final })
  }
  await notifyInbox(analysis)
}

function parseReturnValue(value) {
  if (typeof value !== "string") {
    return value ?? {}
  }
  try {
    return JSON.parse(value)
  } catch {
    return {}
  }
}

function safely(handler) {
  return (payload) =>
    Promise.resolve(handler(payload)).catch((error) =>
      logger.error({ err: error }, "Не удалось обработать событие очереди")
    )
}

export function startQueueEvents() {
  if (queueEvents) {
    return queueEvents
  }
  queueEvents = new QueueEvents(ANALYSIS_QUEUE, {
    connection: createBullConnection("events:analysis"),
    prefix: QUEUE_PREFIX
  })
  queueEvents.on("error", (error) =>
    logger.debug({ err: error.message }, "Ошибка подписки на события очереди")
  )
  queueEvents.on(
    "progress",
    safely(({ data }) => handleProgress(data))
  )
  queueEvents.on(
    "completed",
    safely(({ returnvalue }) => handleFinished(parseReturnValue(returnvalue).analysisId))
  )
  queueEvents.on(
    "failed",
    safely(async ({ jobId }) => {
      const job = await Job.fromId(getQueues().analysis, jobId)
      if (job) {
        await handleFinished(job.data.analysisId)
      }
    })
  )
  return queueEvents
}

export async function stopQueueEvents() {
  if (!queueEvents) {
    return
  }
  const current = queueEvents
  queueEvents = undefined
  await current.close()
}
