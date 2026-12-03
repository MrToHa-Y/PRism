import { useCallback, useLayoutEffect, useState } from "react"

const GAP = 8
const EDGE = 8

function place(anchor, floating, placement) {
  const a = anchor.getBoundingClientRect()
  const f = floating.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  let side = placement.split("-")[0]
  const align = placement.split("-")[1] ?? "center"
  if (side === "top" && a.top - f.height - GAP < EDGE) {
    side = "bottom"
  } else if (
    side === "bottom" &&
    a.bottom + f.height + GAP > vh - EDGE &&
    a.top - f.height - GAP >= EDGE
  ) {
    side = "top"
  }
  let top
  let left
  if (side === "top" || side === "bottom") {
    top = side === "top" ? a.top - f.height - GAP : a.bottom + GAP
    if (align === "start") {
      left = a.left
    } else if (align === "end") {
      left = a.right - f.width
    } else {
      left = a.left + a.width / 2 - f.width / 2
    }
  } else {
    left = side === "left" ? a.left - f.width - GAP : a.right + GAP
    top = a.top + a.height / 2 - f.height / 2
  }
  left = Math.min(Math.max(left, EDGE), vw - f.width - EDGE)
  top = Math.min(Math.max(top, EDGE), vh - f.height - EDGE)
  const arrow =
    side === "top" || side === "bottom" ? a.left + a.width / 2 - left : a.top + a.height / 2 - top
  return { top: Math.round(top), left: Math.round(left), side, arrow: Math.round(arrow) }
}

export function useFloating(anchorRef, floatingRef, open, placement = "top") {
  const [position, setPosition] = useState(null)

  const update = useCallback(() => {
    if (anchorRef.current && floatingRef.current) {
      setPosition(place(anchorRef.current, floatingRef.current, placement))
    }
  }, [anchorRef, floatingRef, placement])

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null)
      return undefined
    }
    update()
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update, true)
    }
  }, [open, update])

  return position
}
