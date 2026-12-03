import { describe, expect, it } from "vitest"
import {
  analysisScopeWhere,
  assertAnalysisAccess,
  canAccessAnalysis,
  canManageRepository,
  isAdmin,
  repositoryScopeWhere
} from "../../src/services/access.service.js"
import { createAdmin, createAnalysis, createRepository, createUser } from "../helpers/factories.js"

const admin = { id: 1, role: "ADMIN" }
const owner = { id: 2, role: "USER" }
const stranger = { id: 3, role: "USER" }

describe("access.service: чистые проверки", () => {
  it("isAdmin", () => {
    expect(isAdmin(admin)).toBe(true)
    expect(isAdmin(owner)).toBe(false)
    expect(isAdmin(undefined)).toBe(false)
  })

  it("доступ к анализу: admin, автор запуска или владелец репозитория", () => {
    const manual = { createdById: 2, repository: { addedById: 9 } }
    const webhook = { createdById: null, repository: { addedById: 2 } }
    expect(canAccessAnalysis(admin, manual)).toBe(true)
    expect(canAccessAnalysis(owner, manual)).toBe(true)
    expect(canAccessAnalysis(owner, webhook)).toBe(true)
    expect(canAccessAnalysis(stranger, manual)).toBe(false)
    expect(canAccessAnalysis(stranger, { createdById: null })).toBe(false)
  })

  it("области видимости для списков", () => {
    expect(analysisScopeWhere(admin)).toEqual({ isReference: false })
    expect(analysisScopeWhere(owner)).toEqual({
      isReference: false,
      OR: [{ createdById: 2 }, { repository: { addedById: 2 } }]
    })
    expect(repositoryScopeWhere(admin)).toEqual({})
    expect(repositoryScopeWhere(owner)).toEqual({ addedById: 2 })
  })

  it("управление репозиторием", () => {
    expect(canManageRepository(admin, { addedById: 5 })).toBe(true)
    expect(canManageRepository(owner, { addedById: 2 })).toBe(true)
    expect(canManageRepository(stranger, { addedById: 2 })).toBe(false)
  })
})

describe("assertAnalysisAccess", () => {
  it("возвращает анализ владельцу и админу, чужому — 403, несуществующий — 404", async () => {
    const ownerUser = await createUser()
    const strangerUser = await createUser()
    const adminUser = await createAdmin()
    const repository = await createRepository(ownerUser)
    const analysis = await createAnalysis(null, repository)

    await expect(assertAnalysisAccess(ownerUser, analysis.id)).resolves.toMatchObject({
      id: analysis.id
    })
    await expect(assertAnalysisAccess(adminUser, analysis.id)).resolves.toMatchObject({
      id: analysis.id
    })
    await expect(assertAnalysisAccess(strangerUser, analysis.id)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN"
    })
    await expect(assertAnalysisAccess(ownerUser, 9999)).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND"
    })
  })
})
