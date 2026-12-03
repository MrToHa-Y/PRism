import { cloneElement, useCallback, useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useFloating } from "@/hooks/useFloating.js"
import { cx } from "@/lib/cx.js"
import styles from "./Popover.module.css"

export function Popover({ trigger, children, placement = "bottom-end", label, className, width }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)
  const floatingRef = useRef(null)
  const id = useId()
  const position = useFloating(anchorRef, floatingRef, open, placement)
  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) {
      return undefined
    }
    const onPointer = (event) => {
      if (
        !floatingRef.current?.contains(event.target) &&
        !anchorRef.current?.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    const onKey = (event) => {
      if (event.key === "Escape") {
        setOpen(false)
        anchorRef.current?.focus()
      }
    }
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  useEffect(() => {
    if (open && position) {
      floatingRef.current?.querySelector("[data-autofocus], [role='menuitem'], button, a")?.focus()
    }
  }, [open, position])

  const anchor = cloneElement(trigger, {
    ref: anchorRef,
    "aria-expanded": open,
    "aria-haspopup": "dialog",
    "aria-controls": open ? id : undefined,
    onClick: (event) => {
      trigger.props.onClick?.(event)
      setOpen((value) => !value)
    }
  })

  return (
    <>
      {anchor}
      {open
        ? createPortal(
            <div
              ref={floatingRef}
              id={id}
              role="dialog"
              aria-label={label}
              className={cx(styles.popover, className)}
              style={{
                top: position?.top ?? -9999,
                left: position?.left ?? -9999,
                width,
                visibility: position ? "visible" : "hidden"
              }}
            >
              {typeof children === "function" ? children({ close }) : children}
            </div>,
            document.body
          )
        : null}
    </>
  )
}

export function MenuItem({ icon, children, danger = false, className, ...rest }) {
  return (
    <button
      type="button"
      role="menuitem"
      className={cx(styles.item, danger && styles.danger, className)}
      {...rest}
    >
      {icon ? <span className={styles.itemIcon}>{icon}</span> : null}
      <span>{children}</span>
    </button>
  )
}

export function MenuSeparator() {
  return <div role="separator" className={styles.separator} />
}

export default Popover
