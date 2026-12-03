import { lazy, Suspense } from "react"
import { Skeleton } from "@/components/ui/Skeleton.jsx"

const VerdictTrend = lazy(() => import("./VerdictTrendChart.jsx"))
const Decisions = lazy(() => import("./DecisionsDonut.jsx"))
const ScoreScatter = lazy(() => import("./ScoreScatterChart.jsx"))

export function LazyVerdictTrendChart(props) {
  return (
    <Suspense fallback={<Skeleton height={(props.height ?? 280) + 28} radius="var(--radius-md)" />}>
      <VerdictTrend {...props} />
    </Suspense>
  )
}

export function LazyDecisionsDonut(props) {
  const size = props.size ?? 176
  return (
    <Suspense fallback={<Skeleton height={size + 152} radius="var(--radius-md)" />}>
      <Decisions {...props} />
    </Suspense>
  )
}

export function LazyScoreScatterChart(props) {
  return (
    <Suspense fallback={<Skeleton height={(props.height ?? 280) + 28} radius="var(--radius-md)" />}>
      <ScoreScatter {...props} />
    </Suspense>
  )
}
