import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import {
  buildCheckRunPayload,
  CHECK_CONCLUSION,
  publishCheckRun
} from "../../src/services/checkrun.service.js"
import { createAnalysis, createRepository, createUser } from "../helpers/factories.js"

function fakeOctokit({ fail = false } = {}) {
  const create = vi.fn(async () => {
    if (fail) {
      throw Object.assign(new Error("Resource not accessible by integration"), { status: 403 })
    }
    return { data: { id: 987654321 } }
  })
  const update = vi.fn(async ({ check_run_id: id }) => ({ data: { id } }))
  return { rest: { checks: { create, update } } }
}

async function doneAnalysis(repositoryOverrides = {}) {
  const user = await createUser()
  const repository = await createRepository(user, {
    owner: "openfield",
    name: "tinyparse",
    installationId: 58123401,
    checkRunEnabled: true,
    ...repositoryOverrides
  })
  const analysis = await createAnalysis(user, repository, {
    status: "DONE",
    stage: "DONE",
    score: 66,
    verdict: "SLOP",
    headSha: "8da1272bcfe6c257bb0db1773dcfc7884ee92c32"
  })
  const rules = await prisma.rule.findMany({ orderBy: { id: "asc" }, take: 4 })
  await prisma.analysisSignal.createMany({
    data: rules.map((rule, index) => ({
      analysisId: analysis.id,
      ruleId: rule.id,
      strength: 1,
      points: [5, 18, 12, 9][index],
      evidence: `Доказательство ${rule.code}`
    }))
  })
  return { analysis, rules }
}

beforeEach(() => {
  flags.checkRuns = true
})

afterEach(() => {
  flags.checkRuns = false
})

describe("buildCheckRunPayload", () => {
  it("всегда neutral, заголовок со скором, три главных сигнала, ссылки на отчёт и каталог", async () => {
    const { analysis, rules } = await doneAnalysis()
    const full = await prisma.analysis.findUnique({
      where: { id: analysis.id },
      include: { signals: { include: { rule: true } } }
    })
    const payload = buildCheckRunPayload(full)
    expect(payload).toMatchObject({
      name: "PRism",
      head_sha: analysis.headSha,
      status: "completed",
      conclusion: "neutral",
      details_url: `http://localhost:5173/app/analyses/${analysis.id}`,
      external_id: String(analysis.id),
      output: { title: "PRism: SLOP · 66/100" }
    })
    const summary = payload.output.summary
    expect(summary).toContain(`**${rules[1].code}** · +18`)
    expect(summary.indexOf(rules[1].code)).toBeLessThan(summary.indexOf(rules[2].code))
    expect(summary).not.toContain(rules[0].code)
    expect(summary).toContain("http://localhost:5173/rules")
    expect(summary).toContain("ничего не блокирует")
    expect(CHECK_CONCLUSION).toBe("neutral")
    expect(JSON.stringify(payload)).not.toMatch(/failure|action_required/)
  })

  it("без сигналов — честная строка «ни одно правило не сработало»", () => {
    const payload = buildCheckRunPayload({
      id: 1,
      headSha: "abc",
      score: 0,
      verdict: "CLEAN",
      signals: []
    })
    expect(payload.output.summary).toContain("Ни одно правило не сработало")
    expect(payload.conclusion).toBe("neutral")
  })
})

describe("publishCheckRun", () => {
  it("создаёт Check Run, сохраняет id; повторный вызов обновляет тот же", async () => {
    const { analysis } = await doneAnalysis()
    const octokit = fakeOctokit()
    const getOctokit = vi.fn(async () => octokit)
    expect(await publishCheckRun(analysis.id, { getOctokit })).toBe("987654321")
    expect(getOctokit).toHaveBeenCalledWith(58123401)
    const created = octokit.rest.checks.create.mock.calls[0][0]
    expect(created).toMatchObject({
      owner: "openfield",
      repo: "tinyparse",
      head_sha: analysis.headSha,
      conclusion: "neutral"
    })
    expect((await prisma.analysis.findUnique({ where: { id: analysis.id } })).checkRunId).toBe(
      "987654321"
    )

    expect(await publishCheckRun(analysis.id, { getOctokit })).toBe("987654321")
    expect(octokit.rest.checks.create).toHaveBeenCalledTimes(1)
    const updated = octokit.rest.checks.update.mock.calls[0][0]
    expect(updated).toMatchObject({ check_run_id: 987654321, conclusion: "neutral" })
    expect(updated).not.toHaveProperty("head_sha")
  })

  it("флаг CHECK_RUNS выключен, Check Run выключен в репозитории или нет установки → null без запросов", async () => {
    const getOctokit = vi.fn(async () => fakeOctokit())
    const enabled = await doneAnalysis()
    flags.checkRuns = false
    expect(await publishCheckRun(enabled.analysis.id, { getOctokit })).toBeNull()
    flags.checkRuns = true
    const disabled = await doneAnalysis({ name: "kvcache", checkRunEnabled: false })
    expect(await publishCheckRun(disabled.analysis.id, { getOctokit })).toBeNull()
    const noInstall = await doneAnalysis({ name: "other", installationId: null })
    expect(await publishCheckRun(noInstall.analysis.id, { getOctokit })).toBeNull()
    expect(getOctokit).not.toHaveBeenCalled()
  })

  it("анализ не завершён или не найден → null", async () => {
    const { analysis } = await doneAnalysis()
    await prisma.analysis.update({ where: { id: analysis.id }, data: { status: "FAILED" } })
    const getOctokit = vi.fn(async () => fakeOctokit())
    expect(await publishCheckRun(analysis.id, { getOctokit })).toBeNull()
    expect(await publishCheckRun(999999, { getOctokit })).toBeNull()
  })

  it("App не настроен (нет octokit) → null", async () => {
    const { analysis } = await doneAnalysis()
    expect(await publishCheckRun(analysis.id, { getOctokit: async () => null })).toBeNull()
  })

  it("ошибка GitHub логируется и не бросается, анализ не меняется", async () => {
    const { analysis } = await doneAnalysis()
    const octokit = fakeOctokit({ fail: true })
    expect(await publishCheckRun(analysis.id, { getOctokit: async () => octokit })).toBeNull()
    const after = await prisma.analysis.findUnique({ where: { id: analysis.id } })
    expect(after).toMatchObject({ status: "DONE", checkRunId: null, score: 66 })
  })
})
