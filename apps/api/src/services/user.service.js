import { prisma } from "../config/prisma.js"
import { conflict, notFound } from "../utils/HttpError.js"
import { buildMeta, toSkipTake } from "../utils/pagination.js"
import { publicUserSelect } from "../utils/publicUser.js"

function usersWhere({ q, role }) {
  const where = {}
  if (role) {
    where.role = role
  }
  if (q) {
    where.OR = [
      { email: { contains: q, mode: "insensitive" } },
      { name: { contains: q, mode: "insensitive" } }
    ]
  }
  return where
}

export async function listUsers({ page, limit, q, role }) {
  const where = usersWhere({ q, role })
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: { ...publicUserSelect, _count: { select: { analyses: true } } },
      orderBy: { id: "asc" },
      ...toSkipTake({ page, limit })
    }),
    prisma.user.count({ where })
  ])
  const data = rows.map(({ _count, ...user }) => ({ ...user, analysesCount: _count.analyses }))
  return { data, meta: buildMeta({ page, limit, total }) }
}

export async function updateRole(actor, userId, role) {
  if (actor.id === userId) {
    throw conflict("CANNOT_CHANGE_OWN_ROLE", "Нельзя изменить собственную роль")
  }
  try {
    return await prisma.user.update({
      where: { id: userId },
      data: { role },
      select: publicUserSelect
    })
  } catch (error) {
    if (error.code === "P2025") {
      throw notFound("NOT_FOUND", "Пользователь не найден")
    }
    throw error
  }
}

export async function updateProfile(userId, { name }) {
  return prisma.user.update({ where: { id: userId }, data: { name }, select: publicUserSelect })
}
