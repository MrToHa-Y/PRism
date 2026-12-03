import { useEffect } from "react"
import { useLocation } from "react-router"

export function useHashScroll(ready = true) {
  const { hash } = useLocation()
  useEffect(() => {
    if (!ready || !hash) {
      return undefined
    }
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)))
      target?.scrollIntoView({ block: "start" })
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, ready])
}
