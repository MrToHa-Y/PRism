import { env } from "../config/env.js"

const LIMITS = { short: 2, neutral: 4, detailed: Number.POSITIVE_INFINITY }
const EXCLUDED_CODES = new Set(["AGENT_TRACE"])
const EXCLUDED_CATEGORIES = new Set(["author"])

function ensurePeriod(text) {
  const trimmed = text.trim()
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

export function commentItems(report, tone = "neutral") {
  const items = report.signals
    .filter((signal) => signal.status === "TRIGGERED")
    .filter((signal) => !EXCLUDED_CODES.has(signal.rule.code))
    .filter((signal) => !EXCLUDED_CATEGORIES.has(signal.rule.category))
    .sort((a, b) => b.points - a.points)
    .slice(0, LIMITS[tone] ?? LIMITS.neutral)
  return items.map((signal) => {
    const advice = ensurePeriod(signal.rule.howToAvoid)
    return tone === "detailed" ? `${advice} Сейчас: ${ensurePeriod(signal.evidence)}` : advice
  })
}

export function buildComment(report, tone = "neutral") {
  const repo = report.repository.fullName
  const items = commentItems(report, tone)
  if (report.verdict === "CLEAN" || items.length === 0) {
    return {
      tone,
      markdown: `Спасибо за вклад в ${repo}! Автоматическая проверка замечаний не нашла.`
    }
  }
  const markdown = [
    `Спасибо за вклад в ${repo}!`,
    "",
    "Автоматическая проверка PRism попросила мейнтейнеров посмотреть этот PR внимательнее. Вот что можно улучшить:",
    "",
    ...items.map((item) => `- ${item}`),
    "",
    `Критерии проверки открыты: ${env.APP_URL}/rules. Это не автоматическое решение — PR посмотрит человек.`
  ].join("\n")
  return { tone, markdown }
}
