import { countWith } from "../analyzer/format.js"
import { prisma } from "../config/prisma.js"
import { getGithubClient } from "../integrations/github/client.js"
import { badRequest, conflict, forbidden, notFound } from "../utils/HttpError.js"
import { buildMeta, toSkipTake } from "../utils/pagination.js"
import { canManageRepository, repositoryScopeWhere } from "./access.service.js"
import { ANALYSIS_LIST_SELECT } from "./analysis.service.js"
import * as audit from "./audit.service.js"

const RECENT_ANALYSES = 10
const ANALYSIS_FORMS = ["анализ", "анализа", "анализов"]
const SETTINGS = ["reviewThreshold", "slopThreshold", "autoAnalyze", "checkRunEnabled"]

function withCount({ _count, ...repository }) {
  return { ...repository, analysesCount: _count.analyses }
}

const countInclude = { _count: { select: { analyses: true } } }

export async function listRepositories(user, { page, limit, q }) {
  const where = {
    AND: [repositoryScopeWhere(user), q ? { fullName: { contains: q, mode: "insensitive" } } : {}]
  }
  const [rows, total] = await Promise.all([
    prisma.repository.findMany({
      where,
      include: countInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...toSkipTake({ page, limit })
    }),
    prisma.repository.count({ where })
  ])
  return { data: rows.map(withCount), meta: buildMeta({ page, limit, total }) }
}

export async function findManageable(user, id) {
  const repository = await prisma.repository.findUnique({ where: { id }, include: countInclude })
  if (!repository) {
    throw notFound("NOT_FOUND", "Репозиторий не найден")
  }
  if (!canManageRepository(user, repository)) {
    throw forbidden("FORBIDDEN", "Нет доступа к этому репозиторию")
  }
  return repository
}

export async function createRepository(user, { fullName }, options = {}) {
  const existing = await prisma.repository.findFirst({
    where: { fullName: { equals: fullName, mode: "insensitive" } },
    select: { id: true }
  })
  if (existing) {
    throw conflict("CONFLICT", "Этот репозиторий уже добавлен", [
      { path: "fullName", message: "Репозиторий уже есть в PRism", repositoryId: existing.id }
    ])
  }
  const [owner, name] = fullName.split("/")
  const client = options.client ?? (await getGithubClient())
  const remote = await client.getRepo(owner, name)
  const repository = await prisma.repository.create({
    data: {
      fullName: remote.full_name ?? fullName,
      owner: remote.owner?.login ?? owner,
      name: remote.name ?? name,
      githubRepoId: remote.id ?? null,
      defaultBranch: remote.default_branch ?? null,
      addedById: user.id
    },
    include: countInclude
  })
  return withCount(repository)
}

export async function getRepository(user, id) {
  const repository = await findManageable(user, id)
  const recentAnalyses = await prisma.analysis.findMany({
    where: { repositoryId: id },
    select: ANALYSIS_LIST_SELECT,
    orderBy: { createdAt: "desc" },
    take: RECENT_ANALYSES
  })
  return { ...withCount(repository), recentAnalyses }
}

export async function updateRepository(user, id, body, { requestId } = {}) {
  const before = await findManageable(user, id)
  const review = body.reviewThreshold ?? before.reviewThreshold
  const slop = body.slopThreshold ?? before.slopThreshold
  if (review >= slop) {
    throw badRequest("VALIDATION_ERROR", "Порог REVIEW должен быть меньше порога SLOP", [
      { path: "reviewThreshold", message: `Сейчас REVIEW ${review}, SLOP ${slop}` }
    ])
  }
  const pick = (source) => Object.fromEntries(SETTINGS.map((key) => [key, source[key]]))
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.repository.update({ where: { id }, data: body, include: countInclude })
    await audit.record(
      {
        actorId: user.id,
        action: "repository.update",
        entity: "Repository",
        entityId: id,
        before: pick(before),
        after: pick(result),
        requestId
      },
      tx
    )
    return result
  })
  return withCount(updated)
}

export async function removeRepository(user, id, { requestId } = {}) {
  const repository = await prisma.repository.findUnique({ where: { id }, include: countInclude })
  if (!repository) {
    throw notFound("NOT_FOUND", "Репозиторий не найден")
  }
  if (repository._count.analyses > 0) {
    throw conflict(
      "REPOSITORY_HAS_ANALYSES",
      `У репозитория ${countWith(repository._count.analyses, ANALYSIS_FORMS)}: сначала удалите их`,
      [{ path: "id", message: "Есть связанные анализы", analyses: repository._count.analyses }]
    )
  }
  await prisma.$transaction(async (tx) => {
    await audit.record(
      {
        actorId: user.id,
        action: "repository.delete",
        entity: "Repository",
        entityId: id,
        before: { fullName: repository.fullName },
        requestId
      },
      tx
    )
    await tx.repository.delete({ where: { id } })
  })
}
