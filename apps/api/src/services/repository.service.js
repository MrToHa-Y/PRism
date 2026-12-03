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

const countInclude = { _count: { select: { analyses: { where: { isReference: false } } } } }

const HIDE_REFERENCE_ONLY = { NOT: { isDemo: true, analyses: { none: { isReference: false } } } }

export async function listRepositories(user, { page, limit, q }) {
  const where = {
    AND: [
      repositoryScopeWhere(user),
      HIDE_REFERENCE_ONLY,
      q ? { fullName: { contains: q, mode: "insensitive" } } : {}
    ]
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
  const repository = await prisma.$transaction(async (tx) => {
    const created = await tx.repository.create({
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
    await audit.record(
      {
        actorId: user.id,
        action: "repository.create",
        entity: "Repository",
        entityId: created.id,
        after: { fullName: created.fullName },
        requestId: options.requestId
      },
      tx
    )
    return created
  })
  return withCount(repository)
}

export async function getRepository(user, id) {
  const repository = await findManageable(user, id)
  const recentAnalyses = await prisma.analysis.findMany({
    where: { repositoryId: id, isReference: false },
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
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.repository.update({ where: { id }, data: body, include: countInclude })
    const diff = audit.changedFields(before, result, SETTINGS)
    if (diff.changed) {
      await audit.record(
        {
          actorId: user.id,
          action: "repository.update",
          entity: "Repository",
          entityId: id,
          before: diff.before,
          after: diff.after,
          requestId
        },
        tx
      )
    }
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

function normalizeInstallationRepo(repo) {
  const fullName = repo.full_name ?? `${repo.owner?.login}/${repo.name}`
  const [owner, name] = fullName.split("/")
  return {
    githubRepoId: repo.id ?? null,
    fullName,
    owner: repo.owner?.login ?? owner,
    name: repo.name ?? name,
    defaultBranch: repo.default_branch ?? null
  }
}

export function findForWebhook(githubRepoId, fullName) {
  const conditions = []
  if (githubRepoId) {
    conditions.push({ githubRepoId })
  }
  if (fullName) {
    conditions.push({ fullName: { equals: fullName, mode: "insensitive" } })
  }
  if (conditions.length === 0) {
    return null
  }
  return prisma.repository.findFirst({ where: { OR: conditions }, orderBy: { id: "asc" } })
}

async function upsertOne(tx, installationId, repo, userId) {
  const data = normalizeInstallationRepo(repo)
  const existing = await tx.repository.findFirst({
    where: {
      OR: [
        ...(data.githubRepoId ? [{ githubRepoId: data.githubRepoId }] : []),
        { fullName: { equals: data.fullName, mode: "insensitive" } }
      ]
    }
  })
  if (!existing) {
    return tx.repository.create({
      data: { ...data, installationId, addedById: userId ?? null }
    })
  }
  return tx.repository.update({
    where: { id: existing.id },
    data: {
      fullName: data.fullName,
      owner: data.owner,
      name: data.name,
      githubRepoId: data.githubRepoId ?? existing.githubRepoId,
      defaultBranch: data.defaultBranch ?? existing.defaultBranch,
      installationId,
      autoAnalyze: existing.installationId === installationId ? existing.autoAnalyze : true,
      addedById: existing.addedById ?? userId ?? null
    }
  })
}

export async function upsertFromInstallation(installationId, repos, userId = null, options = {}) {
  return prisma.$transaction(async (tx) => {
    const saved = []
    for (const repo of repos) {
      saved.push(await upsertOne(tx, installationId, repo, userId))
    }
    await audit.record(
      {
        actorId: userId,
        action: "github.installation",
        entity: "Repository",
        entityId: installationId,
        after: {
          installationId,
          source: options.source ?? "webhook",
          repositories: saved.map((repository) => repository.fullName)
        },
        requestId: options.requestId
      },
      tx
    )
    return saved
  })
}

export async function detachInstallation(installationId, githubRepoIds) {
  const where = { installationId }
  if (githubRepoIds) {
    where.githubRepoId = { in: githubRepoIds }
  }
  const { count } = await prisma.repository.updateMany({
    where,
    data: { installationId: null, autoAnalyze: false }
  })
  return count
}
