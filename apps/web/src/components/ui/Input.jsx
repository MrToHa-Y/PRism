import { Eye, EyeOff } from "lucide-react"
import { forwardRef, useId, useState } from "react"
import { cx } from "@/lib/cx.js"
import { describedBy, Field } from "./Field.jsx"
import styles from "./Input.module.css"

export const Input = forwardRef(function Input(
  {
    id,
    label,
    hint,
    error,
    aside,
    size = "md",
    iconLeft,
    suffix,
    mono = false,
    className,
    inputClassName,
    type = "text",
    ...rest
  },
  ref
) {
  const autoId = useId()
  const inputId = id ?? autoId
  return (
    <Field id={inputId} label={label} hint={hint} error={error} aside={aside} className={className}>
      <div
        className={cx(
          styles.control,
          styles[size],
          "ring",
          error && styles.invalid,
          rest.disabled && styles.disabled,
          rest.readOnly && styles.readonly
        )}
      >
        {iconLeft ? <span className={styles.iconLeft}>{iconLeft}</span> : null}
        <input
          ref={ref}
          id={inputId}
          type={type}
          className={cx(styles.input, mono && styles.mono, inputClassName)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, { error, hint })}
          {...rest}
        />
        {suffix ? <span className={styles.suffix}>{suffix}</span> : null}
      </div>
    </Field>
  )
})

export const PasswordInput = forwardRef(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false)
  return (
    <Input
      ref={ref}
      {...props}
      type={visible ? "text" : "password"}
      suffix={
        <button
          type="button"
          className={styles.reveal}
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
          aria-pressed={visible}
          disabled={props.disabled}
        >
          {visible ? (
            <EyeOff size={18} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Eye size={18} strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
      }
    />
  )
})

export default Input
