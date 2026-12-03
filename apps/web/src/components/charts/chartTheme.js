export const CHART_DURATION = 600

export const VERDICT_SERIES = [
  { key: "CLEAN", label: "CLEAN", color: "var(--chart-clean)" },
  { key: "REVIEW", label: "REVIEW", color: "var(--verdict-review)" },
  { key: "SLOP", label: "SLOP", color: "var(--spectrum-llm)", gradient: true }
]

export const DECISION_SERIES = [
  { key: "CONFIRMED_SLOP", label: "Подтверждено", color: "var(--spectrum-llm)", gradient: true },
  { key: "FALSE_POSITIVE", label: "Ложное срабатывание", color: "var(--verdict-review)" },
  { key: "PENDING", label: "Ждёт решения", color: "var(--chart-pending)" },
  { key: "ACCEPTED", label: "Принят", color: "var(--chart-accepted)" }
]

export const SPECTRUM_STOPS = [
  "var(--spectrum-author)",
  "var(--spectrum-description)",
  "var(--spectrum-commits)",
  "var(--spectrum-diff)",
  "var(--spectrum-branch)",
  "var(--spectrum-traces)",
  "var(--spectrum-llm)"
]

export const axisProps = {
  stroke: "var(--chart-axis)",
  tick: { fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" },
  tickLine: false,
  axisLine: false
}

export const gridProps = {
  stroke: "var(--chart-grid)",
  strokeDasharray: "0",
  vertical: false
}
