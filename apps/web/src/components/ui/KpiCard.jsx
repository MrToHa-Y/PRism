import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { cx } from "@/lib/cx.js"
import { Skeleton } from "./Skeleton.jsx"
import styles from "./KpiCard.module.css"

export function KpiCard({
  label,
  value,
  unit,
  delta,
  deltaLabel,
  invertDelta = false,
  footer,
  loading = false,
  className
}) {
  const positive = delta > 0
  const good = invertDelta ? !positive : positive
  return (
    <section className={cx("glass", styles.card, className)} aria-busy={loading || undefined}>
      <h3 className={styles.label}>{label}</h3>
      {loading ? (
        <Skeleton height={36} width={96} radius="var(--radius-sm)" />
      ) : (
        <p className={styles.value}>
          <span className="t-kpi">{value}</span>
          {unit ? <span className={styles.unit}>{unit}</span> : null}
        </p>
      )}
      {!loading && Number.isFinite(delta) && delta !== 0 ? (
        <p className={cx(styles.delta, good ? styles.good : styles.bad)}>
          {positive ? (
            <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <ArrowDownRight size={14} strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="tnum">
            {positive ? "+" : "−"}
            {Math.abs(delta)}
          </span>
          {deltaLabel ? <span className={styles.deltaLabel}>{deltaLabel}</span> : null}
        </p>
      ) : null}
      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </section>
  )
}

export default KpiCard
