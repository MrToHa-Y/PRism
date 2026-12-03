import { useQuery } from "@tanstack/react-query"
import { qk } from "@/api/queryKeys.js"

function useCached(queryKey) {
  return useQuery({ queryKey, queryFn: () => null, enabled: false }).data
}

export function RepositoryCrumb({ id }) {
  const repository = useCached(qk.repositories.detail(id))
  return repository?.fullName ?? `Репозиторий #${id}`
}

export function AnalysisCrumb({ id }) {
  const analysis = useCached(qk.analyses.detail(id))
  return analysis?.prKey ?? `Анализ #${id}`
}
