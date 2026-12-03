import { X } from "lucide-react"
import { useEffect, useId, useRef } from "react"
import { createPortal } from "react-dom"
import { cx } from "@/lib/cx.js"
import { IconButton } from "./IconButton.jsx"
import styles from "./Modal.module.css"

const FOCUSABLE =
  "a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])"

let openCount = 0

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "sm",
  footer,
  dismissible = true,
  className,
  children
}) {
  const panelRef = useRef(null)
  const titleId = useId()
  const descriptionId = useId()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) {
      return undefined
    }
    const previous = document.activeElement
    openCount += 1
    document.body.style.overflow = "hidden"
    const panel = panelRef.current
    const first = panel?.querySelector("[data-autofocus]") ?? panel?.querySelector(FOCUSABLE)
    ;(first ?? panel)?.focus()

    const onKeyDown = (event) => {
      if (event.key === "Escape" && dismissible) {
        event.stopPropagation()
        onCloseRef.current?.()
        return
      }
      if (event.key !== "Tab" || !panel) {
        return
      }
      const items = [...panel.querySelectorAll(FOCUSABLE)]
      if (!items.length) {
        event.preventDefault()
        return
      }
      const head = items[0]
      const tail = items.at(-1)
      if (event.shiftKey && document.activeElement === head) {
        event.preventDefault()
        tail.focus()
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault()
        head.focus()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      openCount -= 1
      if (openCount === 0) {
        document.body.style.overflow = ""
      }
      previous?.focus?.()
    }
  }, [open, dismissible])

  if (!open) {
    return null
  }

  return createPortal(
    <div className={styles.root}>
      <div
        className={styles.backdrop}
        onClick={dismissible ? onClose : undefined}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cx(styles.panel, styles[size], "glass--modal", className)}
      >
        <header className={styles.header}>
          <div className={styles.heading}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className={styles.description}>
                {description}
              </p>
            ) : null}
          </div>
          {dismissible ? (
            <IconButton
              label="Закрыть"
              size="sm"
              tooltip={false}
              icon={<X size={18} strokeWidth={1.5} />}
              onClick={onClose}
            />
          ) : null}
        </header>
        {children ? <div className={styles.body}>{children}</div> : null}
        {footer ? <footer className={styles.footer}>{footer}</footer> : null}
      </div>
    </div>,
    document.body
  )
}

export default Modal
