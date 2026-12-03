import { CircleAlert } from "lucide-react"
import { cx } from "@/lib/cx.js"
import styles from "./Field.module.css"

export function Field({ id, label, hint, error, aside, counter, className, children }) {
  return (
    <div className={cx(styles.field, className)}>
      {label || aside ? (
        <div className={styles.head}>
          {label ? (
            <label htmlFor={id} className={styles.label}>
              {label}
            </label>
          ) : null}
          {aside ? <span className={styles.aside}>{aside}</span> : null}
        </div>
      ) : null}
      {children}
      {error || hint || counter ? (
        <div className={styles.foot}>
          {error ? (
            <p id={`${id}-error`} className={styles.error} role="alert">
              <CircleAlert size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{error}</span>
            </p>
          ) : hint ? (
            <p id={`${id}-hint`} className={styles.hint}>
              {hint}
            </p>
          ) : (
            <span />
          )}
          {counter ? <span className={styles.counter}>{counter}</span> : null}
        </div>
      ) : null}
    </div>
  )
}

export function describedBy(id, { error, hint }) {
  if (error) {
    return `${id}-error`
  }
  return hint ? `${id}-hint` : undefined
}

export default Field
