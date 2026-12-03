import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { categoryMeta } from "@/lib/categories.js"
import { formatNumber } from "@/lib/format.js"
import styles from "./Charts.module.css"

export function TopSignalsChart({ signals = [], limit = 6 }) {
  const rows = signals.slice(0, limit)
  const max = Math.max(1, ...rows.map((row) => Number(row.count) || 0))
  return (
    <ol className={styles.bars} aria-label="Чаще всего срабатывали">
      {rows.map((row) => {
        const meta = categoryMeta(row.category)
        return (
          <li key={row.code} className={styles.barRow}>
            <span className={styles.barLabel}>
              <CategoryGlyph category={row.category} size={14} />
              <span className={styles.barCode}>{row.code}</span>
            </span>
            <span
              className={styles.barTrack}
              title={`${row.code} · ${meta.label}: ${row.count}`}
              aria-hidden="true"
            >
              <span
                className={styles.barFill}
                style={{
                  "--bar-share": (Number(row.count) || 0) / max,
                  background: `var(--spectrum-${row.category})`
                }}
              />
            </span>
            <span className={styles.barValue}>
              <span className="sr-only">{meta.label}: </span>
              {formatNumber(row.count)}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export default TopSignalsChart
