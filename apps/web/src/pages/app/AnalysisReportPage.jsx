import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { useNavigate, useParams } from "react-router"
import { decideAnalysis, deleteAnalysis, getAnalysis, rerunAnalysis } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { LightPassProgress } from "@/components/prism/LightPassProgress.jsx"
import { PrismBeam } from "@/components/prism/PrismBeam.jsx"
import { TraceBadge } from "@/components/ui/Badge.jsx"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { AuthorMiniProfile } from "@/features/analyses/AuthorMiniProfile.jsx"
import { CommentGenerator } from "@/features/analyses/CommentGenerator.jsx"
import { DecisionPanel } from "@/features/analyses/DecisionPanel.jsx"
import { LlmOpinionCard } from "@/features/analyses/LlmOpinionCard.jsx"
import { PrHistory } from "@/features/analyses/PrHistory.jsx"
import { ReportHeader } from "@/features/analyses/ReportHeader.jsx"
import { ScoreCard } from "@/features/analyses/ScoreCard.jsx"
import { SignalList } from "@/features/analyses/SignalList.jsx"
import { useAnalysisStream } from "@/hooks/useAnalysisStream.js"
import { useAuth } from "@/hooks/useAuth.js"
import { useConfig } from "@/hooks/useConfig.js"
import { categoryMeta } from "@/lib/categories.js"
import { messageFor } from "@/lib/errors.js"
import { formatDuration } from "@/lib/format.js"
import ForbiddenPage from "../ForbiddenPage.jsx"
import NotFoundPage from "../NotFoundPage.jsx"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import { countSignals } from "../public/DemoReportPage.jsx"
import styles from "./AnalysisReportPage.module.css"

const RUNNING = new Set(["QUEUED", "RUNNING"])

function strongestCategory(categoryPoints = {}) {
  return Object.entries(categoryPoints).reduce(
    (best, [key, value]) => (Number(value) > (best?.[1] ?? 0) ? [key, Number(value)] : best),
    null
  )?.[0]
}

function ReportSkeleton() {
  return (
    <div className={styles.page} aria-busy="true">
      <div className={styles.skeletonHeader}>
        <Skeleton width="56%" height={34} radius="var(--radius-sm)" />
        <Skeleton width="72%" height={16} />
      </div>
      <div className={styles.grid}>
        <div className={styles.main}>
          <Skeleton height={360} radius="var(--radius-lg)" />
          <Skeleton height={240} radius="var(--radius-md)" />
        </div>
        <div className={styles.side}>
          <Skeleton height={340} radius="var(--radius-lg)" />
          <Skeleton height={220} radius="var(--radius-lg)" />
        </div>
      </div>
    </div>
  )
}

