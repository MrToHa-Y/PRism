import { useQuery } from "@tanstack/react-query"
import { ArrowRight, ShieldCheck, ShieldOff } from "lucide-react"
import { useState } from "react"
import { useNavigate, useParams } from "react-router"
import { getContributor } from "@/api/contributors.js"
import { qk } from "@/api/queryKeys.js"
import { LazyScoreScatterChart } from "@/components/charts/LazyCharts.jsx"
import { SpectrumBar } from "@/components/prism/SpectrumBar.jsx"
import { Avatar } from "@/components/ui/Avatar.jsx"
import { TrustBadge } from "@/components/ui/Badge.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { AnalysesTable } from "@/features/analyses/AnalysesTable.jsx"
import { TrustModal } from "@/features/trust/TrustModal.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { CATEGORY_KEYS } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import { ageLabel, formatDate, formatNumber, formatPercent } from "@/lib/format.js"
import page from "../AppPage.module.css"
import NotFoundPage from "../NotFoundPage.jsx"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./ContributorPage.module.css"

export function averageCategoryPoints(analyses = []) {
  const done = analyses.filter((item) => item.status === "DONE" && item.categoryPoints)
  if (!done.length) {
    return {}
  }
  return Object.fromEntries(
    CATEGORY_KEYS.map((key) => [
      key,
      Math.round(
        done.reduce((sum, item) => sum + (Number(item.categoryPoints[key]) || 0), 0) / done.length
      )
    ])
  )
}

export function acceptedShare(decisions = {}) {
  const decided = Object.entries(decisions)
    .filter(([key]) => key !== "PENDING")
    .reduce((sum, [, value]) => sum + value, 0)
  if (!decided) {
    return null
  }
  return ((decisions.ACCEPTED ?? 0) + (decisions.FALSE_POSITIVE ?? 0)) / decided
}

function DecisionStat({ label, value, tone }) {
  return (
    <div className={cx(styles.decisionStat, tone && styles[tone])}>
      <span className={styles.decisionValue}>{formatNumber(value ?? 0)}</span>
      <span className={styles.decisionLabel}>{label}</span>
    </div>
  )
}

export default function ContributorPage() {
  const { login } = useParams()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [trustStatus, setTrustStatus] = useState(null)
  const query = useQuery({
    queryKey: qk.contributors.detail(login),
    queryFn: ({ signal }) => getContributor(login, { signal })
  })

  if (query.error?.status === 404) {
    return <NotFoundPage />
  }
  if (query.error) {
    return (
      <div className={page.page}>
        <PageTitle>{login}</PageTitle>
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    )
  }

  const data = query.data
  const analyses = data?.analyses ?? []
  const avgPoints = averageCategoryPoints(analyses)
  const accepted = data ? acceptedShare(data.decisions) : null
  const trust = data?.trust

  return (
    <div className={page.page}>
      <PageTitle>{`${login} · автор`}</PageTitle>
      <section className={cx("glass", styles.profile)} aria-label="Профиль автора">
        <Avatar name={login} src={data?.avatarUrl} size={64} />
        <div className={styles.identity}>
          <div className={page.row}>
            <h1 className={page.title}>{login}</h1>
            {trust ? <TrustBadge status={trust.status} /> : null}
          </div>
          <span className={cx(page.mono, styles.login)}>github.com/{login}</span>
          {data ? (
            <dl className={styles.facts}>
              <div>
                <dt>Аккаунт</dt>
                <dd>{ageLabel(data.accountAgeDays).replace("аккаунту ", "")}</dd>
              </div>
              <div>
                <dt>PR в ваших репозиториях</dt>
                <dd>{formatNumber(data.totals.analyses)}</dd>
              </div>
              <div>
                <dt>Принято или оправдано</dt>
                <dd>{accepted === null ? "—" : formatPercent(accepted)}</dd>
              </div>
              <div>
                <dt>Средний скор</dt>
                <dd>{data.totals.avgScore === null ? "—" : Math.round(data.totals.avgScore)}</dd>
              </div>
            </dl>
          ) : (
            <Skeleton width={420} height={40} />
          )}
          {data && Object.keys(avgPoints).length ? (
            <div className={styles.spectrum}>
              <SpectrumBar
                variant="card"
                score={Math.round(data.totals.avgScore ?? 0)}
                categoryPoints={avgPoints}
                showScore={false}
              />
              <span className={page.muted}>Средние баллы по категориям</span>
            </div>
          ) : null}
        </div>
        {isAdmin ? (
          <div className={styles.adminActions}>
            {trust ? (
              <Button
                variant="ghost"
                to="/admin/trust"
                iconRight={<ArrowRight size={14} strokeWidth={1.75} />}
              >
                Изменить в списке доверия
              </Button>
            ) : (
              <>
                <Button
                  iconLeft={<ShieldCheck size={16} strokeWidth={1.75} />}
                  onClick={() => setTrustStatus("VOUCHED")}
                  disabled={!data}
                >
                  Поручиться (vouch)
                </Button>
                <Button
                  variant="danger"
                  iconLeft={<ShieldOff size={16} strokeWidth={1.75} />}
                  onClick={() => setTrustStatus("DENOUNCED")}
                  disabled={!data}
                >
                  Заблокировать (denounce)
                </Button>
              </>
            )}
          </div>
        ) : null}
      </section>

      {trust ? (
        <p className={styles.trustNote} role="note">
          {trust.status === "VOUCHED"
            ? "Сигналы автора не учитываются"
            : "Скор любого PR автора равен 100"}
          {": "}
          {trust.status === "VOUCHED" ? "за него поручился" : "заблокировал"}{" "}
          {trust.createdBy?.name ?? "администратор"} {formatDate(trust.createdAt)}. Причина:{" "}
          {trust.reason}
        </p>
      ) : null}

      <div className={page.split}>
        <GlassCard title="Скор PR во времени" description="Все завершённые анализы автора">
          {!data ? (
            <Skeleton height={308} radius="var(--radius-md)" />
          ) : analyses.length ? (
            <LazyScoreScatterChart
              analyses={analyses}
              height={260}
              onPointClick={(point) => point?.id && navigate(`/app/analyses/${point.id}`)}
            />
          ) : (
            <EmptyState compact title="У автора пока нет анализов" />
          )}
        </GlassCard>
        <GlassCard title="Решения по автору" description="Как мейнтейнеры разобрали его PR">
          {data ? (
            <div className={styles.decisions}>
              <DecisionStat
                label="Слоп подтверждён"
                value={data.decisions.CONFIRMED_SLOP}
                tone="confirmed"
              />
              <DecisionStat label="Ложных срабатываний" value={data.decisions.FALSE_POSITIVE} />
              <DecisionStat label="Принято" value={data.decisions.ACCEPTED} />
              <DecisionStat label="Ждут решения" value={data.decisions.PENDING} tone="pending" />
            </div>
          ) : (
            <Skeleton height={160} />
          )}
        </GlassCard>
      </div>

      <GlassCard title="Все PR автора">
        <AnalysesTable
          rows={analyses}
          loading={!data}
          onRowClick={(row) => navigate(`/app/analyses/${row.id}`)}
          selectable={false}
          showAuthor={false}
          empty={<EmptyState compact title="PR этого автора ещё не анализировались" />}
        />
      </GlassCard>

      {trustStatus ? (
        <TrustModal
          open
          login={login}
          status={trustStatus}
          onClose={() => setTrustStatus(null)}
          onSaved={() => query.refetch()}
        />
      ) : null}
    </div>
  )
}
