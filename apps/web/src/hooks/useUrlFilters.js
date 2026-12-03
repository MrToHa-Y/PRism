import { useCallback, useMemo } from "react"
import { useSearchParams } from "react-router"

export const FILTER_KEYS = [
  "view",
  "verdict",
  "repositoryId",
  "author",
  "minScore",
  "maxScore",
  "decision",
  "status",
  "trigger",
  "q",
  "from",
  "to",
  "sort",
  "order",
  "page",
  "limit",
  "days"
]

const NUMERIC = new Set(["repositoryId", "minScore", "maxScore", "page", "limit"])
const LIST = new Set(["verdict"])

function readValue(key, raw) {
  if (raw === null || raw === "") {
    return undefined
  }
  if (LIST.has(key)) {
    return raw.split(",").filter(Boolean)
  }
  if (NUMERIC.has(key)) {
    const value = Number(raw)
    return Number.isFinite(value) ? value : undefined
  }
  return raw
}

function writeValue(value) {
  if (value === undefined || value === null || value === "") {
    return null
  }
  if (Array.isArray(value)) {
    return value.length ? value.join(",") : null
  }
  return String(value)
}

export function useUrlFilters(defaults = {}) {
  const [params, setParams] = useSearchParams()

  const filters = useMemo(() => {
    const result = { ...defaults }
    for (const key of FILTER_KEYS) {
      const value = readValue(key, params.get(key))
      if (value !== undefined) {
        result[key] = value
      }
    }
    return result
  }, [params, defaults])

  const setFilters = useCallback(
    (patch, { resetPage = true } = {}) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(patch)) {
            const written = writeValue(value)
            if (written === null || written === writeValue(defaults[key])) {
              next.delete(key)
            } else {
              next.set(key, written)
            }
          }
          if (resetPage && !("page" in patch)) {
            next.delete("page")
          }
          return next
        },
        { replace: true }
      )
    },
    [setParams, defaults]
  )

  const replaceFilters = useCallback(
    (values) => {
      const next = new URLSearchParams()
      for (const [key, value] of Object.entries(values)) {
        const written = writeValue(value)
        if (written !== null && written !== writeValue(defaults[key])) {
          next.set(key, written)
        }
      }
      setParams(next, { replace: true })
    },
    [setParams, defaults]
  )

  return { filters, setFilters, replaceFilters }
}
