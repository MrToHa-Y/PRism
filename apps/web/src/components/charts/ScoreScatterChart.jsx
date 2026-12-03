import { DEFAULT_THRESHOLDS } from "@prism/shared"
import { useId } from "react"
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis
} from "recharts"
import { useReducedMotion } from "@/hooks/useReducedMotion.js"
import { formatScorePoints, formatShortDay } from "@/lib/format.js"
import { ChartLegend } from "./ChartLegend.jsx"
import { CHART_DURATION, VERDICT_SERIES, axisProps, gridProps } from "./chartTheme.js"
import styles from "./Charts.module.css"
import { SpectrumGradient } from "./SpectrumGradient.jsx"

export function scatterPoints(analyses = []) {
  return analyses
    .filter((item) => item.status === "DONE" && Number.isFinite(item.score))
    .map((item) => ({
      id: item.id,
      x: new Date(item.createdAt).getTime(),
      y: item.score,
      verdict: item.verdict,
      prKey: item.prKey,
      title: item.title
    }))
    .sort((a, b) => a.x - b.x)
}

function ScatterTooltip({ active, payload }) {
  const point = active ? payload?.[0]?.payload : null
  if (!point) {
    return null
  }
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{formatShortDay(point.x)}</p>
      <p className={styles.scatterKey}>{point.prKey}</p>
      <p className={styles.scatterTitle}>{point.title}</p>
      <p className={styles.tooltipTotal}>
        <span>{point.verdict}</span>
        <span className={styles.tooltipValue}>{formatScorePoints(point.y)}</span>
      </p>
    </div>
  )
}

export function ScoreScatterChart({
  analyses = [],
  reviewThreshold = DEFAULT_THRESHOLDS.reviewThreshold,
  slopThreshold = DEFAULT_THRESHOLDS.slopThreshold,
  height = 280,
  onPointClick
}) {
  const reducedMotion = useReducedMotion()
  const uid = useId().replace(/:/g, "")
  const points = scatterPoints(analyses)
  const counts = VERDICT_SERIES.reduce(
    (acc, series) => ({
      ...acc,
      [series.key]: points.filter((point) => point.verdict === series.key).length
    }),
    {}
  )
  const fill = (verdict) =>
    verdict === "SLOP"
      ? `url(#${uid}-slop)`
      : (VERDICT_SERIES.find((series) => series.key === verdict)?.color ?? "var(--text-muted)")
  const domain = points.length
    ? [points[0].x - 12 * 3600_000, points[points.length - 1].x + 12 * 3600_000]
    : ["auto", "auto"]

  return (
    <figure className={styles.figure}>
      <ChartLegend series={VERDICT_SERIES} values={counts} />
      <div className={styles.plot} style={{ height }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 56, bottom: 0, left: -16 }}>
            <defs>
              <SpectrumGradient id={`${uid}-slop`} vertical />
            </defs>
            <CartesianGrid {...gridProps} />
            <XAxis
              type="number"
              dataKey="x"
              domain={domain}
              scale="time"
              {...axisProps}
              tickFormatter={(value) => formatShortDay(value)}
              minTickGap={24}
            />
            <YAxis
              type="number"
              dataKey="y"
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              {...axisProps}
              width={40}
            />
            <ReferenceLine
              y={slopThreshold}
              stroke="var(--border-strong)"
              strokeDasharray="4 4"
              label={{
                value: `SLOP ${slopThreshold}`,
                position: "right",
                fill: "var(--text-muted)",
                fontSize: 11,
                fontFamily: "var(--font-mono)"
              }}
            />
            <ReferenceLine
              y={reviewThreshold}
              stroke="var(--border-default)"
              strokeDasharray="4 4"
              label={{
                value: `REVIEW ${reviewThreshold}`,
                position: "right",
                fill: "var(--text-muted)",
                fontSize: 11,
                fontFamily: "var(--font-mono)"
              }}
            />
            <Tooltip cursor={false} content={<ScatterTooltip />} />
            <Scatter
              data={points}
              isAnimationActive={!reducedMotion}
              animationDuration={CHART_DURATION}
              onClick={(point) => onPointClick?.(point?.payload ?? point)}
              shape={(props) => (
                <circle
                  cx={props.cx}
                  cy={props.cy}
                  r={5}
                  fill={fill(props.payload.verdict)}
                  stroke="var(--surface-1)"
                  strokeWidth={2}
                  style={{ cursor: onPointClick ? "pointer" : "default" }}
                />
              )}
            />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">
        Скор {points.length} анализов по времени: CLEAN {counts.CLEAN ?? 0}, REVIEW{" "}
        {counts.REVIEW ?? 0}, SLOP {counts.SLOP ?? 0}. Пороги: REVIEW от {reviewThreshold}, SLOP от{" "}
        {slopThreshold}.
      </figcaption>
    </figure>
  )
}

export default ScoreScatterChart
