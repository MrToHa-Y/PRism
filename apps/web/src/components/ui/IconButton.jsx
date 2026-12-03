import { forwardRef } from "react"
import { cx } from "@/lib/cx.js"
import styles from "./IconButton.module.css"
import { Tooltip } from "./Tooltip.jsx"

export const IconButton = forwardRef(function IconButton(
  {
    label,
    icon,
    size = "md",
    variant = "ghost",
    tooltip = true,
    active = false,
    className,
    ...rest
  },
  ref
) {
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={active || undefined}
      className={cx(
        styles.button,
        styles[size],
        styles[variant],
        active && styles.active,
        "ring",
        className
      )}
      {...rest}
    >
      {icon}
    </button>
  )
  return tooltip ? <Tooltip content={label}>{button}</Tooltip> : button
})

export default IconButton
