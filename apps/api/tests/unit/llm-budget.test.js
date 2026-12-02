import { beforeEach, describe, expect, it } from "vitest"
import {
  cacheOpinion,
  getCachedOpinion,
  getUsage,
  MEMORY_OPINIONS,
  opinionKey,
  resetLlmMemory,
  tryConsume,
  usageKey
} from "../../src/integrations/llm/budget.js"

const DAY = new Date("2026-12-03T10:00:00Z")
const NEXT_DAY = new Date("2026-12-04T00:00:01Z")
const opinion = { claimsMatchDiff: false, confidence: 0.4, reasons: ["нет"] }

beforeEach(() => resetLlmMemory())

describe("бюджет LLM без Redis", () => {
  it("ключи по дате UTC и по коммиту с моделью", () => {
    expect(usageKey(DAY)).toBe("llm:usage:2026-12-03")
    expect(opinionKey("abc", "gemini-flash-latest")).toBe("llm:opinion:abc:gemini-flash-latest")
  })

  it("лимит 0 — ни одного запроса", async () => {
    expect(await tryConsume({ limit: 0, now: DAY })).toBe(false)
    expect(await getUsage({ limit: 0, now: DAY })).toEqual({ today: 0, limit: 0 })
  })

  it("расходует ровно limit запросов в сутки, затем отказ; новые сутки — снова можно", async () => {
    const results = []
    for (let index = 0; index < 5; index += 1) {
      results.push(await tryConsume({ limit: 3, now: DAY }))
    }
    expect(results).toEqual([true, true, true, false, false])
    expect(await getUsage({ limit: 3, now: DAY })).toEqual({ today: 3, limit: 3 })
    expect(await tryConsume({ limit: 3, now: NEXT_DAY })).toBe(true)
    expect(await getUsage({ limit: 3, now: NEXT_DAY })).toEqual({ today: 1, limit: 3 })
  })

  it("кэш мнений: сохраняет только поля ответа", async () => {
    expect(await getCachedOpinion("sha", "m")).toBeNull()
    await cacheOpinion("sha", "m", { ...opinion, model: "m", provider: "gemini" })
    expect(await getCachedOpinion("sha", "m")).toEqual(opinion)
    expect(await getCachedOpinion("sha", "other-model")).toBeNull()
  })

  it("в памяти не больше 500 мнений, вытесняется самое старое", async () => {
    for (let index = 0; index <= MEMORY_OPINIONS; index += 1) {
      await cacheOpinion(`sha-${index}`, "m", opinion)
    }
    expect(await getCachedOpinion("sha-0", "m")).toBeNull()
    expect(await getCachedOpinion(`sha-${MEMORY_OPINIONS}`, "m")).toEqual(opinion)
  })
})
