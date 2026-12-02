export const DAY_MS = 24 * 60 * 60 * 1000

const UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86400 }

export function daysBetween(from, to) {
  return Math.floor((new Date(to).getTime() - new Date(from).getTime()) / DAY_MS)
}

export function startOfDayUtc(date) {
  const value = new Date(date)
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()))
}

export function addDays(date, days) {
  return new Date(new Date(date).getTime() + days * DAY_MS)
}

export function parseDuration(value) {
  const match = /^(\d+)([smhd])$/.exec(String(value).trim())
  if (!match) {
    throw new Error(`Некорректная длительность: ${value}`)
  }
  return Number(match[1]) * UNIT_SECONDS[match[2]]
}