export default function AnalysisReportPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const { flags } = useConfig()
  const { isAdmin } = useAuth()
  const [activeCategory, setActiveCategory] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState(null)
  const [pulse, setPulse] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const key = qk.analyses.detail(id)

  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getAnalysis(id, { signal }),
    refetchInterval: (current) => {
      const data = current.state.data
      const busy = data && (RUNNING.has(data.status) || data.llmStatus === "PENDING")
      return busy && !flags.QUEUE_ENABLED ? 2000 : false
    }
  })
  const analysis = query.data
  const live = Boolean(
    analysis && (RUNNING.has(analysis.status) || analysis.llmStatus === "PENDING")
  )
  useAnalysisStream(id, { enabled: live && flags.QUEUE_ENABLED })

  const signalCounts = useMemo(() => countSignals(analysis?.signals), [analysis?.signals])

  const afterChange = () => {
    queryClient.invalidateQueries({ queryKey: qk.analyses.all() })
    queryClient.invalidateQueries({ queryKey: qk.stats.all() })
  }

  const decide = useMutation({
    mutationFn: (body) => decideAnalysis(id, body),
    onSuccess: (data, body) => {
      queryClient.setQueryData(key, data)
      afterChange()
      toast.success(body.decision === "PENDING" ? "Решение отменено" : "Решение записано")
    },
    onError: (error) => toast.error(messageFor(error))
  })

  const rerun = useMutation({
    mutationFn: () => rerunAnalysis(id),
    onSuccess: (data) => {
      if (data?.signals) {
        queryClient.setQueryData(key, data)
      } else {
        queryClient.invalidateQueries({ queryKey: key })
      }
      afterChange()
      toast.success("Анализ пересчитан на текущих весах")
    },
    onError: (error) => toast.error(messageFor(error))
  })

  const remove = useMutation({
    mutationFn: () => deleteAnalysis(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: key })
      afterChange()
      toast.success("Анализ удалён")
      navigate("/app/analyses", { replace: true })
    },
    onError: (error) => toast.error(messageFor(error))
  })

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success("Ссылка скопирована")
    } catch {
      toast.error("Не удалось скопировать ссылку")
    }
  }

  if (query.error?.status === 404 || query.error?.status === 400) {
    return <NotFoundPage />
  }
  if (query.error?.status === 403) {
    return <ForbiddenPage reason="analysis" />
  }
  if (query.error) {
    return (
      <div className={styles.page}>
        <PageTitle>Отчёт</PageTitle>
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    )
  }
  if (!analysis) {
    return <ReportSkeleton />
  }

  const done = analysis.status === "DONE"
  const failed = analysis.status === "FAILED"
  const strongest = strongestCategory(analysis.categoryPoints)
  const toggleCategory = (category) =>
    setSelectedCategory((current) => (current === category ? null : category))

  return (
    <div className={styles.page}>
      <PageTitle>{`${analysis.prKey} · ${done ? analysis.score : "анализ"}`}</PageTitle>
      <ReportHeader
        analysis={analysis}
        onRerun={() => rerun.mutate()}
        rerunning={rerun.isPending}
        onCopyLink={copyLink}
        onDelete={() => setConfirmDelete(true)}
      />
      <div className={styles.grid}>
        <div className={styles.main}>
          <section
            className={`glass ${styles.prismCard}`}
            aria-label="Призма"
            style={{ "--card-glow": strongest ? categoryMeta(strongest).glowVar : "transparent" }}
          >
            {done || failed ? (
              <PrismBeam
                key={`${analysis.id}-${analysis.status}`}
                state={done ? "done" : "failed"}
                score={analysis.score ?? 0}
                verdict={analysis.verdict}
                categoryPoints={analysis.categoryPoints}
                signalCounts={signalCounts}
                prKey={analysis.prKey?.replace("#", " #")}
                sha={analysis.headSha}
                errorMessage={analysis.errorMessage ?? messageFor({ code: analysis.errorCode })}
                onRetry={() => rerun.mutate()}
                activeCategory={activeCategory}
                selectedCategory={selectedCategory}
                onCategoryHover={setActiveCategory}
                onCategoryClick={toggleCategory}
                pulse={pulse}
                playIntro
              />
            ) : (
              <LightPassProgress
                stage={analysis.stage ?? analysis.status}
                llmEnabled={flags.LLM_ENABLED}
              />
            )}
            {done ? (
              <div className={styles.traces}>
                {analysis.aiTraces?.length ? (
                  analysis.aiTraces.map((tool) => <TraceBadge key={tool} tool={tool} size="sm" />)
                ) : (
                  <span className={styles.traceNone}>ИИ-след: не обнаружен</span>
                )}
              </div>
            ) : null}
          </section>
          {done ? (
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
          ) : null}
          {done ? (
            <LlmOpinionCard
              llmStatus={analysis.llmStatus}
              llmOpinion={analysis.llmOpinion}
              signals={analysis.signals}
            />
          ) : null}
          {done ? <CommentGenerator analysisId={analysis.id} /> : null}
          <PrHistory analysisId={analysis.id} />
        </div>
        <aside className={styles.side} aria-label="Скор и решение">
          {done ? (
            <ScoreCard
              score={analysis.score}
              verdict={analysis.verdict}
              repository={analysis.repository}
            />
          ) : null}
          <DecisionPanel
            key={`${analysis.id}-${analysis.decision}`}
            analysis={analysis}
            onDecide={(body) => decide.mutate(body)}
            pending={decide.isPending}
            isAdmin={isAdmin}
          />
          <AuthorMiniProfile login={analysis.authorLogin} avatarUrl={analysis.authorAvatar} />
          <p className={styles.service}>
            analysis {analysis.id} · engine v{analysis.engineVersion ?? "—"} ·{" "}
            {formatDuration(analysis.durationMs)} · rules {analysis.rulesHash?.slice(0, 4) ?? "—"}
          </p>
        </aside>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        danger
        title="Удалить анализ?"
        description={`Анализ ${analysis.prKey} и все его сигналы будут удалены. Действие попадёт в аудит.`}
        confirmLabel="Удалить"
      />
    </div>
  )
}
