import { useQuery } from "@tanstack/react-query"
import { listDemoAnalyses } from "@/api/demo.js"
import { qk } from "@/api/queryKeys.js"

export const HERO_PR_SUFFIX = "#427"

export function demoItems(data) {
  if (Array.isArray(data)) {
    return data
  }
  return Array.isArray(data?.data) ? data.data : []
}

export function useDemoList() {
  return useQuery({
    queryKey: qk.demo.list(),
    queryFn: ({ signal }) => listDemoAnalyses({ signal }),
    staleTime: 5 * 60_000
  })
}

export function useDemoLink() {
  const query = useDemoList()
  const items = demoItems(query.data)
  const hero = items.find((item) => item.prKey?.endsWith(HERO_PR_SUFFIX)) ?? items[0]
  return hero ? `/demo/${hero.id}` : "/demo/5"
}
