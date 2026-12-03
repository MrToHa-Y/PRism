import { useId } from "react"
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts"
import { useReducedMotion } from "@/hooks/useReducedMotion.js"
import { formatShortDay } from "@/lib/format.js"
import { ChartLegend } from "./ChartLegend.jsx"
import { ChartTooltip } from "./ChartTooltip.jsx"
import { CHART_DURATION, VERDICT_SERIES, axisProps, gridProps } from "./chartTheme.js"
import styles from "./Charts.module.css"
import { SpectrumGradient } from "./SpectrumGradient.jsx"

export function trendTotals(data = []) {
  return VERDICT_SERIES.reduce(
    (acc, series) => ({
      ...acc,
      [series.key]: data.reduce((sum, day) => sum + (Number(day[series.key]) || 0), 0)
    }),
    {}
  )
}

export function VerdictTrendChart({ data = [], height = 280 }) {
  const reducedMotion = useReducedMotion()
  const uid = useId().replace(/:/g, "")
  const totals = trendTotals(data)
  const tickEvery = Math.max(1, Math.ceil(data.length / 8))
  return (
    <figure className={styles.figure}>
      <ChartLegend series={VERDICT_SERIES} values={totals} />
      <div className={styles.plot} style={{ height }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <defs>
              <SpectrumGradient id={`${uid}-slop`} vertical opacity={0.7} />
              <SpectrumGradient id={`${uid}-slop-line`} vertical />
            </defs>
            <CartesianGrid {...gridProps} />
            <XAxis
              dataKey="date"
              {...axisProps}
              interval={tickEvery - 1}
              tickFormatter={(value) => formatShortDay(value)}
              minTickGap={16}
            />
            <YAxis {...axisProps} allowDecimals={false} width={40} />
            <Tooltip
              cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
              content={
                <ChartTooltip series={VERDICT_SERIES} title={(value) => formatShortDay(value)} />
              }
            />
            {VERDICT_SERIES.map((series) => (
              <Area
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stackId="verdicts"
                stroke={series.gradient ? `url(#${uid}-slop-line)` : series.color}
                strokeWidth={2}
                fill={series.gradient ? `url(#${uid}-slop)` : series.color}
                fillOpacity={series.gradient ? 1 : 0.28}
                activeDot={{ r: 4, stroke: "var(--surface-1)", strokeWidth: 2 }}
                isAnimationActive={!reducedMotion}
                animationDuration={CHART_DURATION}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Вердикты по дням</caption>
        <thead>
          <tr>
            <th scope="col">День</th>
            {VERDICT_SERIES.map((series) => (
              <th key={series.key} scope="col">
                {series.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((day) => (
            <tr key={day.date}>
              <th scope="row">{formatShortDay(day.date)}</th>
              {VERDICT_SERIES.map((series) => (
                <td key={series.key}>{day[series.key] ?? 0}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

export default VerdictTrendChart
