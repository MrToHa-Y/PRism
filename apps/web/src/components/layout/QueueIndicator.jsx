import { useQuery } from "@tanstack/react-query"
import { listAnalyses } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { Popover } from "@/components/ui/Popover.jsx"
import { cx } from "@/lib/cx.js"
import { formatNumber } from "@/lib/format.js"
import styles from "./QueueIndicator.module.css"

const REFRESH = 15_000

function useStatusCount(status) {
  const filters = { status, limit: 1 }
  return useQuery({
    queryKey: qk.analyses.list(filters),
    queryFn: ({ signal }) => listAnalyses(filters, { signal }),
    select: (data) => data?.meta?.total ?? 0,
    refetchInterval: REFRESH,
    staleTime: REFRESH
  })
}

export function QueueIndicator() {
  const queued = useStatusCount("QUEUED")
  const running = useStatusCount("RUNNING")
  const failed = useStatusCount("FAILED")
  const waiting = queued.data ?? 0
  const active = running.data ?? 0
  const busy = active > 0
  const total = waiting + active

  return (
    <Popover
      label="Очередь анализов"
      width={240}
      trigger={
        <button
          type="button"
          className={cx(styles.trigger, busy && styles.busy, "ring")}
          aria-label={`Очередь анализов: ${total}`}
        >
          <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            aria-hidden="true"
            className={styles.glyph}
          >
            <path className={styles.prism} d="M8 2.25 14 13.25H2Z" />
            <path className={styles.sheen} d="M8 2.25 14 13.25H2Z" pathLength="100" />
          </svg>
          <span className={styles.count}>{formatNumber(total)}</span>
        </button>
      }
    >
      <div className={styles.panel}>
        <p className={styles.heading}>Очередь анализов</p>
        <dl className={styles.list}>
          <div>
            <dt>В очереди</dt>
            <dd>{formatNumber(waiting)}</dd>
          </div>
          <div>
            <dt>{busy ? <span className="live-dot" aria-hidden="true" /> : null}В работе</dt>
            <dd>{formatNumber(active)}</dd>
          </div>
          <div>
            <dt>Не удались</dt>
            <dd className={cx((failed.data ?? 0) > 0 && styles.failed)}>
              {formatNumber(failed.data ?? 0)}
            </dd>
          </div>
        </dl>
      </div>
    </Popover>
  )
}

export default QueueIndicator
