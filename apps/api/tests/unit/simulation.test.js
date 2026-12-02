import { describe, expect, it } from "vitest"
import { compareOutcomes, recalculate } from "../../src/services/simulation.service.js"

const WEIGHTS = { DESC_LLM_PHRASES: 10, DESC_VERBOSE: 8, AUTHOR_NEW_ACCOUNT: 15, DIFF_NO_TESTS: 6 }
const ENABLED = { DESC_LLM_PHRASES: true, DESC_VERBOSE: true, AUTHOR_NEW_ACCOUNT: true }

const signal = (code, category, strength, status = "TRIGGERED") => ({
  code,
  category,
  strength,
  status
})

const analysis = (signals, extra = {}) => ({
  signals,
  trustStatus: null,
  repository: { reviewThreshold: 30, slopThreshold: 60 },
  ...extra
})

const sample = analysis([
  signal("DESC_LLM_PHRASES", "description", 1),
  signal("DESC_VERBOSE", "description", 1),
  signal("AUTHOR_NEW_ACCOUNT", "author", 0.8)
])

const row = (id, before, after, decision = "PENDING") => ({
  id,
  prKey: `openfield/tinyparse#${id}`,
  title: `PR ${id}`,
  decision,
  before,
  after
})

describe("recalculate", () => {
  it("на текущих весах повторяет формулу движка: 10 + 8 + 15 × 0.8 = 30 → REVIEW", () => {
    expect(recalculate(sample, WEIGHTS, ENABLED)).toEqual({ score: 30, verdict: "REVIEW" })
  })

  it("новые веса пересчитывают баллы по сохранённой силе", () => {
    const weights = { ...WEIGHTS, DESC_LLM_PHRASES: 30, AUTHOR_NEW_ACCOUNT: 30 }
    expect(recalculate(sample, weights, ENABLED)).toEqual({ score: 62, verdict: "SLOP" })
  })

  it("баллы округляются до 0,1 так же, как в движке", () => {
    const one = analysis([signal("DESC_VERBOSE", "description", 0.333)])
    expect(recalculate(one, { DESC_VERBOSE: 10 }, {})).toEqual({ score: 3, verdict: "CLEAN" })
  })

  it("выключенное правило не даёт баллов", () => {
    const enabled = { ...ENABLED, AUTHOR_NEW_ACCOUNT: false }
    expect(recalculate(sample, WEIGHTS, enabled)).toEqual({ score: 18, verdict: "CLEAN" })
  })

  it("правило без веса в карте и сигнал ERROR не дают баллов", () => {
    const mixed = analysis([
      signal("DESC_VERBOSE", "description", 1),
      signal("DIFF_SENSITIVE_PATHS", "diff", 1),
      signal("DIFF_NO_TESTS", "diff", 1, "ERROR")
    ])
    expect(recalculate(mixed, WEIGHTS, ENABLED).score).toBe(8)
  })

  it("DENOUNCED остаётся 100 / SLOP при любых весах", () => {
    const denounced = { ...sample, trustStatus: "DENOUNCED" }
    const zero = Object.fromEntries(Object.keys(WEIGHTS).map((code) => [code, 0]))
    expect(recalculate(denounced, zero, ENABLED)).toEqual({ score: 100, verdict: "SLOP" })
  })

  it("VOUCHED не учитывает author-сигналы", () => {
    const vouched = { ...sample, trustStatus: "VOUCHED" }
    expect(recalculate(vouched, WEIGHTS, ENABLED)).toEqual({ score: 18, verdict: "CLEAN" })
  })

  it("пороги репозитория", () => {
    const strict = { ...sample, repository: { reviewThreshold: 10, slopThreshold: 25 } }
    expect(recalculate(strict, WEIGHTS, ENABLED).verdict).toBe("SLOP")
  })

  it("потолок 100", () => {
    const many = analysis(Array.from({ length: 5 }, (_, index) => signal(`R${index}`, "diff", 1)))
    const weights = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`R${i}`, 30]))
    expect(recalculate(many, weights, {}).score).toBe(100)
  })
})

