import { ROLES } from "@prism/shared"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import { env } from "../config/env.js"
import { flags } from "../config/flags.js"
import { prisma } from "../config/prisma.js"
import { badRequest, conflict, notFound, unauthorized } from "../utils/HttpError.js"
import { publicUserSelect } from "../utils/publicUser.js"
import { parseDuration } from "../utils/time.js"
import * as audit from "./audit.service.js"
import { issueRefreshToken, revokeAllForUser } from "./token.service.js"

const JWT_ALGORITHM = "HS256"
export const ACCESS_AUDIENCE = "prism:access"
const INVALID_CREDENTIALS = "Неверный email или пароль"

const dummyHash = bcrypt.hash("prism-timing-equalizer", env.BCRYPT_COST)

export function accessTokenTtl() {
  return parseDuration(flags.authRefresh ? env.ACCESS_TOKEN_TTL : env.ACCESS_TOKEN_TTL_NO_REFRESH)
}

export function signAccessToken(user) {
  const expiresIn = accessTokenTtl()
  const accessToken = jwt.sign({ role: user.role }, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    subject: String(user.id),
    audience: ACCESS_AUDIENCE,
    expiresIn
  })
  return { accessToken, expiresIn }
}

export function verifyAccessToken(token) {
  let payload
  try {
    payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      audience: ACCESS_AUDIENCE
    })
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      throw unauthorized("TOKEN_EXPIRED", "Срок действия токена истёк")
    }
    throw unauthorized()
  }
  const id = Number(payload.sub)
  if (!Number.isInteger(id) || id <= 0 || !ROLES.includes(payload.role)) {
    throw unauthorized()
  }
  return { id, role: payload.role }
}

export async function register({ email, name, password }) {
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_COST)
  try {
    return await prisma.user.create({
      data: { email, name, passwordHash, role: "USER" },
      select: publicUserSelect
    })
  } catch (error) {
    if (error.code === "P2002") {
      throw conflict("EMAIL_TAKEN", "Этот email уже зарегистрирован", [
        { path: "email", message: "Email уже занят" }
      ])
    }
    throw error
  }
}

async function startSession(user, meta) {
  const access = signAccessToken(user)
  if (!flags.authRefresh) {
    return { user, ...access }
  }
  const { token, record } = await issueRefreshToken(user.id, meta)
  return { user, ...access, refresh: { token, expiresAt: record.expiresAt } }
}

export async function login({ email, password }, meta = {}) {
  const found = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true }
  })
  const valid = await bcrypt.compare(password, found?.passwordHash ?? (await dummyHash))
  if (!found || !valid) {
    throw unauthorized("INVALID_CREDENTIALS", INVALID_CREDENTIALS)
  }
  const user = await prisma.user.update({
    where: { id: found.id },
    data: { lastLoginAt: new Date() },
    select: publicUserSelect
  })
  return startSession(user, meta)
}

export async function getMe(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect })
  if (!user) {
    throw unauthorized()
  }
  return user
}

export async function changePassword(
  userId,
  { currentPassword, newPassword },
  { currentFamilyId = null, requestId } = {}
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true }
  })
  if (!user) {
    throw unauthorized()
  }
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw badRequest("INVALID_CREDENTIALS", "Текущий пароль указан неверно", [
      { path: "currentPassword", message: "Текущий пароль указан неверно" }
    ])
  }
  const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_COST)
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash } })
    const { count } = await revokeAllForUser(userId, currentFamilyId, tx)
    await audit.record(
      {
        actorId: userId,
        action: "auth.password_change",
        entity: "User",
        entityId: userId,
        after: { revokedSessions: count, keptCurrent: Boolean(currentFamilyId) },
        requestId
      },
      tx
    )
  })
}

export async function logoutAll(userId, { requestId } = {}) {
  await prisma.$transaction(async (tx) => {
    const { count } = await revokeAllForUser(userId, null, tx)
    await audit.record(
      {
        actorId: userId,
        action: "auth.logout_all",
        entity: "User",
        entityId: userId,
        after: { revokedSessions: count },
        requestId
      },
      tx
    )
  })
}

export async function refreshSession(rotated) {
  const user = await prisma.user.findUnique({
    where: { id: rotated.userId },
    select: publicUserSelect
  })
  if (!user) {
    throw unauthorized("TOKEN_INVALID", "Сессия недействительна, войдите заново")
  }
  return {
    user,
    ...signAccessToken(user),
    refresh: { token: rotated.token, expiresAt: rotated.record.expiresAt }
  }
}

export const DEMO_EMAIL = "maintainer@prism.local"

export async function demoLogin(meta = {}) {
  const found = await prisma.user.findUnique({ where: { email: DEMO_EMAIL }, select: { id: true } })
  if (!found) {
    throw notFound("NOT_FOUND", "Демо-аккаунт не найден: выполните npx prisma db seed")
  }
  const user = await prisma.user.update({
    where: { id: found.id },
    data: { lastLoginAt: new Date() },
    select: publicUserSelect
  })
  return startSession(user, meta)
}
