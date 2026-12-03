import { useEffect, useRef } from "react"

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"])

function isTyping(target) {
  return Boolean(target && (TYPING_TAGS.has(target.tagName) || target.isContentEditable))
}

function matches(event, combo) {
  const parts = combo.toLowerCase().split("+")
  const key = parts.at(-1)
  const wantsMod = parts.includes("mod")
  const hasMod = event.ctrlKey || event.metaKey
  if (wantsMod !== hasMod) {
    return false
  }
  if (parts.includes("shift") !== event.shiftKey) {
    return false
  }
  return event.key.toLowerCase() === key || event.code.toLowerCase() === `key${key}`
}

export function useHotkeys(bindings, { enabled = true } = {}) {
  const ref = useRef(bindings)
  ref.current = bindings

  useEffect(() => {
    if (!enabled) {
      return undefined
    }
    function onKeyDown(event) {
      for (const [combo, handler] of Object.entries(ref.current)) {
        if (!matches(event, combo)) {
          continue
        }
        if (!combo.includes("mod") && isTyping(event.target)) {
          continue
        }
        event.preventDefault()
        handler(event)
        return
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [enabled])
}
