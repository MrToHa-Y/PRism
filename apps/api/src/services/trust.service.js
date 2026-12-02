import { prisma } from "../config/prisma.js"
import { publicUserSelect } from "../utils/publicUser.js"
import { buildMeta, toSkipTake } from "../utils/pagination.js"
import { conflict, notFound } from "../utils/HttpError.js"
import * as audit from "./audit.service.js"

const include = { createdBy: { select: publicUserSelect } }

const snapshot = (entry) => ({ login: entry.login, status: entry.status, reason: entry.reason })

function normalizeLogin(login) {
  return login.trim().toLowerCase()
}

export async function listTrust({ page, limit, status }) {
  const where = status ? { status } : {}
  const [data, total] = await Promise.all([
    prisma.trustEntry.findMany({
      where,
      include,
      orderBy: { createdAt: "desc" },
      ...toSkipTake({ page, limit })
    }),
    prisma.trustEntry.count({ where })
  ])
  return { data, meta: buildMeta({ page, limit, total }) }
}

async function findEntry(id) {
  const entry = await prisma.trustEntry.findUnique({ where: { id }, include })
  if (!entry) {
    throw notFound("NOT_FOUND", "Запись доверия не найдена")
  }
  return entry
}

export async function createTrust(user, { login, status, reason }, { requestId } = {}) {
  const normalized = normalizeLogin(login)
  const existing = await prisma.trustEntry.findUnique({ where: { login: normalized } })
  if (existing) {
    throw conflict("TRUST_EXISTS", `Для ${normalized} уже есть запись доверия`, [
      { path: "login", message: "Логин уже в списке", trustId: existing.id }
    ])
  }
  return prisma.$transaction(async (tx) => {
    const entry = await tx.trustEntry.create({
      data: { login: normalized, status, reason, createdById: user.id },
      include
    })
    await audit.record(
      {
        actorId: user.id,
        action: "trust.create",
        entity: "TrustEntry",
        entityId: entry.id,
        after: snapshot(entry),
        requestId
      },
      tx
    )
    return entry
  })
}

export async function updateTrust(user, id, body, { requestId } = {}) {
  const before = await findEntry(id)
  return prisma.$transaction(async (tx) => {
    const entry = await tx.trustEntry.update({ where: { id }, data: body, include })
    const diff = audit.changedFields(snapshot(before), snapshot(entry), Object.keys(body))
    if (diff.changed) {
      await audit.record(
        {
          actorId: user.id,
          action: "trust.update",
          entity: "TrustEntry",
          entityId: id,
          before: diff.before,
          after: diff.after,
          requestId
        },
        tx
      )
    }
    return entry
  })
}

export async function removeTrust(user, id, { requestId } = {}) {
  const before = await findEntry(id)
  await prisma.$transaction(async (tx) => {
    await tx.trustEntry.delete({ where: { id } })
    await audit.record(
      {
        actorId: user.id,
        action: "trust.delete",
        entity: "TrustEntry",
        entityId: id,
        before: snapshot(before),
        requestId
      },
      tx
    )
  })
}

export async function getTrustStatus(login) {
  if (!login) {
    return null
  }
  const entry = await prisma.trustEntry.findUnique({ where: { login: normalizeLogin(login) } })
  return entry ? { status: entry.status, reason: entry.reason } : null
}
