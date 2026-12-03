import { QueryClient } from "@tanstack/react-query"

export function shouldRetry(failureCount, error) {
  return (error?.status ?? 0) >= 500 && failureCount < 2
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        staleTime: 30_000,
        refetchOnWindowFocus: false
      },
      mutations: {
        retry: false
      }
    }
  })
}
