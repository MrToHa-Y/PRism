import { useQuery } from "@tanstack/react-query"
import { createContext, useMemo } from "react"
import { qk } from "@/api/queryKeys.js"
import { getConfig } from "@/api/system.js"

const FALLBACK_FLAGS = {
  AUTH_REFRESH: true,
  GITHUB_APP: false,
  QUEUE_ENABLED: false,
  LLM_ENABLED: false,
  CHECK_RUNS: false,
  METRICS_ENABLED: false,
  DEMO_MODE: false
}

export const ConfigContext = createContext(null)

export function ConfigProvider({ children }) {
  const query = useQuery({
    queryKey: qk.config(),
    queryFn: ({ signal }) => getConfig({ signal }),
    staleTime: 0,
    gcTime: Infinity,
    retry: 2,
    retryDelay: (attempt) => 1000 * 2 ** attempt
  })

  const value = useMemo(() => {
    const config = query.data ?? null
    return {
      config,
      flags: { ...FALLBACK_FLAGS, ...(config?.flags ?? {}) },
      githubMode: config?.githubMode ?? "fixtures",
      version: config?.version ?? null,
      demoMode: config?.demoMode ?? false,
      appSlug: config?.appSlug ?? null,
      isLoading: query.isPending,
      retrying: query.isPending && query.failureCount > 0,
      error: query.error ?? null
    }
  }, [query.data, query.isPending, query.failureCount, query.error])

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>
}
