import styles from "./Charts.module.css"

export function ChartTooltip({ active, payload, label, title, series, total = true }) {
  if (!active || !payload?.length) {
    return null
  }
  const values = new Map(
    payload.map((item) => [item.dataKey ?? item.name, Number(item.value) || 0])
  )
  const rows = series
    ? series.map((item) => ({ ...item, value: values.get(item.key) ?? 0 }))
    : payload.map((item) => ({
        key: item.name,
        label: item.name,
        color: item.color,
        value: item.value
      }))
  const sum = rows.reduce((acc, row) => acc + row.value, 0)
  return (
    <div className={styles.tooltip}>
      <p className={styles.tooltipTitle}>{title ? title(label) : label}</p>
      <ul className={styles.tooltipRows}>
        {[...rows].reverse().map((row) => (
          <li key={row.key} className={styles.tooltipRow}>
            <span
              className={row.gradient ? styles.swatchSpectrum : styles.swatch}
              style={row.gradient ? undefined : { background: row.color }}
              aria-hidden="true"
            />
            <span className={styles.tooltipLabel}>{row.label}</span>
            <span className={styles.tooltipValue}>{row.value}</span>
          </li>
        ))}
      </ul>
      {total ? (
        <p className={styles.tooltipTotal}>
          <span>Всего</span>
          <span className={styles.tooltipValue}>{sum}</span>
        </p>
      ) : null}
    </div>
  )
}

export default ChartTooltip
