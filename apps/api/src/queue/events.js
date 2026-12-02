import { Job, QueueEvents } from "bullmq"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { createBullConnection } from "../config/redis.js"
import {
  finishEvents,
  llmEvent,
  statusForStage,
  updatedEvent
} from "../realtime/analysis-events.js"
import { publishAnalysisEvent, publishUserEvent } from "../realtime/hub.js"
import { recordAnalysisFinished, recordLlmFinished } from "../metrics/prometheus.js"
import { analysisAudience } from "../services/access.service.js"
import { ANALYSIS_QUEUE, LLM_QUEUE, QUEUE_PREFIX, getQueues } from "./queues.js"

let queueEvents
let llmQueueEvents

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
  recordAnalysisFinished(analysis)
  await notifyInbox(analysis)
}

export async function handleLlmFinished(analysisId) {
  const analysis = await loadAnalysis(analysisId)
  const event = analysis ? llmEvent(analysis) : null
  if (!event) {
    return
  }
  publishAnalysisEvent(analysis.id, event.type, event.data, { final: event.final })
  recordLlmFinished(analysis)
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

function subscribeQueue(name) {
  const events = new QueueEvents(name, {
    connection: createBullConnection(`events:${name}`),
    prefix: QUEUE_PREFIX
  })
  events.on("error", (error) =>
    logger.debug({ err: error.message, queue: name }, "Ошибка подписки на события очереди")
  )
  return events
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
  queueEvents = subscribeQueue(ANALYSIS_QUEUE)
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
  llmQueueEvents = subscribeQueue(LLM_QUEUE)
  llmQueueEvents.on(
    "completed",
    safely(({ returnvalue }) => handleLlmFinished(parseReturnValue(returnvalue).analysisId))
  )
  llmQueueEvents.on(
    "failed",
    safely(async ({ jobId }) => {
      const job = await Job.fromId(getQueues().llm, jobId)
      if (job) {
        await handleLlmFinished(job.data.analysisId)
      }
    })
  )
  return queueEvents
}

export async function stopQueueEvents() {
  const current = [queueEvents, llmQueueEvents].filter(Boolean)
  queueEvents = undefined
  llmQueueEvents = undefined
  await Promise.all(current.map((events) => events.close()))
}
