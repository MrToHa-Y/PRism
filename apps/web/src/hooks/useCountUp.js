import { useEffect, useState } from "react"

export function useCountUp(target, { enabled = true, duration = 800, delay = 0 } = {}) {
  const value = Number(target) || 0
  const [current, setCurrent] = useState(enabled ? 0 : value)

  useEffect(() => {
    if (!enabled) {
      setCurrent(value)
      return undefined
    }
    let frame = 0
    let start = 0
    setCurrent(0)
    const tick = (now) => {
      if (!start) {
        start = now
      }
      const progress = Math.min(Math.max((now - start - delay) / duration, 0), 1)
      const eased = 1 - (1 - progress) ** 3
      setCurrent(Math.round(value * eased))
      if (progress < 1) {
        frame = requestAnimationFrame(tick)
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, enabled, duration, delay])

  return enabled ? current : value
}
