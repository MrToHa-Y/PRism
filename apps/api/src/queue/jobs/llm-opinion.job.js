import { logger } from "../../config/logger.js"
import { prisma } from "../../config/prisma.js"
import { publishCheckRun } from "../../services/checkrun.service.js"
import { requestLlmOpinion } from "../../services/llm.service.js"

export function createLlmProcessor({ provider, client, requestOpinion = requestLlmOpinion } = {}) {
  return async function processLlmJob(job) {
    const { analysisId, requestId } = job.data
    try {
      const options = { client, requestId }
      if (provider !== undefined) {
        options.provider = provider
      }
      const analysis = await requestOpinion(analysisId, options)
      await publishCheckRun(analysisId)
      return { analysisId, llmStatus: analysis?.llmStatus ?? null }
    } catch (error) {
      const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1)
      if (lastAttempt) {
        await prisma.analysis
          .update({ where: { id: analysisId }, data: { llmStatus: "FAILED" } })
          .catch(() => {})
      }
      logger.warn(
        { analysisId, requestId, jobId: job.id, err: error.message, lastAttempt },
        "Задача второго мнения LLM завершилась ошибкой"
      )
      throw error
    }
  }
}

export const processLlmJob = createLlmProcessor()
