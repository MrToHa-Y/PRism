import { CircleAlert, CircleCheck, Info, X } from "lucide-react"
import { useCallback, useEffect, useRef } from "react"
import { cx } from "@/lib/cx.js"
import styles from "./Toast.module.css"

const ICONS = {
  success: CircleCheck,
  danger: CircleAlert,
  info: Info
}

export function Toast({ tone = "info", title, message, action, duration, onDismiss }) {
  const Icon = ICONS[tone] ?? Info
  const timer = useRef(null)
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss

  const stop = useCallback(() => clearTimeout(timer.current), [])
  const start = useCallback(() => {
    clearTimeout(timer.current)
    if (duration > 0) {
      timer.current = setTimeout(() => dismissRef.current(), duration)
    }
  }, [duration])

  useEffect(() => {
    start()
    return stop
  }, [start, stop])

  return (
    <li
      className={cx(styles.toast, styles[tone])}
      role={tone === "danger" ? "alert" : "status"}
      onPointerEnter={stop}
      onPointerLeave={start}
      onFocus={stop}
      onBlur={start}
    >
      <Icon size={18} strokeWidth={1.5} className={styles.icon} aria-hidden="true" />
      <div className={styles.text}>
        {title ? <p className={styles.title}>{title}</p> : null}
        <p className={styles.message}>{message}</p>
      </div>
      {action ? (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            action.onClick()
            onDismiss()
          }}
        >
          {action.label}
        </button>
      ) : null}
      <button
        type="button"
        className={styles.close}
        onClick={onDismiss}
        aria-label="Закрыть уведомление"
      >
        <X size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </li>
  )
}

export default Toast
