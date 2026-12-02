import { describe, expect, it } from "vitest"
import { roundPoints, roundScore, verdictFor } from "../src/index.js"

describe("verdictFor", () => {
  it.each([
    [0, "CLEAN"],
    [29, "CLEAN"],
    [30, "REVIEW"],
    [59, "REVIEW"],
    [60, "SLOP"],
    [100, "SLOP"]
  ])("score %i gives %s with default thresholds", (score, verdict) => {
    expect(verdictFor(score)).toBe(verdict)
  })

  it("uses repository thresholds", () => {
    const thresholds = { reviewThreshold: 40, slopThreshold: 70 }
    expect(verdictFor(39, thresholds)).toBe("CLEAN")
    expect(verdictFor(40, thresholds)).toBe("REVIEW")
    expect(verdictFor(69, thresholds)).toBe("REVIEW")
    expect(verdictFor(70, thresholds)).toBe("SLOP")
  })

  it("matches the six reference pull requests", () => {
    expect([8, 14, 41, 66, 78, 72].map((score) => verdictFor(score))).toEqual([
      "CLEAN",
      "CLEAN",
      "REVIEW",
      "SLOP",
      "SLOP",
      "SLOP"
    ])
  })
})

describe("roundScore", () => {
  it("rounds and clamps to 0..100", () => {
    expect(roundScore(77.6)).toBe(78)
    expect(roundScore(41.4)).toBe(41)
    expect(roundScore(134)).toBe(100)
    expect(roundScore(-3)).toBe(0)
    expect(roundScore(Number.NaN)).toBe(0)
  })
})

describe("roundPoints", () => {
  it("keeps one decimal", () => {
    expect(roundPoints(15 * 0.333)).toBe(5)
    expect(roundPoints(10 * 0.466)).toBe(4.7)
  })
})
