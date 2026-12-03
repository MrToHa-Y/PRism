import { useEffect, useState } from "react"
import { useReducedMotion } from "./useReducedMotion.js"

let webgl2Support = null

export function supportsWebgl2() {
  if (webgl2Support !== null) {
    return webgl2Support
  }
  try {
    const canvas = document.createElement("canvas")
    const context = canvas.getContext("webgl2")
    webgl2Support = Boolean(context)
    context?.getExtension("WEBGL_lose_context")?.loseContext()
  } catch {
    webgl2Support = false
  }
  return webgl2Support
}

function wideEnough(minWidth) {
  return typeof window !== "undefined" && window.innerWidth >= minWidth
}

export function useCanRenderWebgl({ minWidth = 0, allowReducedMotion = false } = {}) {
  const reduced = useReducedMotion()
  const [wide, setWide] = useState(() => wideEnough(minWidth))

  useEffect(() => {
    const update = () => setWide(wideEnough(minWidth))
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [minWidth])

  if (!allowReducedMotion && reduced) {
    return false
  }
  return wide && supportsWebgl2()
}
