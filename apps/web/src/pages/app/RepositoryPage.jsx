import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router"
import { listAnalyses } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { getRepository } from "@/api/repositories.js"
import { getOverview } from "@/api/stats.js"
import { LazyScoreScatterChart } from "@/components/charts/LazyCharts.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { KpiCard } from "@/components/ui/KpiCard.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { Tabs } from "@/components/ui/Tabs.jsx"
import { AnalysesTable } from "@/features/analyses/AnalysesTable.jsx"
import { IntegrationBadge } from "@/features/repositories/RepoCard.jsx"
import { RepositorySettings } from "@/features/repositories/RepositorySettings.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { formatNumber, formatPercent } from "@/lib/format.js"
import page from "../AppPage.module.css"
import ForbiddenPage from "../ForbiddenPage.jsx"
import NotFoundPage from "../NotFoundPage.jsx"
import { PageTitle } from "@/components/layout/PageTitle.jsx"

const TABS = [
  { value: "overview", label: "Обзор", panelId: "repo-panel" },
  { value: "settings", label: "Настройки", panelId: "repo-panel" }
]

export function median(values = []) {
  if (!values.length) {
    return null
  }
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

function thirtyDaysAgo() {
  const date = new Date()
  date.setDate(date.getDate() - 30)
  return date.toISOString().slice(0, 10)
}

export default function RepositoryPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get("tab") === "settings" ? "settings" : "overview"
  const repositoryId = Number(id)
  const from = useMemo(() => thirtyDaysAgo(), [])
  const listParams = {
    repositoryId,
    status: "DONE",
    from,
    limit: 100,
    sort: "createdAt",
    order: "desc"
  }
  const statsParams = { days: 30, repositoryId }

  const query = useQuery({
    queryKey: qk.repositories.detail(id),
    queryFn: ({ signal }) => getRepository(id, { signal })
  })
  const stats = useQuery({
    queryKey: qk.stats.overview(statsParams),
    queryFn: ({ signal }) => getOverview(statsParams, { signal }),
    enabled: Boolean(query.data)
  })
  const recent = useQuery({
    queryKey: qk.analyses.list(listParams),
    queryFn: ({ signal }) => listAnalyses(listParams, { signal }),
    enabled: Boolean(query.data)
  })

  if (query.error?.status === 404 || query.error?.status === 400) {
    return <NotFoundPage />
  }
  if (query.error?.status === 403) {
    return <ForbiddenPage reason="repository" />
  }
  if (query.error) {
    return (
      <div className={page.page}>
        <PageTitle>Репозиторий</PageTitle>
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    )
  }

  const repository = query.data
  const analyses = recent.data?.data ?? []
  const scores = analyses.map((item) => item.score).filter(Number.isFinite)
  const medianScore = median(scores)

  return (
    <div className={page.page}>
      <PageTitle>{repository?.fullName ?? "Репозиторий"}</PageTitle>
      <header className={page.header}>
        <div className={page.heading}>
          {repository ? (
            <>
              <h1 className={page.monoTitle}>{repository.fullName}</h1>
              <div className={page.row}>
                <IntegrationBadge repository={repository} size="md" />
                <span className={page.muted}>
                  Пороги REVIEW от {repository.reviewThreshold}, SLOP от {repository.slopThreshold}
                </span>
              </div>
            </>
          ) : (
            <>
              <Skeleton width={320} height={32} />
              <Skeleton width={200} height={20} />
            </>
          )}
        </div>
      </header>
      <Tabs
        label="Разделы репозитория"
        items={TABS}
        value={tab}
        onChange={(value) =>
          setSearchParams(value === "overview" ? {} : { tab: value }, { replace: true })
        }
      />
      <div id="repo-panel" role="tabpanel" aria-label={tab === "settings" ? "Настройки" : "Обзор"}>
        {!repository ? (
          <Skeleton height={320} radius="var(--radius-lg)" />
        ) : tab === "settings" ? (
          <RepositorySettings
            key={`${repository.id}-${repository.updatedAt}`}
            repository={repository}
            scores={scores}
            isAdmin={isAdmin}
          />
        ) : (
          <div className={page.stack}>
            <div className={page.kpis3}>
              <KpiCard
                label="Анализов за 30 дней"
                value={stats.data ? formatNumber(stats.data.total) : undefined}
                loading={!stats.data}
                delta={stats.data ? stats.data.total - stats.data.previous.total : undefined}
                deltaLabel="к прошлому периоду"
              />
              <KpiCard
                label="Доля SLOP"
                value={stats.data ? Math.round(stats.data.slopShare * 100) : undefined}
                unit="%"
                loading={!stats.data}
                invertDelta
              />
              <KpiCard
                label="Медиана скора"
                value={medianScore === null ? "—" : medianScore}
                loading={recent.isPending}
                footer={
                  <span className={page.muted}>
                    по {formatNumber(scores.length)} анализам ·{" "}
                    {formatPercent(stats.data?.slopShare ?? 0)} SLOP
                  </span>
                }
              />
            </div>
            <GlassCard
              title="Скор по времени"
              description="Завершённые анализы за 30 дней и пороги репозитория"
            >
              {recent.isPending ? (
                <Skeleton height={308} radius="var(--radius-md)" />
              ) : analyses.length ? (
                <LazyScoreScatterChart
                  analyses={analyses}
                  reviewThreshold={repository.reviewThreshold}
                  slopThreshold={repository.slopThreshold}
                  onPointClick={(point) => point?.id && navigate(`/app/analyses/${point.id}`)}
                />
              ) : (
                <EmptyState compact title="За 30 дней анализов нет" />
              )}
            </GlassCard>
            <GlassCard title="Последние анализы">
              <AnalysesTable
                rows={repository.recentAnalyses ?? []}
                onRowClick={(row) => navigate(`/app/analyses/${row.id}`)}
                selectable={false}
                empty={
                  <EmptyState
                    compact
                    title="Анализов пока нет"
                    description="Откройте или обновите PR — анализ появится здесь"
                  />
                }
              />
            </GlassCard>
          </div>
        )}
      </div>
    </div>
  )
}
