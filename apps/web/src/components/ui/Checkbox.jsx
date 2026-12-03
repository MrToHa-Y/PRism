import { forwardRef, useEffect, useId, useRef } from "react"
import { cx } from "@/lib/cx.js"
import styles from "./Checkbox.module.css"

export const Checkbox = forwardRef(function Checkbox(
  { id, label, description, indeterminate = false, className, type = "checkbox", ...rest },
  ref
) {
  const autoId = useId()
  const inputId = id ?? autoId
  const innerRef = useRef(null)

  useEffect(() => {
    if (innerRef.current) {
      innerRef.current.indeterminate = indeterminate
    }
  }, [indeterminate])

  const setRefs = (node) => {
    innerRef.current = node
    if (typeof ref === "function") {
      ref(node)
    } else if (ref) {
      ref.current = node
    }
  }

  return (
    <label
      htmlFor={inputId}
      className={cx(styles.root, rest.disabled && styles.disabled, className)}
    >
      <input ref={setRefs} id={inputId} type={type} className={styles.input} {...rest} />
      <span className={cx(styles.box, type === "radio" && styles.radio)} aria-hidden="true">
        {type === "radio" ? (
          <span className={styles.dot} />
        ) : (
          <svg viewBox="0 0 16 16" width="16" height="16">
            <path className={styles.check} d="M4 8.25 6.75 11 12 5.25" />
            <path className={styles.dash} d="M4.5 8h7" />
          </svg>
        )}
      </span>
      {label || description ? (
        <span className={styles.text}>
          {label ? <span className={styles.label}>{label}</span> : null}
          {description ? <span className={styles.description}>{description}</span> : null}
        </span>
      ) : null}
    </label>
  )
})

export function Radio(props) {
  return <Checkbox {...props} type="radio" />
}

export default Checkbox
