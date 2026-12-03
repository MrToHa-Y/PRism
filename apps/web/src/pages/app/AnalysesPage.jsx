import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { Plus, Trash2 } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { decideAnalysis, listAnalyses, rerunAnalysis } from "@/api/analyses.js"
import { qk } from "@/api/queryKeys.js"
import { Button } from "@/components/ui/Button.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { Input } from "@/components/ui/Input.jsx"
import { Kbd } from "@/components/ui/Kbd.jsx"
import { Pagination } from "@/components/ui/Pagination.jsx"
import { Popover } from "@/components/ui/Popover.jsx"
import { Tabs } from "@/components/ui/Tabs.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { AnalysesTable } from "@/features/analyses/AnalysesTable.jsx"
import { AnalysisFilters, hasActiveFilters } from "@/features/analyses/AnalysisFilters.jsx"
import { BulkActionsBar } from "@/features/analyses/BulkActionsBar.jsx"
import inboxStyles from "@/features/analyses/Inbox.module.css"
import { LiveBanner } from "@/features/analyses/LiveBanner.jsx"
import { useConfig } from "@/hooks/useConfig.js"
import { useHotkeys } from "@/hooks/useHotkeys.js"
import { useInboxStream } from "@/hooks/useInboxStream.js"
import { useUrlFilters } from "@/hooks/useUrlFilters.js"
import { formatNumber } from "@/lib/format.js"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./AnalysesPage.module.css"

const DEFAULTS = { sort: "createdAt", order: "desc", page: 1, limit: 25 }
const VIEWS_KEY = "prism.inbox.views"

export const PRESET_VIEWS = {
  pending: {
    label: "Ждут решения",
    filters: { decision: "PENDING", verdict: ["REVIEW", "SLOP"], status: "DONE" }
  },
  all: { label: "Все", filters: {} },
  slop: { label: "SLOP", filters: { verdict: ["SLOP"] } }
}

