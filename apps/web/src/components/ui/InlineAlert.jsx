import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react"
import { cx } from "@/lib/cx.js"
import styles from "./InlineAlert.module.css"

const ICONS = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert
}

export function InlineAlert({ tone = "info", title, action, className, children }) {
  const Icon = ICONS[tone] ?? Info
  return (
    <div
      className={cx(styles.alert, styles[tone], className)}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon size={18} strokeWidth={1.5} className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        {title ? <p className={styles.title}>{title}</p> : null}
        {children ? <div className={styles.text}>{children}</div> : null}
      </div>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  )
}

export default InlineAlert
