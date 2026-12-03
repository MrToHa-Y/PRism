import { parsePrUrl } from "@prism/shared"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, ChevronDown, GitPullRequest, Link2 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router"
import { createAnalysis, listAnalyses } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import {
  LightPassProgress,
  progressStages,
  stageIndex
} from "@/components/prism/LightPassProgress.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { Input } from "@/components/ui/Input.jsx"
import { Toggle } from "@/components/ui/Toggle.jsx"
import { AnalysesTable } from "@/features/analyses/AnalysesTable.jsx"
import { useAnalysisStream } from "@/hooks/useAnalysisStream.js"
import { useConfig } from "@/hooks/useConfig.js"
import { useReducedMotion } from "@/hooks/useReducedMotion.js"
import { messageFor, retryAfterSeconds } from "@/lib/errors.js"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./NewAnalysisPage.module.css"

const RECENT = { trigger: "MANUAL", limit: 5, sort: "createdAt", order: "desc" }
const STEP_MS = 420
const REDIRECT_MS = 600

export function createErrorMessage(error) {
  if (!error) {
    return null
  }
  if (error.status === 400) {
    return "Это не ссылка на пул-реквест"
  }
  if (error.status === 404) {
    return "PR не найден или репозиторий приватный"
  }
  if (error.status === 409) {
    return "Этот коммит уже проанализирован"
  }
  if (error.code === "GITHUB_RATE_LIMITED") {
    const minutes = Math.max(1, Math.round(retryAfterSeconds(error, 720) / 60))
    return `Лимит GitHub API исчерпан, анализ встанет в очередь и выполнится через ~${minutes} мин`
  }
  if (error.status === 429) {
    const minutes = Math.max(1, Math.round(retryAfterSeconds(error, 3600) / 60))
    return `Лимит ручных анализов исчерпан — 30 в час. Попробуйте через ~${minutes} мин`
  }
  return messageFor(error)
}

function existingId(error) {
  const details = Array.isArray(error?.details) ? error.details : []
  return details.find((item) => item?.analysisId)?.analysisId ?? null
}

export function useSteppedStage(target, llmEnabled, reducedMotion) {
  const keys = progressStages(llmEnabled).map((item) => item.key)
  const targetIndex = target ? stageIndex(target, llmEnabled) : -1
  const [index, setIndex] = useState(-1)
  useEffect(() => {
    if (targetIndex < 0) {
      setIndex(-1)
      return undefined
    }
    if (reducedMotion) {
      setIndex(targetIndex)
      return undefined
    }
    if (index >= targetIndex) {
      return undefined
    }
    const timer = setTimeout(() => setIndex((current) => current + 1), index < 0 ? 0 : STEP_MS)
    return () => clearTimeout(timer)
  }, [index, targetIndex, reducedMotion])
  return index < 0 ? null : keys[Math.min(index, keys.length - 1)]
}

