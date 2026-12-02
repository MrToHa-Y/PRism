import { prisma } from "../config/prisma.js"
import { buildMeta, toSkipTake } from "../utils/pagination.js"
import { publicUserSelect } from "../utils/publicUser.js"

function toJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

function sameValue(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

export function changedFields(before, after, keys) {
  const changed = keys.filter((key) => !sameValue(before[key], after[key]))
  return {
    before: Object.fromEntries(changed.map((key) => [key, before[key] ?? null])),
    after: Object.fromEntries(changed.map((key) => [key, after[key] ?? null])),
    changed: changed.length > 0
  }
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

function auditWhere({ actorId, action, entity, from, to }) {
  const where = {}
  if (actorId) {
    where.actorId = actorId
  }
  if (action) {
    where.action = action
  }
  if (entity) {
    where.entity = entity
  }
  if (from || to) {
    where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) }
  }
  return where
}

export async function listAudit(query) {
  const where = auditWhere(query)
  const [data, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { actor: { select: publicUserSelect } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...toSkipTake(query)
    }),
    prisma.auditLog.count({ where })
  ])
  return { data, meta: buildMeta({ page: query.page, limit: query.limit, total }) }
}
