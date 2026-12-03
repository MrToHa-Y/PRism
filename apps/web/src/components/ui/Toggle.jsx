import { useId } from "react"
import { cx } from "@/lib/cx.js"
import styles from "./Toggle.module.css"

export function Toggle({
  id,
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
  ...rest
}) {
  const autoId = useId()
  const toggleId = id ?? autoId
  return (
    <div className={cx(styles.root, disabled && styles.disabled, className)}>
      {label || description ? (
        <label htmlFor={toggleId} className={styles.text}>
          {label ? <span className={styles.label}>{label}</span> : null}
          {description ? <span className={styles.description}>{description}</span> : null}
        </label>
      ) : null}
      <button
        id={toggleId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={styles.track}
        onClick={() => onChange(!checked)}
        {...rest}
      >
        <span className={styles.thumb} />
      </button>
    </div>
  )
}

export default Toggle
