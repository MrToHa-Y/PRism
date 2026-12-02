import { SPECTRUM_ORDER } from "../constants/categories.js"

const RAY_COUNT = 7

function clampScore(score) {
  const value = Number.isFinite(score) ? score : 0
  return Math.max(0, Math.min(100, value))
}

export function spreadAngle(score) {
  return 4 + 0.24 * clampScore(score)
}

export function rayAngles(score) {
  const alpha = spreadAngle(score)
  return Array.from(
    { length: RAY_COUNT },
    (_, index) => -alpha + (2 * alpha * index) / (RAY_COUNT - 1)
  )
}

export function rayThickness(points) {
  const value = Number.isFinite(points) && points > 0 ? points : 0
  return 1.5 + 0.5 * value
}

export function whiteness(score) {
  const value = clampScore(score)
  return value < 30 ? 1 - value / 30 : 0
}

export function buildRays(score, categoryPoints = {}, origin = { x: 0, y: 0 }, length = 1) {
  return rayAngles(score).map((angle, index) => {
    const category = SPECTRUM_ORDER[index]
    const points = categoryPoints[category] ?? 0
    const radians = (angle * Math.PI) / 180
    return {
      category,
      points,
      angle,
      thickness: rayThickness(points),
      dashed: points <= 0,
      end: {
        x: origin.x + length * Math.cos(radians),
        y: origin.y + length * Math.sin(radians)
      }
    }
  })
}

export function layoutLabels(rays, minGap = 20) {
  const items = rays.map((ray, index) => ({ index, y: ray.y ?? ray.end?.y ?? 0 }))
  const sorted = [...items].sort((a, b) => a.y - b.y)
  const positions = sorted.map((item) => item.y)
  for (let pass = 0; pass < 100; pass += 1) {
    let moved = false
    for (let i = 1; i < positions.length; i += 1) {
      const gap = positions[i] - positions[i - 1]
      if (gap < minGap) {
        const shift = (minGap - gap) / 2
        positions[i - 1] -= shift
        positions[i] += shift
        moved = true
      }
    }
    if (!moved) {
      break
    }
  }
  const result = new Array(items.length)
  sorted.forEach((item, position) => {
    result[item.index] = positions[position]
  })
  return result
}
