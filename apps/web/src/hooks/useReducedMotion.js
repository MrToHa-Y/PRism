import { useEffect, useState } from "react"
import { getPrefs, subscribePrefs } from "@/lib/theme.js"

const QUERY = "(prefers-reduced-motion: reduce)"

function systemPrefersReduced() {
  return typeof window !== "undefined" && window.matchMedia?.(QUERY).matches === true
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => systemPrefersReduced() || getPrefs().reducedMotion)

  useEffect(() => {
    const media = window.matchMedia?.(QUERY)
    const update = () => setReduced(systemPrefersReduced() || getPrefs().reducedMotion)
    media?.addEventListener?.("change", update)
    const unsubscribe = subscribePrefs(update)
    return () => {
      media?.removeEventListener?.("change", update)
      unsubscribe()
    }
  }, [])

  return reduced
}
