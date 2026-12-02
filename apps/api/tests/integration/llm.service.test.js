import { describe, expect, it } from "vitest"
import { prisma } from "../../src/config/prisma.js"
import { createFixturesClient } from "../../src/integrations/github/fixtures-client.js"
import { runAnalysisPipeline } from "../../src/services/analysis-runner.service.js"
import { requestLlmOpinion } from "../../src/services/llm.service.js"
import { createAnalysis, createRepository, createUser } from "../helpers/factories.js"

const client = createFixturesClient()

async function pendingAnalysis(number = 427) {
  const user = await createUser()
  const repository = await createRepository(user, {
    fullName: "openfield/tinyparse",
    owner: "openfield",
    name: "tinyparse"
  })
  const pull = await client.getPull("openfield", "tinyparse", number)
  return createAnalysis(user, repository, {
    prNumber: number,
    prKey: `openfield/tinyparse#${number}`,
    headSha: pull.head.sha,
    authorLogin: pull.user.login
  })
}

const provider = (complete) => ({ name: "stub", model: "stub-model", complete })

describe("мнение LLM", () => {
  it("ответ не по схеме → llmStatus FAILED, скор правил сохраняется", async () => {
    const analysis = await pendingAnalysis()
    const done = await runAnalysisPipeline(analysis.id, {
      client,
      llmProvider: provider(async () => "я не JSON")
    })
    expect(done).toMatchObject({ status: "DONE", llmStatus: "FAILED", score: 73 })
    const llmSignals = await prisma.analysisSignal.count({
      where: { analysisId: analysis.id, rule: { category: "llm" } }
    })
    expect(llmSignals).toBe(0)
  })

  it("исключение провайдера → FAILED, анализ не падает", async () => {
    const analysis = await pendingAnalysis()
    const done = await runAnalysisPipeline(analysis.id, {
      client,
      llmProvider: provider(async () => {
        throw new Error("timeout")
      })
    })
    expect(done).toMatchObject({ status: "DONE", llmStatus: "FAILED" })
  })

  it("мнение только повышает скор и записывает провайдера", async () => {
    const analysis = await pendingAnalysis()
    const opinion = {
      claimsMatchDiff: false,
      confidence: 0.33,
      reasons: ["описан фикс, которого нет"]
    }
    const done = await runAnalysisPipeline(analysis.id, {
      client,
      llmProvider: provider(async () => JSON.stringify(opinion))
    })
    expect(done).toMatchObject({ score: 78, llmStatus: "DONE" })
    expect(done.llmOpinion).toMatchObject({ ...opinion, provider: "stub", model: "stub-model" })
    const agreeing = { claimsMatchDiff: true, confidence: 0.9, reasons: ["совпадает"] }
    const again = await requestLlmOpinion(analysis.id, {
      provider: provider(async () => JSON.stringify(agreeing))
    })
    expect(again.score).toBe(78)
  })

  it("правило LLM выключено → мнение сохраняется без сигнала", async () => {
    await prisma.rule.update({ where: { code: "LLM_DESC_MISMATCH" }, data: { enabled: false } })
    const analysis = await pendingAnalysis()
    const opinion = { claimsMatchDiff: false, confidence: 0.33, reasons: ["нет"] }
    const done = await requestLlmOpinion(analysis.id, {
      provider: provider(async () => JSON.stringify(opinion))
    })
    expect(done.llmStatus).toBe("DONE")
    expect(await prisma.analysisSignal.count({ where: { analysisId: analysis.id } })).toBe(0)
  })

  it("без провайдера → DISABLED", async () => {
    const analysis = await pendingAnalysis()
    const done = await requestLlmOpinion(analysis.id, { provider: null })
    expect(done.llmStatus).toBe("DISABLED")
  })

  it("ошибка GitHub → анализ FAILED с кодом и сообщением", async () => {
    const analysis = await pendingAnalysis()
    await prisma.analysis.update({ where: { id: analysis.id }, data: { prNumber: 999 } })
    const failed = await runAnalysisPipeline(analysis.id, { client })
    expect(failed).toMatchObject({ status: "FAILED", stage: "FAILED", errorCode: "PR_NOT_FOUND" })
    await expect(runAnalysisPipeline(analysis.id, { client, throwOnError: true })).rejects.toThrow()
  })
})
