import { useQuery } from "@tanstack/react-query"
import { Link } from "react-router"
import { getHistory } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { SpectrumBar } from "@/components/prism/SpectrumBar.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { StatusBadge } from "@/components/ui/StatusBadge.jsx"
import { cx } from "@/lib/cx.js"
import { formatDate, formatRelative, formatScorePoints, shortSha } from "@/lib/format.js"
import styles from "./Report.module.css"

export function PrHistory({ analysisId }) {
  const query = useQuery({
    queryKey: qk.analyses.history(analysisId),
    queryFn: ({ signal }) => getHistory(analysisId, { signal })
  })
  const items = query.data ?? []
  return (
    <GlassCard
      title="История по коммитам"
      description="Каждый новый коммит PR — новый анализ. Так видно, исправил ли автор замечания"
    >
      {query.error ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} compact />
      ) : query.isPending ? (
        <div className={styles.timeline}>
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      ) : (
        <ol className={styles.timeline}>
          {items.map((item) => {
            const current = Number(item.id) === Number(analysisId)
            return (
              <li key={item.id} className={cx(styles.node, current && styles.nodeCurrent)}>
                <span className={styles.nodeDot} aria-hidden="true" />
                <Link
                  to={`/app/analyses/${item.id}`}
                  className={cx(styles.nodeLink, "ring")}
                  aria-current={current ? "page" : undefined}
                >
                  <span className={styles.nodeSha}>{shortSha(item.headSha)}</span>
                  <span className={styles.nodeBar}>
                    {item.status === "DONE" ? (
                      <SpectrumBar
                        score={item.score}
                        categoryPoints={item.categoryPoints}
                        withTooltip={false}
                        showScore={false}
                      />
                    ) : (
                      <StatusBadge status={item.status} size="sm" />
                    )}
                  </span>
                  <span className={styles.nodeScore}>
                    {item.status === "DONE" ? formatScorePoints(item.score) : "—"}
                  </span>
                  <time
                    className={styles.nodeTime}
                    dateTime={item.createdAt}
                    title={formatDate(item.createdAt)}
                  >
                    {current ? "текущий" : formatRelative(item.createdAt)}
                  </time>
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </GlassCard>
  )
}

export default PrHistory
