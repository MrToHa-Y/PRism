const STORAGE_KEY = "prism:prefs"
const DEFAULTS = { projector: false, reducedMotion: false, density: "comfortable" }
const listeners = new Set()

function readStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function getPrefs() {
  const stored = readStorage()
  return {
    projector: stored.projector === true,
    reducedMotion: stored.reducedMotion === true,
    density: stored.density === "compact" ? "compact" : DEFAULTS.density
  }
}

export function applyTheme(prefs = getPrefs(), root = document.documentElement) {
  root.classList.toggle("theme-projector", prefs.projector)
  root.classList.toggle("reduce-motion", prefs.reducedMotion)
  root.dataset.density = prefs.density
}

export function setPrefs(changes) {
  const next = { ...getPrefs(), ...changes }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    return next
  } finally {
    applyTheme(next)
    listeners.forEach((listener) => listener(next))
  }
  return next
}

export function subscribePrefs(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
