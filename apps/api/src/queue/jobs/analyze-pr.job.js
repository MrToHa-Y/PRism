import { DelayedError, UnrecoverableError } from "bullmq"
import { logger } from "../../config/logger.js"
import { prisma } from "../../config/prisma.js"
import { markFailed, runAnalysisPipeline } from "../../services/analysis-runner.service.js"
import { HttpError } from "../../utils/HttpError.js"

export const RATE_LIMIT_MARGIN_MS = 5000

export function isRetryable(error) {
  return !(error instanceof HttpError) || error.status >= 500
}

function rateLimitResetAt(error) {
  if (!(error instanceof HttpError) || error.code !== "GITHUB_RATE_LIMITED") {
    return null
  }
  const resetAt = Date.parse(error.details?.resetAt ?? "")
  return Number.isFinite(resetAt) ? resetAt : null
}

async function backToQueue(job, analysisId) {
  await prisma.analysis.update({
    where: { id: analysisId },
    data: { status: "QUEUED", stage: "QUEUED" }
  })
  await job.updateProgress({ analysisId, stage: "QUEUED" })
}

export function createAnalyzeProcessor({ client } = {}) {
  return async function processAnalyzeJob(job, token) {
    const { analysisId, requestId } = job.data
    const log = logger.child({ requestId, analysisId, jobId: job.id })
    try {
      await runAnalysisPipeline(analysisId, {
        client,
        requestId,
        markOnError: false,
        deferLlm: true,
        recordMetrics: false,
        onStage: (stage) => job.updateProgress({ analysisId, stage })
      })
    } catch (error) {
      const resetAt = rateLimitResetAt(error)
      if (resetAt) {
        await backToQueue(job, analysisId)
        await job.moveToDelayed(resetAt + RATE_LIMIT_MARGIN_MS, token)
        log.warn(
          { resetAt: new Date(resetAt).toISOString() },
          "Лимит GitHub исчерпан, анализ отложен"
        )
        throw new DelayedError()
      }
      const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1)
      if (!isRetryable(error) || lastAttempt) {
        await markFailed(analysisId, error)
        log.warn({ err: error.message, code: error.code }, "Анализ завершился ошибкой")
        throw isRetryable(error) ? error : new UnrecoverableError(error.message)
      }
      await backToQueue(job, analysisId)
      log.warn({ err: error.message, attempt: job.attemptsMade + 1 }, "Анализ будет повторён")
      throw error
    }
    log.info("Анализ завершён")
    return { analysisId }
  }
}

export const processAnalyzeJob = createAnalyzeProcessor()
