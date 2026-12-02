import { env } from "../../config/env.js"
import { logger } from "../../config/logger.js"
import { prisma } from "../../config/prisma.js"
import * as audit from "../../services/audit.service.js"
import { purgeExpired } from "../../services/token.service.js"
import { addDays } from "../../utils/time.js"

export async function processRetentionJob({ now = new Date() } = {}) {
  const analysesBefore = addDays(now, -env.RETENTION_DAYS)
  const result = await prisma.$transaction(async (tx) => {
    const analyses = await tx.analysis.deleteMany({
      where: { decision: "PENDING", isReference: false, createdAt: { lt: analysesBefore } }
    })
    const counts = {
      analysesDeleted: analyses.count,
      tokensDeleted: await purgeExpired({ now }, tx)
    }
    await audit.record(
      {
        actorId: null,
        action: "system.retention",
        entity: "System",
        entityId: "retention",
        after: { ...counts, retentionDays: env.RETENTION_DAYS }
      },
      tx
    )
    return counts
  })
  logger.info(result, "Ретеншн выполнен")
  return result
}
