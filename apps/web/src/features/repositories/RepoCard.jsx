import { useQuery } from "@tanstack/react-query"
import { GitBranch, PlugZap } from "lucide-react"
import { Link } from "react-router"
import { qk } from "@/api/queryKeys.js"
import { getOverview } from "@/api/stats.js"
import { Badge } from "@/components/ui/Badge.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { cx } from "@/lib/cx.js"
import { formatNumber, formatPercent, formatRelative } from "@/lib/format.js"
import styles from "./Repositories.module.css"

export function integrationLabel(repository) {
  if (repository.isDemo) {
    return "Демо-данные"
  }
  if (repository.installationId) {
    return "GitHub App установлен"
  }
  return "Добавлен вручную"
}

export function IntegrationBadge({ repository, size = "sm" }) {
  const installed = Boolean(repository.installationId)
  return (
    <Badge
      size={size}
      variant={installed ? "filled" : "outline"}
      icon={
        installed ? (
          <span className="live-dot" aria-hidden="true" />
        ) : (
          <PlugZap size={12} strokeWidth={1.75} aria-hidden="true" />
        )
      }
    >
      {integrationLabel(repository)}
    </Badge>
  )
}

export function RepoCard({ repository }) {
  const params = { days: 30, repositoryId: repository.id }
  const stats = useQuery({
    queryKey: qk.stats.overview(params),
    queryFn: ({ signal }) => getOverview(params, { signal }),
    staleTime: 60_000
  })
  return (
    <Link to={`/app/repositories/${repository.id}`} className={cx(styles.card, "ring")}>
      <span className={styles.cardHead}>
        <span className={styles.name}>{repository.fullName}</span>
        <IntegrationBadge repository={repository} />
      </span>
      <span className={styles.meta}>
        <GitBranch size={12} strokeWidth={1.75} aria-hidden="true" />
        {repository.defaultBranch ?? "main"} · обновлён {formatRelative(repository.updatedAt)}
      </span>
      <dl className={styles.stats}>
        <div>
          <dt>За 30 дней</dt>
          <dd>
            {stats.data ? formatNumber(stats.data.total) : <Skeleton width={32} height={20} />}
          </dd>
        </div>
        <div>
          <dt>Доля SLOP</dt>
          <dd>
            {stats.data ? formatPercent(stats.data.slopShare) : <Skeleton width={40} height={20} />}
          </dd>
        </div>
        <div>
          <dt>Всего</dt>
          <dd>{formatNumber(repository.analysesCount ?? 0)}</dd>
        </div>
      </dl>
      <span className={styles.flags}>
        <span>
          Пороги {repository.reviewThreshold} / {repository.slopThreshold}
        </span>
        <span>{repository.autoAnalyze ? "Автоанализ" : "Только вручную"}</span>
        <span>{repository.checkRunEnabled ? "Check Run" : "Без Check Run"}</span>
      </span>
    </Link>
  )
}

export default RepoCard
