import { useId } from "react"
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts"
import { useReducedMotion } from "@/hooks/useReducedMotion.js"
import { formatNumber, formatPercent } from "@/lib/format.js"
import { CHART_DURATION, DECISION_SERIES } from "./chartTheme.js"
import styles from "./Charts.module.css"
import { SpectrumGradient } from "./SpectrumGradient.jsx"

function DonutTooltip({ active, payload, total }) {
  if (!active || !payload?.length) {
    return null
  }
  const item = payload[0].payload
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{item.label}</p>
      <p className={styles.tooltipTotal}>
        <span className={styles.tooltipValue}>{formatNumber(item.value)}</span>
        <span>{total ? formatPercent(item.value / total) : "0%"}</span>
      </p>
    </div>
  )
}

export function DecisionsDonut({ decisions = {}, size = 200 }) {
  const reducedMotion = useReducedMotion()
  const uid = useId().replace(/:/g, "")
  const rows = DECISION_SERIES.map((series) => ({
    ...series,
    value: Number(decisions[series.key]) || 0
  }))
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  const visible = rows.filter((row) => row.value > 0)
  return (
    <figure className={styles.donutFigure}>
      <div className={styles.donut} style={{ width: size, height: size }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <defs>
              <SpectrumGradient id={`${uid}-confirmed`} />
            </defs>
            <Pie
              data={visible.length ? visible : [{ key: "empty", label: "Нет решений", value: 1 }]}
              dataKey="value"
              nameKey="label"
              innerRadius="72%"
              outerRadius="100%"
              paddingAngle={visible.length > 1 ? 2 : 0}
              cornerRadius={4}
              stroke="var(--surface-1)"
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={!reducedMotion}
              animationDuration={CHART_DURATION}
            >
              {(visible.length ? visible : [{ key: "empty" }]).map((row) => (
                <Cell
                  key={row.key}
                  fill={
                    row.key === "empty"
                      ? "var(--surface-3)"
                      : row.gradient
                        ? `url(#${uid}-confirmed)`
                        : row.color
                  }
                />
              ))}
            </Pie>
            {visible.length ? <Tooltip content={<DonutTooltip total={total} />} /> : null}
          </PieChart>
        </ResponsiveContainer>
        <div className={styles.donutCenter}>
          <span className={styles.donutValue}>{formatNumber(total)}</span>
          <span className={styles.donutLabel}>решений</span>
        </div>
      </div>
      <figcaption>
        <ul className={styles.donutLegend}>
          {rows.map((row) => (
            <li key={row.key} className={styles.donutRow}>
              <span
                className={row.gradient ? styles.swatchSpectrum : styles.swatch}
                style={row.gradient ? undefined : { background: row.color }}
                aria-hidden="true"
              />
              <span className={styles.donutRowLabel}>{row.label}</span>
              <span className={styles.legendValue}>{formatNumber(row.value)}</span>
              <span className={styles.donutShare}>
                {total ? formatPercent(row.value / total) : "—"}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}

export default DecisionsDonut
