export const DEFAULT_THRESHOLDS = { reviewThreshold: 30, slopThreshold: 60 }

export function verdictFor(score, thresholds = {}) {
  const { reviewThreshold = 30, slopThreshold = 60 } = thresholds
  if (score >= slopThreshold) {
    return "SLOP"
  }
  if (score >= reviewThreshold) {
    return "REVIEW"
  }
  return "CLEAN"
}

export function roundScore(points) {
  const value = Number.isFinite(points) ? points : 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

export function roundPoints(value) {
  return Math.round(value * 10) / 10
}
