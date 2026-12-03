import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useState } from "react"
import { createInboxTicket, inboxEventsUrl } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { RECONNECT_DELAYS } from "./useAnalysisStream.js"

function parse(event) {
  try {
    return JSON.parse(event.data)
  } catch {
    return null
  }
}

export function useInboxStream({ enabled = true } = {}) {
  const queryClient = useQueryClient()
  const [newIds, setNewIds] = useState([])
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!enabled) {
      return undefined
    }
    let source = null
    let timer = 0
    let attempt = 0
    let closed = false

    const reconnect = () => {
      if (closed) {
        return
      }
      source?.close()
      source = null
      setConnected(false)
      const delay = RECONNECT_DELAYS[Math.min(attempt, RECONNECT_DELAYS.length - 1)]
      attempt += 1
      timer = setTimeout(connect, delay)
    }

    async function connect() {
      let ticket
      try {
        ticket = (await createInboxTicket()).ticket
      } catch (error) {
        if (error?.status === 404 || error?.status === 401) {
          return
        }
        reconnect()
        return
      }
      if (closed) {
        return
      }
      source = new EventSource(inboxEventsUrl(ticket))
      source.addEventListener("open", () => {
        attempt = 0
        setConnected(true)
      })
      source.addEventListener("analysis.created", (event) => {
        const data = parse(event)
        if (data?.id) {
          setNewIds((current) => (current.includes(data.id) ? current : [...current, data.id]))
        }
      })
      source.addEventListener("analysis.updated", (event) => {
        const data = parse(event)
        if (!data?.id) {
          return
        }
        queryClient.setQueriesData({ queryKey: qk.analyses.all() }, (current) => {
          if (!current?.data || !Array.isArray(current.data)) {
            return current
          }
          return {
            ...current,
            data: current.data.map((row) => (row.id === data.id ? { ...row, ...data } : row))
          }
        })
        if (data.status === "DONE" || data.status === "FAILED") {
          queryClient.invalidateQueries({ queryKey: qk.stats.all() })
        }
      })
      source.addEventListener("error", () => {
        if (source?.readyState !== EventSource.OPEN) {
          reconnect()
        }
      })
    }

    connect()
    return () => {
      closed = true
      clearTimeout(timer)
      source?.close()
    }
  }, [enabled, queryClient])

  const reset = useCallback(() => setNewIds([]), [])

  return { newIds, newCount: newIds.length, connected, reset }
}
