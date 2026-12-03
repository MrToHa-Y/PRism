import { cx } from "@/lib/cx.js"
import { statusMeta } from "@/lib/verdict.js"
import styles from "./StatusBadge.module.css"

export function StatusBadge({ status, size = "md", className }) {
  if (status === "DONE") {
    return null
  }
  const meta = statusMeta(status)
  return (
    <span
      className={cx(styles.badge, styles[status?.toLowerCase()], styles[size], className)}
      role="status"
    >
      {status === "RUNNING" ? <span className="live-dot" aria-hidden="true" /> : null}
      {meta.label}
    </span>
  )
}

export default StatusBadge
