import { describe, expect, it, vi } from "vitest"
import { prisma } from "../../src/config/prisma.js"
import { processRetentionJob } from "../../src/queue/jobs/retention.job.js"
import { startInProcessScheduler } from "../../src/queue/scheduler.js"
import { addDays } from "../../src/utils/time.js"
import { createAnalysis, createRepository, createUser } from "../helpers/factories.js"

const NOW = new Date("2026-12-02T03:00:00.000Z")

async function token(user, data) {
  return prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: `hash-${Math.random()}`,
      familyId: "family",
      expiresAt: addDays(NOW, 30),
      ...data
    }
  })
}

describe("ретеншн", () => {
  it("удаляет старые анализы без решения и старые токены, остальное не трогает", async () => {
    const user = await createUser()
    const repository = await createRepository(user)
    const old = addDays(NOW, -200)
    const stale = await createAnalysis(user, repository, { createdAt: old })
    const decided = await createAnalysis(user, repository, {
      createdAt: old,
      decision: "CONFIRMED_SLOP"
    })
    const reference = await createAnalysis(user, repository, { createdAt: old, isReference: true })
    const fresh = await createAnalysis(user, repository, { createdAt: addDays(NOW, -10) })
    await token(user, { expiresAt: addDays(NOW, -8) })
    await token(user, { revokedAt: addDays(NOW, -9) })
    const recentRevoked = await token(user, { revokedAt: addDays(NOW, -2) })
    const active = await token(user, {})

    const result = await processRetentionJob({ now: NOW })

    expect(result).toEqual({ analysesDeleted: 1, tokensDeleted: 2 })
    const left = await prisma.analysis.findMany({ select: { id: true } })
    expect(left.map(({ id }) => id).sort((a, b) => a - b)).toEqual(
      [decided.id, reference.id, fresh.id].sort((a, b) => a - b)
    )
    expect(left.some(({ id }) => id === stale.id)).toBe(false)
    const tokens = await prisma.refreshToken.findMany({ select: { id: true } })
    expect(tokens.map(({ id }) => id).sort((a, b) => a - b)).toEqual([recentRevoked.id, active.id])
    const entry = await prisma.auditLog.findFirst({ where: { action: "system.retention" } })
    expect(entry).toMatchObject({ actorId: null, entity: "System", entityId: "retention" })
    expect(entry.after).toMatchObject({ analysesDeleted: 1, tokensDeleted: 2, retentionDays: 180 })
  })

  it("без очереди ретеншн запускается таймером в процессе API", async () => {
    vi.useFakeTimers()
    try {
      const user = await createUser()
      const repository = await createRepository(user)
      await createAnalysis(user, repository, { createdAt: addDays(new Date(), -400) })
      const stop = startInProcessScheduler({ intervalMs: 1000 })
      await vi.advanceTimersByTimeAsync(1000)
      stop()
    } finally {
      vi.useRealTimers()
    }
    await expect.poll(() => prisma.analysis.count()).toBe(0)
  })
})