function readSavedViews() {
  try {
    const value = JSON.parse(localStorage.getItem(VIEWS_KEY) ?? "[]")
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function writeSavedViews(views) {
  try {
    localStorage.setItem(VIEWS_KEY, JSON.stringify(views))
  } catch {
    return
  }
}

export function queryFromFilters(filters) {
  const { view: _view, ...rest } = filters
  return rest
}

function SaveViewForm({ onSave, close }) {
  const [name, setName] = useState("")
  return (
    <form
      className={inboxStyles.panel}
      onSubmit={(event) => {
        event.preventDefault()
        if (name.trim()) {
          onSave(name.trim())
          close()
        }
      }}
    >
      <Input
        label="Название вида"
        value={name}
        maxLength={40}
        data-autofocus
        onChange={(event) => setName(event.target.value)}
        placeholder="Например, SLOP за неделю"
      />
      <Button size="sm" type="submit" variant="primary" spectral={false} disabled={!name.trim()}>
        Сохранить
      </Button>
    </form>
  )
}

async function runSequential(ids, task) {
  let done = 0
  for (const id of ids) {
    try {
      await task(id)
      done += 1
    } catch {
      continue
    }
  }
  return done
}

export default function AnalysesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const { flags } = useConfig()
  const { filters, setFilters, replaceFilters } = useUrlFilters(DEFAULTS)
  const [selected, setSelected] = useState(() => new Set())
  const [cursorId, setCursorId] = useState(null)
  const [freshIds, setFreshIds] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const [savedViews, setSavedViews] = useState(readSavedViews)
  const params = useMemo(() => queryFromFilters(filters), [filters])
  const view = filters.view ?? "all"

  const query = useQuery({
    queryKey: qk.analyses.list(params),
    queryFn: ({ signal }) => listAnalyses(params, { signal }),
    placeholderData: keepPreviousData
  })
  const pendingCount = useQuery({
    queryKey: qk.analyses.list({ ...PRESET_VIEWS.pending.filters, limit: 1 }),
    queryFn: ({ signal }) => listAnalyses({ ...PRESET_VIEWS.pending.filters, limit: 1 }, { signal })
  })
  const slopCount = useQuery({
    queryKey: qk.analyses.list({ ...PRESET_VIEWS.slop.filters, limit: 1 }),
    queryFn: ({ signal }) => listAnalyses({ ...PRESET_VIEWS.slop.filters, limit: 1 }, { signal })
  })
  const stream = useInboxStream({ enabled: flags.QUEUE_ENABLED })

  const rows = query.data?.data ?? []
  const meta = query.data?.meta ?? { page: 1, limit: filters.limit, total: 0 }

  useEffect(() => {
    setSelected(new Set())
  }, [params])

  useEffect(() => {
    if (cursorId === null) {
      return
    }
    document
      .querySelector(`.${inboxStyles.cursorRow}`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [cursorId])

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: qk.analyses.all() })
    queryClient.invalidateQueries({ queryKey: qk.stats.all() })
  }

  const decideMany = async (ids, decision) => {
    const targets = ids.filter((id) => rows.find((row) => row.id === id)?.status === "DONE")
    if (!targets.length) {
      toast.info("Решение можно принять только для завершённых анализов")
      return
    }
    setBusy(true)
    const done = await runSequential(targets, (id) => decideAnalysis(id, { decision }))
    setBusy(false)
    setSelected(new Set())
    refresh()
    const label = decision === "CONFIRMED_SLOP" ? "Слоп подтверждён" : "Отмечено как ложное"
    if (done === targets.length) {
      toast.success(targets.length === 1 ? label : `${label}: ${done}`)
    } else {
      toast.error(`Сохранено ${done} из ${targets.length}. Остальные не удалось обновить`)
    }
  }

  const rerunMany = async (ids) => {
    setBusy(true)
    const done = await runSequential(ids, (id) => rerunAnalysis(id))
    setBusy(false)
    setSelected(new Set())
    refresh()
    if (done === ids.length) {
      toast.success(ids.length === 1 ? "Анализ пересчитан" : `Пересчитано: ${done}`)
    } else {
      toast.error(`Пересчитано ${done} из ${ids.length}`)
    }
  }

  const onAction = (action, row) => {
    if (action === "open") {
      navigate(`/app/analyses/${row.id}`)
    } else if (action === "rerun") {
      rerunMany([row.id])
    } else {
      decideMany([row.id], action)
    }
  }

  const targetIds = () => (selected.size ? [...selected] : cursorId !== null ? [cursorId] : [])
  const moveCursor = (step) => {
    if (!rows.length) {
      return
    }
    const index = rows.findIndex((row) => row.id === cursorId)
    const next = index === -1 ? 0 : Math.min(Math.max(index + step, 0), rows.length - 1)
    setCursorId(rows[next].id)
  }

  useHotkeys({
    j: () => moveCursor(1),
    k: () => moveCursor(-1),
    enter: () => {
      if (cursorId !== null) {
        navigate(`/app/analyses/${cursorId}`)
      }
    },
    x: () => {
      if (cursorId === null) {
        return
      }
      setSelected((current) => {
        const next = new Set(current)
        if (next.has(cursorId)) {
          next.delete(cursorId)
        } else {
          next.add(cursorId)
        }
        return next
      })
    },
    s: () => {
      const ids = targetIds()
      if (ids.length) {
        decideMany(ids, "CONFIRMED_SLOP")
      }
    },
    f: () => {
      const ids = targetIds()
      if (ids.length) {
        decideMany(ids, "FALSE_POSITIVE")
      }
    }
  })

  const selectView = (value) => {
    const preset = PRESET_VIEWS[value] ?? savedViews.find((item) => item.id === value)
    if (preset) {
      replaceFilters({ ...preset.filters, view: value })
    }
  }

  const saveView = (name) => {
    const id = `saved-${Date.now()}`
    const next = [...savedViews, { id, label: name, filters: queryFromFilters(filters) }]
    setSavedViews(next)
    writeSavedViews(next)
    setFilters({ view: id }, { resetPage: false })
    toast.success(`Вид «${name}» сохранён`)
  }

  const removeView = (id) => {
    const next = savedViews.filter((item) => item.id !== id)
    setSavedViews(next)
    writeSavedViews(next)
    replaceFilters({ view: "all" })
  }

  const showNew = () => {
    setFreshIds(new Set(stream.newIds))
    stream.reset()
    setFilters({ sort: "createdAt", order: "desc", page: 1 })
    query.refetch()
  }

  const filtered = hasActiveFilters(params)
  const empty = filtered ? (
    <EmptyState
      compact
      title="Ничего не найдено"
      description="Под эти фильтры не подходит ни один анализ"
      action={
        <Button size="sm" onClick={() => replaceFilters({})}>
          Сбросить фильтры
        </Button>
      }
    />
  ) : (
    <EmptyState
      title="Входящие пусты — луч ещё не прошёл через призму"
      description="Подключите GitHub App к репозиторию или проанализируйте PR по ссылке"
      action={
        <div className={styles.emptyActions}>
          <Button variant="primary" to="/app/analyses/new">
            Проанализировать PR
          </Button>
          <Button to="/app/repositories">Подключить репозиторий</Button>
        </div>
      }
    />
  )

  const tabItems = [
    { value: "pending", label: PRESET_VIEWS.pending.label, count: pendingCount.data?.meta?.total },
    { value: "all", label: PRESET_VIEWS.all.label },
    { value: "slop", label: PRESET_VIEWS.slop.label, count: slopCount.data?.meta?.total },
    ...savedViews.map((item) => ({ value: item.id, label: item.label }))
  ]
  const activeSaved = savedViews.find((item) => item.id === view)

  return (
    <div className={styles.page}>
      <PageTitle>Входящие</PageTitle>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Входящие</h1>
          <span className={styles.total} aria-label={`Всего ${meta.total}`}>
            {formatNumber(meta.total)}
          </span>
        </div>
        <Button to="/app/analyses/new" iconLeft={<Plus size={16} strokeWidth={1.75} />}>
          Новый анализ
        </Button>
      </header>
      <div className={styles.views}>
        <Tabs label="Сохранённые виды" value={view} onChange={selectView} items={tabItems} />
        <div className={styles.viewActions}>
          {activeSaved ? (
            <Button
              size="sm"
              variant="ghost"
              iconLeft={<Trash2 size={14} strokeWidth={1.75} />}
              onClick={() => removeView(activeSaved.id)}
            >
              Удалить вид
            </Button>
          ) : null}
          <Popover
            label="Сохранить вид"
            placement="bottom-end"
            width={280}
            trigger={
              <Button size="sm" variant="ghost" iconLeft={<Plus size={14} strokeWidth={1.75} />}>
                Сохранить вид
              </Button>
            }
          >
            {({ close }) => <SaveViewForm onSave={saveView} close={close} />}
          </Popover>
        </div>
      </div>
      <AnalysisFilters
        filters={params}
        onChange={(patch) => setFilters(patch)}
        onReset={() => replaceFilters({ view })}
      />
      <LiveBanner count={stream.newCount} onShow={showNew} />
      <AnalysesTable
        rows={rows}
        loading={query.isPending}
        error={query.error}
        onRetry={() => query.refetch()}
        sort={{ key: filters.sort, direction: filters.order }}
        onSortChange={({ key, direction }) => setFilters({ sort: key, order: direction })}
        selected={selected}
        onSelectionChange={setSelected}
        cursorId={cursorId}
        freshIds={freshIds}
        onRowClick={(row) => navigate(`/app/analyses/${row.id}`)}
        onAction={onAction}
        empty={empty}
      />
      <div className={styles.footer}>
        <p className={inboxStyles.hints} aria-label="Горячие клавиши">
          <span>
            <Kbd>J</Kbd>
            <Kbd>K</Kbd> навигация
          </span>
          <span>
            <Kbd>Enter</Kbd> открыть
          </span>
          <span>
            <Kbd>X</Kbd> выбрать
          </span>
          <span>
            <Kbd>S</Kbd> подтвердить слоп
          </span>
          <span>
            <Kbd>F</Kbd> ложное
          </span>
        </p>
        {meta.total > 0 ? (
          <Pagination
            page={meta.page ?? filters.page}
            pageSize={meta.limit ?? filters.limit}
            total={meta.total}
            onPageChange={(page) => setFilters({ page }, { resetPage: false })}
            onPageSizeChange={(limit) => setFilters({ limit })}
          />
        ) : null}
      </div>
      <BulkActionsBar
        count={selected.size}
        busy={busy}
        onConfirm={() => decideMany([...selected], "CONFIRMED_SLOP")}
        onFalsePositive={() => decideMany([...selected], "FALSE_POSITIVE")}
        onRerun={() => rerunMany([...selected])}
        onClear={() => setSelected(new Set())}
      />
    </div>
  )
}
