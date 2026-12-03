import { forwardRef } from "react"
import { Link } from "react-router"
import { cx } from "@/lib/cx.js"
import styles from "./Button.module.css"
import { Spinner } from "./Spinner.jsx"

export const Button = forwardRef(function Button(
  {
    variant = "secondary",
    size = "md",
    spectral = true,
    loading = false,
    disabled = false,
    fullWidth = false,
    iconLeft,
    iconRight,
    to,
    href,
    type = "button",
    className,
    children,
    ...rest
  },
  ref
) {
  const classes = cx(
    styles.button,
    styles[variant],
    styles[size],
    "ring",
    variant === "primary" && spectral && "spectral-border",
    fullWidth && styles.full,
    loading && styles.loading,
    className
  )
  const content = (
    <>
      <span className={styles.content}>
        {iconLeft ? <span className={styles.icon}>{iconLeft}</span> : null}
        {children ? <span className={styles.label}>{children}</span> : null}
        {iconRight ? <span className={styles.icon}>{iconRight}</span> : null}
      </span>
      {loading ? (
        <span className={styles.spinner}>
          <Spinner size={size === "lg" ? 18 : 16} label="Выполняется" />
        </span>
      ) : null}
    </>
  )
  if (to && !disabled) {
    return (
      <Link ref={ref} to={to} className={classes} {...rest}>
        {content}
      </Link>
    )
  }
  if (href && !disabled) {
    return (
      <a ref={ref} href={href} className={classes} {...rest}>
        {content}
      </a>
    )
  }
  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {content}
    </button>
  )
})

export default Button
