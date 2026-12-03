import { prisma } from "../config/prisma.js"
import { forbidden, notFound } from "../utils/HttpError.js"

export function isAdmin(user) {
  return user?.role === "ADMIN"
}

export function canAccessAnalysis(user, analysis) {
  return (
    isAdmin(user) || analysis.createdById === user.id || analysis.repository?.addedById === user.id
  )
}

export function analysisScopeWhere(user) {
  if (isAdmin(user)) {
    return { isReference: false }
  }
  return {
    isReference: false,
    OR: [{ createdById: user.id }, { repository: { addedById: user.id } }]
  }
}

export function canManageRepository(user, repository) {
  return isAdmin(user) || repository.addedById === user.id
}

export function repositoryScopeWhere(user) {
  return isAdmin(user) ? {} : { addedById: user.id }
}

export async function assertAnalysisAccess(user, id) {
  const analysis = await prisma.analysis.findUnique({
    where: { id },
    include: { repository: { select: { id: true, addedById: true } } }
  })
  if (!analysis) {
    throw notFound("NOT_FOUND", "Анализ не найден")
  }
  if (!canAccessAnalysis(user, analysis)) {
    throw forbidden("FORBIDDEN", "Нет доступа к этому анализу")
  }
  return analysis
}

export async function analysisAudience(analysis) {
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } })
  const ids = [analysis.createdById, analysis.repository?.addedById, ...admins.map(({ id }) => id)]
  return [...new Set(ids.filter((id) => id != null))]
}
