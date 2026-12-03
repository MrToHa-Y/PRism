import { useCallback, useEffect, useState } from "react"

export function useCountdown() {
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (until <= Date.now()) {
      return undefined
    }
    const timer = setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= until) {
        clearInterval(timer)
      }
    }, 250)
    return () => clearInterval(timer)
  }, [until])

  const start = useCallback((seconds) => {
    const current = Date.now()
    setNow(current)
    setUntil(current + seconds * 1000)
  }, [])

  const remaining = Math.max(0, Math.ceil((until - now) / 1000))
  return { remaining, active: remaining > 0, start }
}
