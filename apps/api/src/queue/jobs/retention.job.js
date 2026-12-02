import { env } from "../../config/env.js"
import { logger } from "../../config/logger.js"
import { prisma } from "../../config/prisma.js"
import * as audit from "../../services/audit.service.js"
import { addDays } from "../../utils/time.js"

export const REVOKED_TOKENS_GRACE_DAYS = 7

export async function processRetentionJob({ now = new Date() } = {}) {
  const analysesBefore = addDays(now, -env.RETENTION_DAYS)
  const tokensBefore = addDays(now, -REVOKED_TOKENS_GRACE_DAYS)
  const [analyses, tokens] = await prisma.$transaction([
    prisma.analysis.deleteMany({
      where: { decision: "PENDING", isReference: false, createdAt: { lt: analysesBefore } }
    }),
    prisma.refreshToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: tokensBefore } }, { revokedAt: { lt: tokensBefore } }] }
    })
  ])
  const result = { analysesDeleted: analyses.count, tokensDeleted: tokens.count }
  await audit.record({
    actorId: null,
    action: "system.retention",
    entity: "System",
    entityId: "retention",
    after: { ...result, retentionDays: env.RETENTION_DAYS }
  })
  logger.info(result, "Ретеншн выполнен")
  return result
}
