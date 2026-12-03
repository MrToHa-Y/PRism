import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useFloating } from "@/hooks/useFloating.js"
import styles from "./Tooltip.module.css"

const DELAY = 400

export function Tooltip({ content, placement = "top", children }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)
  const floatingRef = useRef(null)
  const timer = useRef(null)
  const id = useId()
  const position = useFloating(anchorRef, floatingRef, open, placement)

  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!open) {
      return undefined
    }
    const onKey = (event) => {
      if (event.key === "Escape") {
        setOpen(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  if (!content || !isValidElement(children)) {
    return children
  }

  const show = (delay) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(true), delay)
  }
  const hide = () => {
    clearTimeout(timer.current)
    setOpen(false)
  }
  const chain = (name, handler) => (event) => {
    children.props[name]?.(event)
    handler(event)
  }

  const trigger = cloneElement(children, {
    ref: (node) => {
      anchorRef.current = node
      const { ref } = children.props
      if (typeof ref === "function") {
        ref(node)
      } else if (ref) {
        ref.current = node
      }
    },
    "aria-describedby": open ? id : children.props["aria-describedby"],
    onPointerEnter: chain(
      "onPointerEnter",
      (event) => event.pointerType === "mouse" && show(DELAY)
    ),
    onPointerLeave: chain("onPointerLeave", hide),
    onFocus: chain("onFocus", (event) => event.target.matches?.(":focus-visible") && show(0)),
    onBlur: chain("onBlur", hide),
    onClick: chain("onClick", hide)
  })

  return (
    <>
      {trigger}
      {open
        ? createPortal(
            <div
              ref={floatingRef}
              id={id}
              role="tooltip"
              className={styles.tooltip}
              data-side={position?.side ?? placement}
              style={{
                top: position?.top ?? -9999,
                left: position?.left ?? -9999,
                "--arrow": `${position?.arrow ?? 0}px`,
                visibility: position ? "visible" : "hidden"
              }}
            >
              {content}
            </div>,
            document.body
          )
        : null}
    </>
  )
}

export default Tooltip
