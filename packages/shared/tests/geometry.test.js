import { describe, expect, it } from "vitest"
import { layoutLabels, rayAngles, rayThickness, spreadAngle, whiteness } from "../src/index.js"

describe("spreadAngle", () => {
  it("follows 4 + 0.24 * score", () => {
    expect(spreadAngle(0)).toBe(4)
    expect(spreadAngle(8)).toBeCloseTo(5.92)
    expect(spreadAngle(41)).toBeCloseTo(13.84)
    expect(spreadAngle(78)).toBeCloseTo(22.72)
    expect(spreadAngle(100)).toBe(28)
  })

  it("clamps out-of-range scores", () => {
    expect(spreadAngle(-10)).toBe(4)
    expect(spreadAngle(250)).toBe(28)
    expect(spreadAngle(undefined)).toBe(4)
  })
})

describe("rayAngles", () => {
  it("returns 7 symmetric angles from top to bottom", () => {
    const angles = rayAngles(78)
    expect(angles).toHaveLength(7)
    expect(angles[0]).toBeCloseTo(-22.72)
    expect(angles[3]).toBeCloseTo(0)
    expect(angles[6]).toBeCloseTo(22.72)
    expect(angles[1]).toBeCloseTo(-15.15, 2)
  })
})

describe("rayThickness", () => {
  it("follows 1.5 + 0.5 * points", () => {
    expect(rayThickness(30)).toBe(16.5)
    expect(rayThickness(23)).toBe(13)
    expect(rayThickness(0)).toBe(1.5)
    expect(rayThickness(-4)).toBe(1.5)
  })
})

describe("whiteness", () => {
  it("is 1 for a perfectly clean PR and 0 from score 30", () => {
    expect(whiteness(0)).toBe(1)
    expect(whiteness(15)).toBe(0.5)
    expect(whiteness(29)).toBeCloseTo(1 / 30)
    expect(whiteness(30)).toBe(0)
    expect(whiteness(78)).toBe(0)
  })
})

describe("layoutLabels", () => {
  it("keeps labels that are already far apart", () => {
    expect(layoutLabels([{ y: 0 }, { y: 40 }, { y: 80 }])).toEqual([0, 40, 80])
  })

  it("pushes close labels apart by at least minGap and keeps their order", () => {
    const ys = layoutLabels(
      [{ y: 170 }, { y: 172 }, { y: 174 }, { y: 176 }, { y: 178 }, { y: 180 }, { y: 182 }],
      22
    )
    for (let i = 1; i < ys.length; i += 1) {
      expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(21.99)
    }
    const centre = ys.reduce((sum, y) => sum + y, 0) / ys.length
    expect(centre).toBeCloseTo(176, 0)
  })

  it("returns positions in the original index order", () => {
    const ys = layoutLabels([{ end: { y: 50 } }, { end: { y: 10 } }], 20)
    expect(ys[1]).toBeLessThan(ys[0])
  })
})
