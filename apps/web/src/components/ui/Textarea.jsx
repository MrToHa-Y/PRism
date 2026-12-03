import { forwardRef, useCallback, useEffect, useId, useRef } from "react"
import { cx } from "@/lib/cx.js"
import { describedBy, Field } from "./Field.jsx"
import styles from "./Textarea.module.css"

const LINE = 22
const PADDING = 20

export const Textarea = forwardRef(function Textarea(
  {
    id,
    label,
    hint,
    error,
    aside,
    minRows = 3,
    maxRows = 12,
    maxLength,
    value = "",
    className,
    onChange,
    ...rest
  },
  ref
) {
  const autoId = useId()
  const inputId = id ?? autoId
  const innerRef = useRef(null)

  const resize = useCallback(() => {
    const node = innerRef.current
    if (!node) {
      return
    }
    node.style.height = "auto"
    const height = Math.min(
      Math.max(node.scrollHeight, minRows * LINE + PADDING),
      maxRows * LINE + PADDING
    )
    node.style.height = `${height}px`
  }, [minRows, maxRows])

  useEffect(resize, [value, resize])

  const setRefs = (node) => {
    innerRef.current = node
    if (typeof ref === "function") {
      ref(node)
    } else if (ref) {
      ref.current = node
    }
  }

  return (
    <Field
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      aside={aside}
      className={className}
      counter={maxLength ? `${String(value).length} / ${maxLength}` : null}
    >
      <div
        className={cx(
          styles.control,
          "ring",
          error && styles.invalid,
          rest.disabled && styles.disabled
        )}
      >
        <textarea
          ref={setRefs}
          id={inputId}
          rows={minRows}
          value={value}
          maxLength={maxLength}
          onChange={onChange}
          className={styles.textarea}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, { error, hint })}
          {...rest}
        />
      </div>
    </Field>
  )
})

export default Textarea
