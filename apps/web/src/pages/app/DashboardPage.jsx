import { useQuery } from "@tanstack/react-query"
import { ArrowRight } from "lucide-react"
import { useNavigate } from "react-router"
import { listAnalyses } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { listRepositories } from "@/api/repositories.js"
import { getOverview, getTrends } from "@/api/stats.js"
import { LazyDecisionsDonut, LazyVerdictTrendChart } from "@/components/charts/LazyCharts.jsx"
import { Sparkline } from "@/components/charts/Sparkline.jsx"
import { TopSignalsChart } from "@/components/charts/TopSignalsChart.jsx"
import { SpectrumBar } from "@/components/prism/SpectrumBar.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { KpiCard } from "@/components/ui/KpiCard.jsx"
import { SegmentedControl } from "@/components/ui/SegmentedControl.jsx"
import { Select } from "@/components/ui/Select.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { AnalysesTable } from "@/features/analyses/AnalysesTable.jsx"
import { useCountUp } from "@/hooks/useCountUp.js"
import { useReducedMotion } from "@/hooks/useReducedMotion.js"
import { useUrlFilters } from "@/hooks/useUrlFilters.js"
import { formatNumber, formatPercent, plural } from "@/lib/format.js"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./DashboardPage.module.css"

const PERIODS = [
  { value: "7", label: "7 дней" },
  { value: "30", label: "30 дней" },
  { value: "90", label: "90 дней" }
]

const NO_DEFAULTS = {}

export const PENDING_LINK =
  "/app/analyses?view=pending&decision=PENDING&verdict=REVIEW,SLOP&status=DONE"

export function percentDelta(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) {
    return undefined
  }
  return Math.round((current - previous) * 100)
}

function AnimatedNumber({ value, format = formatNumber }) {
  const reducedMotion = useReducedMotion()
  const current = useCountUp(value, { enabled: !reducedMotion, duration: 800 })
  return format(current)
}

function sumPoints(categoryPoints = {}) {
  return Object.values(categoryPoints).reduce((sum, value) => sum + (Number(value) || 0), 0)
}

