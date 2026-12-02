import bcrypt from "bcryptjs"
import { prisma } from "../../src/config/prisma.js"

export const DEFAULT_PASSWORD = "Password123"

let counter = 0

export async function createUser(overrides = {}) {
  counter += 1
  const { password = DEFAULT_PASSWORD, ...data } = overrides
  const user = await prisma.user.create({
    data: {
      email: `user${counter}@test.local`,
      name: `Test User ${counter}`,
      role: "USER",
      passwordHash: await bcrypt.hash(password, 4),
      ...data
    }
  })
  return { ...user, password }
}

export function createAdmin(overrides = {}) {
  return createUser({ role: "ADMIN", name: `Test Admin ${counter + 1}`, ...overrides })
}

export async function createRepository(user, overrides = {}) {
  counter += 1
  const name = overrides.name ?? `repo-${counter}`
  const owner = overrides.owner ?? "openfield"
  return prisma.repository.create({
    data: { fullName: `${owner}/${name}`, owner, name, addedById: user?.id ?? null, ...overrides }
  })
}

export async function createAnalysis(user, repository, overrides = {}) {
  counter += 1
  const prNumber = overrides.prNumber ?? counter
  return prisma.analysis.create({
    data: {
      repositoryId: repository.id,
      createdById: user?.id ?? null,
      prNumber,
      prUrl: `https://github.com/${repository.fullName}/pull/${prNumber}`,
      prKey: `${repository.fullName}#${prNumber}`,
      title: `Test PR ${prNumber}`,
      authorLogin: "test-author",
      headSha: `sha${counter}`,
      ...overrides
    }
  })
}
