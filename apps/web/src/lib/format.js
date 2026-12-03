const LOCALE = "ru-RU"
const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit"
})

const dayFormat = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric"
})
const timeFormat = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit" })
const numberFormat = new Intl.NumberFormat(LOCALE)
const pointsFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 })
const secondsFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 })

function toDate(value) {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function stripYearSuffix(text) {
  return text
    .replace(/\s?г\.,?/, ",")
    .replace(/,,/g, ",")
    .replace(/,$/, "")
}

export function formatDate(value) {
  const date = toDate(value)
  return date ? stripYearSuffix(dateFormat.format(date)) : "—"
}

export function formatDay(value) {
  const date = toDate(value)
  return date ? dayFormat.format(date).replace(/\s?г\.$/, "") : "—"
}

const shortDayFormat = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short" })

export function formatShortDay(value) {
  const date = toDate(
    typeof value === "string" && value.length === 10 ? `${value}T00:00:00` : value
  )
  return date ? shortDayFormat.format(date).replace(/\.$/, "") : "—"
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function formatRelative(value, now = new Date()) {
  const date = toDate(value)
  if (!date) {
    return "—"
  }
  const diff = now.getTime() - date.getTime()
  if (diff < MINUTE) {
    return "только что"
  }
  if (diff < HOUR) {
    return `${Math.floor(diff / MINUTE)} мин назад`
  }
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY)
  if (days === 0) {
    return `${Math.floor(diff / HOUR)} ч назад`
  }
  if (days === 1) {
    return `вчера в ${timeFormat.format(date)}`
  }
  if (days < 7) {
    return `${days} дн. назад`
  }
  return formatDate(date)
}

export function formatNumber(value) {
  return Number.isFinite(value) ? numberFormat.format(value) : "—"
}

export function formatPercent(share) {
  return Number.isFinite(share) ? `${Math.round(share * 100)}%` : "—"
}

export function formatPoints(points) {
  if (!Number.isFinite(points)) {
    return "—"
  }
  const text = pointsFormat.format(Math.abs(points))
  if (points > 0) {
    return `+${text}`
  }
  return points < 0 ? `−${text}` : "0"
}

const strengthFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })

export function formatStrength(value) {
  return Number.isFinite(Number(value)) ? strengthFormat.format(Number(value)) : "0"
}

export function formatScorePoints(points) {
  return Number.isFinite(points) ? pointsFormat.format(points) : "0"
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms)) {
    return "—"
  }
  if (ms < 1000) {
    return `${Math.round(ms)} мс`
  }
  return `${secondsFormat.format(ms / 1000)} с`
}

export function shortSha(sha) {
  return typeof sha === "string" ? sha.slice(0, 7) : ""
}

export function plural(count, one, few, many) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) {
    return one
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few
  }
  return many
}

export function pointsLabel(points, separator = "\u00a0") {
  const rounded = Math.round(points * 10) / 10
  const word = Number.isInteger(rounded) ? plural(rounded, "балл", "балла", "баллов") : "балла"
  return `${formatScorePoints(rounded)}${separator}${word}`
}

export function ageLabel(days) {
  if (!Number.isFinite(days)) {
    return "возраст неизвестен"
  }
  if (days < 60) {
    return `аккаунту ${days} ${plural(days, "день", "дня", "дней")}`
  }
  const months = Math.round(days / 30)
  if (months < 24) {
    return `аккаунту ${months} ${plural(months, "месяц", "месяца", "месяцев")}`
  }
  const years = Math.round(days / 365)
  return `аккаунту ${years} ${plural(years, "год", "года", "лет")}`
}