describe("compareOutcomes", () => {
  it("распределения до и после, число изменений", () => {
    const result = compareOutcomes([
      row(1, { score: 10, verdict: "CLEAN" }, { score: 10, verdict: "CLEAN" }),
      row(2, { score: 40, verdict: "REVIEW" }, { score: 44, verdict: "REVIEW" }),
      row(3, { score: 58, verdict: "REVIEW" }, { score: 62, verdict: "SLOP" })
    ])
    expect(result).toMatchObject({
      sampleSize: 3,
      before: { CLEAN: 1, REVIEW: 2, SLOP: 0 },
      after: { CLEAN: 1, REVIEW: 1, SLOP: 1 },
      changed: 2,
      falsePositivesResolved: 0,
      truePositivesLost: 0
    })
    expect(result.changes.map((change) => change.id)).toEqual([3, 2])
    expect(result.changes[0]).toEqual({
      id: 3,
      prKey: "openfield/tinyparse#3",
      title: "PR 3",
      decision: "PENDING",
      before: { score: 58, verdict: "REVIEW" },
      after: { score: 62, verdict: "SLOP" }
    })
  })

  it("falsePositivesResolved: FALSE_POSITIVE стал CLEAN или из SLOP в REVIEW", () => {
    const result = compareOutcomes([
      row(1, { score: 40, verdict: "REVIEW" }, { score: 20, verdict: "CLEAN" }, "FALSE_POSITIVE"),
      row(2, { score: 70, verdict: "SLOP" }, { score: 50, verdict: "REVIEW" }, "FALSE_POSITIVE"),
      row(3, { score: 20, verdict: "CLEAN" }, { score: 10, verdict: "CLEAN" }, "FALSE_POSITIVE"),
      row(4, { score: 40, verdict: "REVIEW" }, { score: 70, verdict: "SLOP" }, "FALSE_POSITIVE"),
      row(5, { score: 40, verdict: "REVIEW" }, { score: 20, verdict: "CLEAN" }, "ACCEPTED")
    ])
    expect(result.falsePositivesResolved).toBe(2)
  })

  it("truePositivesLost: CONFIRMED_SLOP перестал быть SLOP", () => {
    const result = compareOutcomes([
      row(1, { score: 70, verdict: "SLOP" }, { score: 50, verdict: "REVIEW" }, "CONFIRMED_SLOP"),
      row(2, { score: 70, verdict: "SLOP" }, { score: 65, verdict: "SLOP" }, "CONFIRMED_SLOP"),
      row(3, { score: 50, verdict: "REVIEW" }, { score: 20, verdict: "CLEAN" }, "CONFIRMED_SLOP"),
      row(4, { score: 70, verdict: "SLOP" }, { score: 10, verdict: "CLEAN" }, "PENDING")
    ])
    expect(result.truePositivesLost).toBe(1)
  })

  it("сначала смена вердикта, затем самые большие сдвиги; не больше 50", () => {
    const rows = Array.from({ length: 60 }, (_, index) =>
      row(index + 1, { score: 10, verdict: "CLEAN" }, { score: 10 + index, verdict: "CLEAN" })
    )
    rows.push(row(100, { score: 29, verdict: "CLEAN" }, { score: 30, verdict: "REVIEW" }))
    const result = compareOutcomes(rows)
    expect(result.changed).toBe(60)
    expect(result.changes).toHaveLength(50)
    expect(result.changes[0].id).toBe(100)
    expect(result.changes[1].id).toBe(60)
  })

  it("пустая выборка", () => {
    expect(compareOutcomes([])).toEqual({
      sampleSize: 0,
      before: { CLEAN: 0, REVIEW: 0, SLOP: 0 },
      after: { CLEAN: 0, REVIEW: 0, SLOP: 0 },
      changed: 0,
      falsePositivesResolved: 0,
      truePositivesLost: 0,
      changes: []
    })
  })
})
