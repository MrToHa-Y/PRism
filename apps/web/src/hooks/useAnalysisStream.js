import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { analysisEventsUrl, createStreamTicket } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { useToast } from "@/components/ui/ToastProvider.jsx"

export const RECONNECT_DELAYS = [1000, 2000, 5000]
const FINAL_LLM = new Set(["DONE", "FAILED", "LIMITED", "DISABLED"])

function parse(event) {
  try {
    return JSON.parse(event.data)
  } catch {
    return null
  }
}

export function useAnalysisStream(id, { enabled = true, onDone, onFailed } = {}) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [state, setState] = useState({ connected: false, stage: null, status: null })
  const callbacks = useRef({ onDone, onFailed })
  callbacks.current = { onDone, onFailed }

  useEffect(() => {
    if (!enabled || !id) {
      return undefined
    }
    const key = qk.analyses.detail(id)
    let source = null
    let timer = 0
    let attempt = 0
    let closed = false
    let warned = false
    let finished = false

    const merge = (patch) => {
      queryClient.setQueryData(key, (current) => (current ? { ...current, ...patch } : current))
    }

    const stop = () => {
      closed = true
      clearTimeout(timer)
      source?.close()
      source = null
      setState((current) => ({ ...current, connected: false }))
    }

    const finish = () => {
      finished = true
      stop()
    }

    const scheduleReconnect = () => {
      if (closed || finished) {
        return
      }
      source?.close()
      source = null
      setState((current) => ({ ...current, connected: false }))
      if (!warned) {
        warned = true
        toast.info("Соединение потеряно. Переподключаемся…")
      }
      const delay = RECONNECT_DELAYS[Math.min(attempt, RECONNECT_DELAYS.length - 1)]
      attempt += 1
      timer = setTimeout(connect, delay)
    }

    async function connect() {
      if (closed) {
        return
      }
      let ticket
      try {
        ticket = (await createStreamTicket(id)).ticket
      } catch (error) {
        if (error?.status === 404 || error?.status === 403 || error?.status === 401) {
          finish()
          return
        }
        scheduleReconnect()
        return
      }
      if (closed) {
        return
      }
      source = new EventSource(analysisEventsUrl(id, ticket))
      source.addEventListener("open", () => {
        attempt = 0
        warned = false
        setState((current) => ({ ...current, connected: true }))
      })
      source.addEventListener("snapshot", (event) => {
        const data = parse(event)
        if (!data) {
          return
        }
        merge(data)
        setState((current) => ({ ...current, stage: data.stage, status: data.status }))
      })
      source.addEventListener("status", (event) => {
        const data = parse(event)
        if (!data) {
          return
        }
        merge({ status: data.status, stage: data.stage })
        setState((current) => ({ ...current, stage: data.stage, status: data.status }))
      })
      source.addEventListener("done", (event) => {
        const data = parse(event)
        if (!data) {
          return
        }
        merge({ status: "DONE", stage: "DONE", ...data })
        setState((current) => ({ ...current, stage: "DONE", status: "DONE" }))
        queryClient.invalidateQueries({ queryKey: key })
        queryClient.invalidateQueries({ queryKey: qk.analyses.history(id) })
        callbacks.current.onDone?.(data)
      })
      source.addEventListener("llm", (event) => {
        const data = parse(event)
        if (data) {
          merge(data)
          queryClient.invalidateQueries({ queryKey: key })
          queryClient.invalidateQueries({ queryKey: qk.stats.all() })
        }
        if (!data || FINAL_LLM.has(data.llmStatus)) {
          finish()
        }
      })
      source.addEventListener("failed", (event) => {
        const data = parse(event) ?? {}
        merge({
          status: "FAILED",
          stage: "FAILED",
          errorCode: data.errorCode,
          errorMessage: data.errorMessage
        })
        setState((current) => ({ ...current, stage: "FAILED", status: "FAILED" }))
        callbacks.current.onFailed?.(data)
        finish()
      })
      source.addEventListener("error", () => {
        if (source?.readyState === EventSource.CLOSED || source?.readyState === 0) {
          scheduleReconnect()
        }
      })
    }

    connect()
    return stop
  }, [id, enabled, queryClient, toast])

  return state
}