export default function NewAnalysisPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { flags } = useConfig()
  const reducedMotion = useReducedMotion()
  const [url, setUrl] = useState("")
  const [touched, setTouched] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [created, setCreated] = useState(null)
  const redirectTimer = useRef(0)
  const parsed = parsePrUrl(url)
  const llmEnabled = Boolean(flags.LLM_ENABLED)

  const recent = useQuery({
    queryKey: qk.analyses.list(RECENT),
    queryFn: ({ signal }) => listAnalyses(RECENT, { signal })
  })

  const create = useMutation({
    mutationFn: (prUrl) => createAnalysis({ prUrl }),
    onSuccess: (data) => {
      queryClient.setQueryData(qk.analyses.detail(data.id), data)
      queryClient.invalidateQueries({ queryKey: qk.analyses.all() })
      queryClient.invalidateQueries({ queryKey: qk.stats.all() })
      setCreated({ id: data.id, status: data.status, stage: data.stage ?? data.status })
    }
  })

  const queued = created && created.status !== "DONE" && created.status !== "FAILED"
  const stream = useAnalysisStream(created?.id, {
    enabled: Boolean(queued && flags.QUEUE_ENABLED),
    onDone: () => setCreated((current) => current && { ...current, status: "DONE", stage: "DONE" }),
    onFailed: (data) =>
      setCreated(
        (current) => current && { ...current, status: "FAILED", stage: "FAILED", error: data }
      )
  })
  const serverStage = stream.stage ?? created?.stage
  const failed = created?.status === "FAILED"
  const stepped = useSteppedStage(failed ? null : serverStage, llmEnabled, reducedMotion)
  const stage = failed ? serverStage : stepped
  const finished = created?.status === "DONE" && stage === "DONE"

  useEffect(() => {
    if (!finished) {
      return undefined
    }
    redirectTimer.current = setTimeout(
      () => navigate(`/app/analyses/${created.id}`),
      reducedMotion ? 0 : REDIRECT_MS
    )
    return () => clearTimeout(redirectTimer.current)
  }, [finished, created?.id, navigate, reducedMotion])

  const submit = (event) => {
    event.preventDefault()
    setTouched(true)
    if (!parsed || create.isPending) {
      return
    }
    create.mutate(url.trim())
  }

  const reset = () => {
    setCreated(null)
    create.reset()
  }

  const fieldError =
    touched && url.trim() && !parsed
      ? "Ожидается ссылка вида https://github.com/owner/repo/pull/123"
      : null
  const errorText = createErrorMessage(create.error)
  const duplicateId = create.error?.status === 409 ? existingId(create.error) : null

  return (
    <div className={styles.page}>
      <PageTitle>Новый анализ</PageTitle>
      <header className={styles.header}>
        <h1 className={styles.title}>Новый анализ</h1>
        <p className={styles.lead}>Вставьте ссылку на пул-реквест GitHub</p>
      </header>

      {created ? (
        <section className={`glass ${styles.progressCard}`} aria-label="Ход анализа">
          <div className={styles.progressHead}>
            <span className={styles.chip}>
              <GitPullRequest size={14} strokeWidth={1.75} aria-hidden="true" />
              {parsed ? `${parsed.fullName} · PR #${parsed.number}` : url}
            </span>
            {failed ? (
              <Button size="sm" variant="ghost" onClick={reset}>
                Другая ссылка
              </Button>
            ) : null}
          </div>
          <LightPassProgress
            stage={stage ?? "QUEUED"}
            llmEnabled={llmEnabled}
            failed={failed}
            errorMessage={
              failed ? (created.error?.errorMessage ?? messageFor(created.error)) : undefined
            }
            queuedNote={flags.QUEUE_ENABLED ? "201 · QUEUED" : "201 · DONE"}
          />
          {finished ? (
            <div className={styles.progressActions}>
              <Button
                variant="primary"
                to={`/app/analyses/${created.id}`}
                iconRight={<ArrowRight size={16} strokeWidth={1.75} />}
              >
                Открыть отчёт
              </Button>
            </div>
          ) : null}
        </section>
      ) : (
        <form className={`glass ${styles.form}`} onSubmit={submit} noValidate>
          <Input
            size="lg"
            label="Ссылка на пул-реквест"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            mono
            iconLeft={<Link2 size={18} strokeWidth={1.75} />}
            placeholder="https://github.com/owner/repo/pull/123"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value)
              if (create.error) {
                create.reset()
              }
            }}
            onBlur={() => setTouched(true)}
            error={fieldError}
            autoFocus
          />
          <div className={styles.recognized} aria-live="polite">
            {parsed ? (
              <span className={styles.chip}>
                <GitPullRequest size={14} strokeWidth={1.75} aria-hidden="true" />
                {parsed.fullName} · PR #{parsed.number}
              </span>
            ) : null}
          </div>
          <div className={styles.options}>
            <button
              type="button"
              className={styles.optionsToggle}
              aria-expanded={optionsOpen}
              onClick={() => setOptionsOpen((value) => !value)}
            >
              Опции
              <ChevronDown
                size={14}
                strokeWidth={1.75}
                aria-hidden="true"
                className={optionsOpen ? styles.chevronOpen : undefined}
              />
            </button>
            {optionsOpen ? (
              <div className={styles.optionsBody}>
                <Toggle
                  label="Мнение LLM"
                  description={
                    llmEnabled
                      ? "Включено на сервере: второе мнение придёт после правил"
                      : "Отключено администратором"
                  }
                  checked={llmEnabled}
                  onChange={() => {}}
                  disabled
                />
              </div>
            ) : null}
          </div>
          {errorText ? (
            <InlineAlert
              tone={create.error?.status === 409 ? "info" : "danger"}
              action={
                duplicateId ? (
                  <Button size="sm" variant="ghost" to={`/app/analyses/${duplicateId}`}>
                    Открыть отчёт
                  </Button>
                ) : null
              }
            >
              {errorText}
            </InlineAlert>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={create.isPending}
            disabled={!parsed}
            fullWidth
          >
            Анализировать
          </Button>
        </form>
      )}

      <section className={styles.recent} aria-labelledby="recent-title">
        <h2 id="recent-title" className={styles.recentTitle}>
          Недавние ручные анализы
        </h2>
        <AnalysesTable
          rows={recent.data?.data ?? []}
          loading={recent.isPending}
          error={recent.error}
          onRetry={() => recent.refetch()}
          onRowClick={(row) => navigate(`/app/analyses/${row.id}`)}
          selectable={false}
          showAuthor={false}
          density="compact"
          empty={
            <EmptyState
              compact
              title="Ручных анализов пока нет"
              description="Первый появится здесь после отправки ссылки"
            />
          }
        />
      </section>
    </div>
  )
}
