import { useId } from "react"

export function useSvgId(prefix = "svg") {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
}
