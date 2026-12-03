import { useQuery } from "@tanstack/react-query"
import { ArrowRight } from "lucide-react"
import { useMemo, useState } from "react"
import { NavLink, useParams } from "react-router"
import { getDemoAnalysis, listDemoAnalyses } from "@/api/demo.js"
import { qk } from "@/api/queryKeys.js"
import { PrismBeam } from "@/components/prism/PrismBeam.jsx"
import { TraceBadge } from "@/components/ui/Badge.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { VerdictBadge } from "@/components/ui/VerdictBadge.jsx"
import { AuthorMiniProfile } from "@/features/analyses/AuthorMiniProfile.jsx"
import { CommentGenerator } from "@/features/analyses/CommentGenerator.jsx"
import { DecisionPanel } from "@/features/analyses/DecisionPanel.jsx"
import { LlmOpinionCard } from "@/features/analyses/LlmOpinionCard.jsx"
import { ReportHeader } from "@/features/analyses/ReportHeader.jsx"
import { ScoreCard } from "@/features/analyses/ScoreCard.jsx"
import { SignalList } from "@/features/analyses/SignalList.jsx"
import { useAuth } from "@/hooks/useAuth.js"
import { categoryMeta } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import { formatDuration } from "@/lib/format.js"
import report from "../app/AnalysisReportPage.module.css"
import NotFoundPage from "../NotFoundPage.jsx"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./DemoReportPage.module.css"

export function countSignals(signals = []) {
  return signals.reduce((counts, signal) => {
    const category = signal.rule?.category
    if (signal.status === "TRIGGERED" && category) {
      counts[category] = (counts[category] ?? 0) + 1
    }
    return counts
  }, {})
}

export function strongestCategory(categoryPoints = {}) {
  return Object.entries(categoryPoints).reduce(
    (best, [key, value]) => (Number(value) > (best?.[1] ?? 0) ? [key, Number(value)] : best),
    null
  )?.[0]
}

function DemoSwitcher({ items, loading }) {
  if (loading) {
    return <Skeleton height={56} radius="var(--radius-md)" />
  }
  if (!items.length) {
    return null
  }
  return (
    <nav className={styles.switcher} aria-label="Эталонные PR">
      {items.map((item, index) => (
        <NavLink
          key={item.id}
          to={`/demo/${item.id}`}
          className={({ isActive }) => cx(styles.switch, "ring", isActive && styles.switchActive)}
          title={item.title}
        >
          <span className={styles.switchIndex}>#{index + 1}</span>
          <span className={styles.switchScore}>{item.score ?? "—"}</span>
          <VerdictBadge verdict={item.verdict} size="sm" />
        </NavLink>
      ))}
    </nav>
  )
}

function DemoSkeleton() {
  return (
    <div className={report.grid} aria-busy="true">
      <div className={report.main}>
        <Skeleton height={360} radius="var(--radius-lg)" />
        <Skeleton height={240} radius="var(--radius-md)" />
      </div>
      <div className={report.side}>
        <Skeleton height={340} radius="var(--radius-lg)" />
      </div>
    </div>
  )
}

export default function DemoReportPage() {
  const { id } = useParams()
  const { status } = useAuth()
  const authed = status === "authenticated"
  const [activeCategory, setActiveCategory] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const [pulse, setPulse] = useState(null)

  const list = useQuery({
    queryKey: qk.demo.list(),
    queryFn: ({ signal }) => listDemoAnalyses({ signal }),
    staleTime: 5 * 60_000
  })
  const query = useQuery({
    queryKey: qk.demo.detail(id),
    queryFn: ({ signal }) => getDemoAnalysis(id, { signal }),
    staleTime: 5 * 60_000
  })
  const analysis = query.data
  const signalCounts = useMemo(() => countSignals(analysis?.signals), [analysis?.signals])
  const items = Array.isArray(list.data) ? list.data : (list.data?.data ?? [])

  if (query.error?.status === 404 || query.error?.status === 400) {
    return <NotFoundPage />
  }

  const strongest = strongestCategory(analysis?.categoryPoints)
  const toggleCategory = (category) =>
    setSelectedCategory((current) => (current === category ? null : category))

  return (
    <div className={styles.page}>
      <PageTitle>
        {analysis ? `${analysis.prKey} · ${analysis.score} · демо` : "Демо-отчёт"}
      </PageTitle>
      <InlineAlert
        tone="info"
        action={
          <Button
            size="sm"
            to={authed ? "/app/analyses/new" : "/register"}
            iconRight={<ArrowRight size={14} strokeWidth={1.75} />}
          >
            Попробовать на своём репозитории
          </Button>
        }
      >
        Демо-режим · эталонный PR из набора проверки · данные не меняются
      </InlineAlert>
      <DemoSwitcher items={items} loading={list.isPending} />

      {query.error ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : !analysis ? (
        <DemoSkeleton />
      ) : (
        <>
          <ReportHeader analysis={analysis} readOnly />
          <div className={report.grid}>
            <div className={report.main}>
              <section
                className={`glass ${report.prismCard}`}
                aria-label="Призма"
                style={{
                  "--card-glow": strongest ? categoryMeta(strongest).glowVar : "transparent"
                }}
              >
                <PrismBeam
                  key={analysis.id}
                  state="done"
                  score={analysis.score ?? 0}
                  verdict={analysis.verdict}
                  categoryPoints={analysis.categoryPoints}
                  signalCounts={signalCounts}
                  prKey={analysis.prKey?.replace("#", " #")}
                  sha={analysis.headSha}
                  activeCategory={activeCategory}
                  selectedCategory={selectedCategory}
                  onCategoryHover={setActiveCategory}
                  onCategoryClick={toggleCategory}
                  pulse={pulse}
                  playIntro
                  webgl
                />
                <div className={report.traces}>
                  {analysis.aiTraces?.length ? (
                    analysis.aiTraces.map((tool) => <TraceBadge key={tool} tool={tool} size="sm" />)
                  ) : (
                    <span className={report.traceNone}>ИИ-след: не обнаружен</span>
                  )}
                </div>
              </section>
              <SignalList
                key={analysis.id}
                score={analysis.score}
                signals={analysis.signals}
                notTriggered={analysis.notTriggered}
                prUrl={analysis.prUrl}
                activeCategory={activeCategory ?? selectedCategory}
                selectedCategory={selectedCategory}
                onCategoryHover={setActiveCategory}
                onSelectCategory={setSelectedCategory}
                onSignalOpen={(category) => setPulse({ category, key: Date.now() })}
              />
              <LlmOpinionCard
                llmStatus={analysis.llmStatus}
                llmOpinion={analysis.llmOpinion}
                signals={analysis.signals}
              />
              <CommentGenerator analysisId={analysis.id} readOnly />
            </div>
            <aside className={report.side} aria-label="Скор и решение">
              <ScoreCard
                score={analysis.score}
                verdict={analysis.verdict}
                repository={analysis.repository}
                readOnly
              />
              <DecisionPanel analysis={analysis} onDecide={() => {}} readOnly />
              <AuthorMiniProfile
                login={analysis.authorLogin}
                avatarUrl={analysis.authorAvatar}
                readOnly
              />
              <p className={report.service}>
                demo {analysis.id} · engine v{analysis.engineVersion ?? "—"} ·{" "}
                {formatDuration(analysis.durationMs)}
              </p>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
