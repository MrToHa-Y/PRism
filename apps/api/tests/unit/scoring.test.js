import { emptyCategoryPoints } from "@prism/shared"
import { describe, expect, it } from "vitest"
import {
  applyTrust,
  buildLlmSignal,
  clampStrength,
  computeScore,
  errorSignal,
  finalizeVerdict,
  makeSignal,
  pointsFor
} from "../../src/analyzer/scoring.js"

const signal = (category, points, extra = {}) => ({
  ruleId: 1,
  code: "X",
  category,
  status: "TRIGGERED",
  strength: 1,
  points,
  evidence: "",
  ...extra
})

describe("pointsFor и clampStrength", () => {
  it("вес × сила с округлением до 0.1", () => {
    expect(pointsFor(15, 1 - 21 / 30)).toBe(4.5)
    expect(pointsFor(15, 0.5556)).toBe(8.3)
    expect(pointsFor(15, 0.53)).toBe(8)
    expect(pointsFor(15, 0.33)).toBe(5)
    expect(pointsFor(0, 1)).toBe(0)
  })

  it("сила обрезается в [0, 1] и округляется до 4 знаков", () => {
    expect(clampStrength(1.7)).toBe(1)
    expect(clampStrength(-0.2)).toBe(0)
    expect(clampStrength(Number.NaN)).toBe(0)
    expect(clampStrength("0.5")).toBe(0.5)
    expect(clampStrength(1 / 3)).toBe(0.3333)
  })
})

describe("makeSignal и errorSignal", () => {
  it("собирает сигнал из правила, модуля и результата", () => {
    const rule = { id: 3, code: "AUTHOR_PR_BURST", weight: 20 }
    const module = { code: "AUTHOR_PR_BURST", category: "author" }
    expect(makeSignal(rule, module, { strength: 1.2, evidence: "e" })).toEqual({
      ruleId: 3,
      code: "AUTHOR_PR_BURST",
      category: "author",
      status: "TRIGGERED",
      strength: 1,
      points: 20,
      evidence: "e"
    })
  })

  it("сигнал ошибки — 0 баллов и текст", () => {
    expect(errorSignal({ id: 2, code: "DESC_EMPTY" }, "description", "boom")).toEqual({
      ruleId: 2,
      code: "DESC_EMPTY",
      category: "description",
      status: "ERROR",
      strength: 0,
      points: 0,
      evidence: "Ошибка правила: boom"
    })
  })
})

describe("computeScore", () => {
  it("сумма баллов, округление скора и баллы по категориям", () => {
    const result = computeScore([
      signal("author", 4.5),
      signal("author", 20),
      signal("author", 8.3),
      signal("description", 10),
      signal("diff", 8),
      signal("traces", 0),
      signal("diff", 0, { status: "ERROR" })
    ])
    expect(result).toEqual({
      score: 51,
      rawPoints: 50.8,
      categoryPoints: { ...emptyCategoryPoints(), author: 32.8, description: 10, diff: 8 },
      trustReason: null
    })
  })

  it("71.5 округляется до 72, скор не больше 100", () => {
    expect(computeScore([signal("diff", 71.5)]).score).toBe(72)
    expect(computeScore([signal("diff", 80), signal("author", 45)])).toMatchObject({
      score: 100,
      rawPoints: 125
    })
    expect(computeScore([])).toMatchObject({ score: 0, rawPoints: 0 })
  })

  it("избегает ошибок плавающей точки в сумме", () => {
    const result = computeScore([signal("author", 0.1), signal("author", 0.2)])
    expect(result.rawPoints).toBe(0.3)
    expect(result.categoryPoints.author).toBe(0.3)
  })

  it("VOUCHED убирает авторские сигналы из расчёта", () => {
    const signals = [signal("author", 20), signal("description", 5)]
    expect(computeScore(signals, { trust: { status: "VOUCHED", reason: "свой" } })).toMatchObject({
      score: 5,
      categoryPoints: expect.objectContaining({ author: 0, description: 5 }),
      trustReason: null
    })
  })

  it("DENOUNCED — скор 100 и причина, сигналы сохраняются", () => {
    const result = computeScore([signal("description", 5)], {
      trust: { status: "DENOUNCED", reason: "Спам в 40 репозиториях" }
    })
    expect(result).toMatchObject({
      score: 100,
      rawPoints: 5,
      trustReason: "Спам в 40 репозиториях"
    })
    expect(finalizeVerdict(result.score)).toBe("SLOP")
  })
})

describe("applyTrust", () => {
  it("без доверия и при DENOUNCED список не меняется", () => {
    const signals = [signal("author", 1)]
    expect(applyTrust(signals)).toBe(signals)
    expect(applyTrust(signals, { status: "DENOUNCED" })).toBe(signals)
    expect(applyTrust(signals, { status: "VOUCHED" })).toEqual([])
  })
})

describe("finalizeVerdict", () => {
  it("пороги по умолчанию 30 и 60", () => {
    expect(finalizeVerdict(29)).toBe("CLEAN")
    expect(finalizeVerdict(30)).toBe("REVIEW")
    expect(finalizeVerdict(59)).toBe("REVIEW")
    expect(finalizeVerdict(60)).toBe("SLOP")
    expect(finalizeVerdict(41, null)).toBe("REVIEW")
  })

  it("пороги репозитория", () => {
    const repository = { reviewThreshold: 10, slopThreshold: 40 }
    expect(finalizeVerdict(9, repository)).toBe("CLEAN")
    expect(finalizeVerdict(14, repository)).toBe("REVIEW")
    expect(finalizeVerdict(41, repository)).toBe("SLOP")
  })
})

describe("buildLlmSignal", () => {
  const rule = { id: 20, code: "LLM_DESC_MISMATCH", weight: 15 }

  it("несоответствие → сигнал категории llm", () => {
    expect(
      buildLlmSignal(rule, { claimsMatchDiff: false, confidence: 0.53, reasons: ["Не то"] })
    ).toEqual({
      ruleId: 20,
      code: "LLM_DESC_MISMATCH",
      category: "llm",
      status: "TRIGGERED",
      strength: 0.53,
      points: 8,
      evidence: "Не то"
    })
  })

  it("соответствие или нет мнения — null", () => {
    expect(buildLlmSignal(rule, { claimsMatchDiff: true, confidence: 0.9, reasons: [] })).toBeNull()
    expect(buildLlmSignal(rule, undefined)).toBeNull()
  })
})
