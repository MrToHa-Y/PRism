import { Queue } from "bullmq"
import { env } from "../config/env.js"
import { logger } from "../config/logger.js"
import { createBullConnection, isRedisReady } from "../config/redis.js"
import { unavailable } from "../utils/HttpError.js"

export const QUEUE_PREFIX = env.NODE_ENV === "test" ? "prism-test" : "prism"
export const ANALYSIS_QUEUE = "analysis"
export const MAINTENANCE_QUEUE = "maintenance"
export const LLM_QUEUE = "llm"

export const ANALYSIS_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential", delay: 5000 },
  removeOnComplete: 1000,
  removeOnFail: 5000
}

export const LLM_JOB_OPTIONS = {
  attempts: 2,
  backoff: { type: "fixed", delay: 10000 },
  removeOnComplete: true,
  removeOnFail: 1000
}

const ENQUEUE_TIMEOUT_MS = 3000
const FINISHED_STATES = new Set(["completed", "failed"])

let queues

function createQueue(name) {
  const queue = new Queue(name, {
    connection: createBullConnection(`queue:${name}`),
    prefix: QUEUE_PREFIX
  })
  queue.on("error", (error) => logger.debug({ err: error.message, queue: name }, "Ошибка очереди"))
  return queue
}

export function getQueues() {
  queues ??= {
    analysis: createQueue(ANALYSIS_QUEUE),
    llm: createQueue(LLM_QUEUE),
    maintenance: createQueue(MAINTENANCE_QUEUE)
  }
  return queues
}

export const QUEUE_STATES = ["waiting", "active", "delayed", "failed", "completed"]

export async function getQueueCounts() {
  const entries = await Promise.all(
    Object.entries(getQueues()).map(async ([name, queue]) => [
      name,
      await queue.getJobCounts(...QUEUE_STATES)
    ])
  )
  return Object.fromEntries(entries)
}

export function queueUnavailable() {
  return unavailable("QUEUE_UNAVAILABLE", "Очередь анализов недоступна, попробуйте позже")
}

export function isQueueAvailable() {
  return isRedisReady()
}

export function analysisJobId(analysis) {
  return `${analysis.prKey}@${analysis.headSha}`.replace(/[/#:]/g, "_")
}

async function withTimeout(task) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(queueUnavailable()), ENQUEUE_TIMEOUT_MS)
  })
  try {
    return await Promise.race([task(), timeout])
  } finally {
    clearTimeout(timer)
  }
}

async function releaseStaleJob(queue, jobId, analysisId) {
  const existing = await queue.getJob(jobId)
  if (!existing) {
    return null
  }
  const state = await existing.getState()
  const sameAnalysis = existing.data.analysisId === analysisId
  if (FINISHED_STATES.has(state) || (!sameAnalysis && state !== "active")) {
    await existing.remove()
    return null
  }
  return existing
}

export async function enqueueAnalysis(
  analysis,
  { requestId, delay, jobOptions, rerun = false } = {}
) {
  if (!isQueueAvailable()) {
    throw queueUnavailable()
  }
  const queue = getQueues().analysis
  const base = analysisJobId(analysis)
  const jobId = rerun ? `${base}~rerun-${Date.now()}` : base
  return withTimeout(async () => {
    const existing = rerun ? null : await releaseStaleJob(queue, jobId, analysis.id)
    if (existing) {
      return existing
    }
    return queue.add(
      "analyze-pr",
      { analysisId: analysis.id, requestId: requestId ?? null },
      { ...ANALYSIS_JOB_OPTIONS, ...jobOptions, jobId, delay }
    )
  })
}

export function llmJobId(analysis) {
  return `llm-${analysis.id}-${analysis.headSha}`
}

export async function enqueueLlm(analysis, { requestId } = {}) {
  if (!isQueueAvailable()) {
    throw queueUnavailable()
  }
  const queue = getQueues().llm
  const jobId = llmJobId(analysis)
  return withTimeout(async () => {
    const existing = await releaseStaleJob(queue, jobId, analysis.id)
    if (existing) {
      return existing
    }
    return queue.add(
      "llm-opinion",
      { analysisId: analysis.id, requestId: requestId ?? null },
      { ...LLM_JOB_OPTIONS, jobId }
    )
  })
}

export async function closeQueues() {
  if (!queues) {
    return
  }
  const current = Object.values(queues)
  queues = undefined
  await Promise.all(current.map((queue) => queue.close()))
}
