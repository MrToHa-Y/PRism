import { cx } from "@/lib/cx.js"
import styles from "./Spinner.module.css"

export function Spinner({ size = 16, label = "Загрузка", className }) {
  return (
    <span
      className={cx(styles.spinner, className)}
      role="status"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" focusable="false">
        <path className={styles.prism} d="M8 2.25 14 13.25H2Z" />
        <path className={styles.sheen} d="M8 2.25 14 13.25H2Z" pathLength="100" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  )
}

export default Spinner
