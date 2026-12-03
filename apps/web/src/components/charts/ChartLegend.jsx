import styles from "./Charts.module.css"

export function ChartLegend({ series, values }) {
  return (
    <ul className={styles.legend}>
      {series.map((item) => (
        <li key={item.key} className={styles.legendItem}>
          <span
            className={item.gradient ? styles.swatchSpectrum : styles.swatch}
            style={item.gradient ? undefined : { background: item.color }}
            aria-hidden="true"
          />
          <span>{item.label}</span>
          {values ? <span className={styles.legendValue}>{values[item.key] ?? 0}</span> : null}
        </li>
      ))}
    </ul>
  )
}

export default ChartLegend
