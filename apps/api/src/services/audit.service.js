import { prisma } from "../config/prisma.js"

function toJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

export function record(
  { actorId = null, action, entity, entityId, before, after, requestId = null },
  tx = prisma
) {
  return tx.auditLog.create({
    data: {
      actorId,
      action,
      entity,
      entityId: String(entityId),
      before: toJson(before),
      after: toJson(after),
      requestId
    }
  })
}
