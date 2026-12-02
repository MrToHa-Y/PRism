import { randomUUID } from "node:crypto"
import jwt from "jsonwebtoken"
import { env } from "../config/env.js"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { listInstallationRepos } from "../integrations/github/app.js"
import { upsertFromInstallation } from "./repository.service.js"

export const INSTALL_AUDIENCE = "prism:install"
export const STATE_TTL = "10m"
const JWT_ALGORITHM = "HS256"

function repositoriesPage(query) {
  return `${env.APP_URL.replace(/\/$/, "")}/app/repositories?${new URLSearchParams(query)}`
}

export function signInstallState(userId) {
  return jwt.sign({ purpose: "install", nonce: randomUUID() }, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    subject: String(userId),
    audience: INSTALL_AUDIENCE,
    expiresIn: STATE_TTL
  })
}

export function verifyInstallState(state) {
  if (!state) {
    return null
  }
  try {
    const payload = jwt.verify(state, env.JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      audience: INSTALL_AUDIENCE
    })
    const userId = Number(payload.sub)
    if (payload.purpose !== "install" || !Number.isInteger(userId) || userId <= 0) {
      return null
    }
    return userId
  } catch {
    return null
  }
}

export function buildInstallUrl(user) {
  const state = signInstallState(user.id)
  const slug = encodeURIComponent(env.GITHUB_APP_SLUG ?? "prism")
  return { url: `https://github.com/apps/${slug}/installations/new?state=${state}` }
}

export async function handleCallback(
  { installation_id: installationId, setup_action: setupAction, state },
  { listRepos = listInstallationRepos, requestId } = {}
) {
  const userId = verifyInstallState(state)
  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
    : null
  if (!user) {
    return repositoriesPage({ install: "error", code: "INVALID_STATE" })
  }
  if (setupAction === "request") {
    return repositoriesPage({ install: "requested" })
  }
  if (!installationId) {
    return repositoriesPage({ install: "error", code: "NO_INSTALLATION" })
  }
  let repos = []
  try {
    repos = await listRepos(installationId)
  } catch (error) {
    logger.warn(
      { err: error.message, installationId, requestId },
      "Не удалось получить репозитории установки"
    )
  }
  await upsertFromInstallation(installationId, repos, user.id, { requestId, source: "callback" })
  await prisma.repository.updateMany({
    where: { installationId, addedById: null },
    data: { addedById: user.id }
  })
  const installed = await prisma.repository.count({ where: { installationId } })
  return repositoriesPage({ installed: String(installed) })
}