function DashboardSkeleton() {
  return (
    <>
      <div className={styles.kpis}>
        {[0, 1, 2, 3].map((index) => (
          <KpiCard key={index} label=" " loading />
        ))}
      </div>
      <div className={styles.row}>
        <Skeleton className={styles.wide} height={392} radius="var(--radius-lg)" />
        <Skeleton className={styles.narrow} height={392} radius="var(--radius-lg)" />
      </div>
    </>
  )
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const { filters, setFilters } = useUrlFilters(NO_DEFAULTS)
  const days = ["7", "30", "90"].includes(filters.days) ? Number(filters.days) : 30
  const repositoryId = filters.repositoryId
  const params = repositoryId ? { days, repositoryId } : { days }
  const latestParams = { limit: 6, sort: "createdAt", order: "desc", repositoryId }

  const overview = useQuery({
    queryKey: qk.stats.overview(params),
    queryFn: ({ signal }) => getOverview(params, { signal })
  })
  const trends = useQuery({
    queryKey: qk.stats.trends(params),
    queryFn: ({ signal }) => getTrends(params, { signal })
  })
  const latest = useQuery({
    queryKey: qk.analyses.list(latestParams),
    queryFn: ({ signal }) => listAnalyses(latestParams, { signal })
  })
  const repositories = useQuery({
    queryKey: qk.repositories.list({ limit: 100 }),
    queryFn: ({ signal }) => listRepositories({ limit: 100 }, { signal }),
    staleTime: 60_000
  })

  const stats = overview.data
  const trendData = Array.isArray(trends.data) ? trends.data : []
  const repoList = repositories.data?.data ?? []
  const nothingYet =
    !repositoryId && latest.data && (latest.data.meta?.total ?? latest.data.data?.length) === 0

  const header = (
    <header className={styles.header}>
      <h1 className={styles.title}>Дашборд</h1>
      <div className={styles.controls}>
        <SegmentedControl
          label="Период"
          size="sm"
          items={PERIODS}
          value={String(days)}
          onChange={(value) => setFilters({ days: value }, { resetPage: false })}
        />
        <Select
          size="sm"
          className={styles.repoSelect}
          value={repositoryId ?? ""}
          onChange={(value) =>
            setFilters(
              { repositoryId: value === "" ? undefined : Number(value) },
              { resetPage: false }
            )
          }
          options={[
            { value: "", label: "Все репозитории" },
            ...repoList.map((repo) => ({ value: repo.id, label: repo.fullName }))
          ]}
        />
      </div>
    </header>
  )

  if (nothingYet) {
    return (
      <div className={styles.page}>
        <PageTitle>Дашборд</PageTitle>
        {header}
        <EmptyState
          title="Пока ни одного анализа"
          description="Подключите GitHub App — PRism начнёт проверять новые PR сам. Или проанализируйте PR по ссылке"
          action={
            <div className={styles.emptyActions}>
              <Button variant="primary" to="/app/repositories">
                Подключить GitHub App
              </Button>
              <Button to="/app/analyses/new">Проанализировать PR по ссылке</Button>
            </div>
          }
        />
      </div>
    )
  }

  if (overview.error) {
    return (
      <div className={styles.page}>
        <PageTitle>Дашборд</PageTitle>
        {header}
        <ErrorState error={overview.error} onRetry={() => overview.refetch()} />
      </div>
    )
  }

  const decided = stats
    ? (stats.decisions?.CONFIRMED_SLOP ?? 0) + (stats.decisions?.FALSE_POSITIVE ?? 0)
    : 0
  const totals = trendData.map((day) => (day.CLEAN ?? 0) + (day.REVIEW ?? 0) + (day.SLOP ?? 0))

  return (
    <div className={styles.page}>
      <PageTitle>Дашборд</PageTitle>
      {header}
      {!stats ? (
        <DashboardSkeleton />
      ) : (
        <>
          <div className={styles.kpis}>
            <KpiCard
              label="Анализов"
              value={<AnimatedNumber value={stats.total} />}
              delta={stats.previous ? stats.total - stats.previous.total : undefined}
              deltaLabel="к прошлому периоду"
              footer={<Sparkline values={totals} width={160} height={32} />}
            />
            <KpiCard
              label="Доля SLOP"
              value={<AnimatedNumber value={Math.round((stats.slopShare ?? 0) * 100)} />}
              unit="%"
              delta={percentDelta(stats.slopShare, stats.previous?.slopShare)}
              deltaLabel="п. п."
              invertDelta
              footer={
                <SpectrumBar
                  variant="card"
                  score={sumPoints(stats.avgCategoryPoints)}
                  categoryPoints={stats.avgCategoryPoints}
                  showScore={false}
                />
              }
            />
            <KpiCard
              label="Ждут решения"
              value={<AnimatedNumber value={stats.pendingReview} />}
              footer={
                <Button
                  size="sm"
                  variant="ghost"
                  to={PENDING_LINK}
                  iconRight={<ArrowRight size={14} strokeWidth={1.75} />}
                >
                  Разобрать
                </Button>
              }
            />
            <KpiCard
              label="Ложные срабатывания"
              value={
                stats.falsePositiveRate === null ? (
                  "—"
                ) : (
                  <AnimatedNumber value={Math.round(stats.falsePositiveRate * 100)} />
                )
              }
              unit={stats.falsePositiveRate === null ? undefined : "%"}
              delta={percentDelta(stats.falsePositiveRate, stats.previous?.falsePositiveRate)}
              deltaLabel="п. п."
              invertDelta
              footer={
                <span className={styles.kpiNote}>
                  по {formatNumber(decided)} {plural(decided, "решению", "решениям", "решениям")}
                </span>
              }
            />
          </div>
          <div className={styles.row}>
            <GlassCard
              className={styles.wide}
              title="Тренд вердиктов"
              description={`Завершённые анализы по дням за ${days} ${plural(days, "день", "дня", "дней")}`}
            >
              {trends.isPending ? (
                <Skeleton height={300} radius="var(--radius-md)" />
              ) : (
                <LazyVerdictTrendChart data={trendData} height={280} />
              )}
            </GlassCard>
            <GlassCard
              className={styles.narrow}
              title="Решения"
              description="Как мейнтейнеры разобрали вердикты"
            >
              <LazyDecisionsDonut decisions={stats.decisions} size={176} />
            </GlassCard>
          </div>
          <div className={styles.row}>
            <GlassCard
              className={styles.half}
              title="Топ сигналов"
              description="Правила, которые срабатывали чаще всего"
            >
              {stats.topSignals?.length ? (
                <TopSignalsChart signals={stats.topSignals} />
              ) : (
                <p className={styles.kpiNote}>За период правила не срабатывали</p>
              )}
            </GlassCard>
            <GlassCard
              className={styles.half}
              title="Последние анализы"
              actions={
                <Button
                  size="sm"
                  variant="ghost"
                  to="/app/analyses"
                  iconRight={<ArrowRight size={14} strokeWidth={1.75} />}
                >
                  Все во Входящих
                </Button>
              }
            >
              <AnalysesTable
                rows={latest.data?.data ?? []}
                loading={latest.isPending}
                error={latest.error}
                onRetry={() => latest.refetch()}
                onRowClick={(row) => navigate(`/app/analyses/${row.id}`)}
                selectable={false}
                showAuthor={false}
                showTime={false}
                density="compact"
                empty={<EmptyState compact title="Анализов пока нет" />}
              />
            </GlassCard>
          </div>
          <p className={styles.footnote}>
            {stats.inProgress
              ? `${stats.inProgress} ${plural(stats.inProgress, "анализ", "анализа", "анализов")} ещё в работе · `
              : ""}
            медиана анализа {formatNumber(Math.round(stats.medianDurationMs ?? 0))} мс · доля SLOP{" "}
            {formatPercent(stats.slopShare)}
          </p>
        </>
      )}
    </div>
  )
}
