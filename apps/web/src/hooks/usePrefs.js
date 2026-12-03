import { useCallback, useEffect, useState } from "react"
import { getPrefs, setPrefs, subscribePrefs } from "@/lib/theme.js"

export function usePrefs() {
  const [prefs, setState] = useState(() => getPrefs())
  useEffect(() => subscribePrefs(setState), [])
  const update = useCallback((changes) => setPrefs(changes), [])
  return [prefs, update]
}
