import { useQuery } from "@tanstack/react-query"
import { ChevronRight, Download } from "lucide-react"
import { useState } from "react"
import { useSearchParams } from "react-router"
import { listAudit } from "@/api/audit.js"
import { qk } from "@/api/queryKeys.js"
import { listUsers } from "@/api/users.js"
import { Button } from "@/components/ui/Button.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { Pagination } from "@/components/ui/Pagination.jsx"
import { SegmentedControl } from "@/components/ui/SegmentedControl.jsx"
import { Select } from "@/components/ui/Select.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import {
  ACTION_GROUPS,
  ACTION_LABELS,
  ENTITY_OPTIONS,
  auditCsv,
  auditDiff,
  auditSubject,
  auditSummary,
  groupByDay
} from "@/features/audit/auditText.js"
import { cx } from "@/lib/cx.js"
import { messageFor } from "@/lib/errors.js"
import { formatNumber } from "@/lib/format.js"
import page from "../AppPage.module.css"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./Admin.module.css"

const PAGE_SIZE = 50
const PERIODS = [
  { value: "1", label: "Сутки" },
  { value: "7", label: "7 дней" },
  { value: "30", label: "30 дней" },
  { value: "all", label: "Всё" }
]

const dayTitle = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric"
})
const timeFormat = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" })

function fromDate(period) {
  if (period === "all") {
    return undefined
  }
  const date = new Date()
  date.setDate(date.getDate() - Number(period))
  return date.toISOString()
}

function AuditEvent({ item }) {
  const [open, setOpen] = useState(false)
  const diff = auditDiff(item.before, item.after)
  const summary = auditSummary(item)
  return (
    <li className={styles.event}>
      <button
        type="button"
        className={cx(styles.eventLine, "ring")}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        disabled={diff.length === 0}
      >
        <ChevronRight
          size={14}
          strokeWidth={1.75}
          aria-hidden="true"
          className={cx(
            styles.chevron,
            open && styles.chevronOpen,
            diff.length === 0 && styles.hidden
          )}
        />
        <span className={styles.eventTime}>{timeFormat.format(new Date(item.createdAt))}</span>
        <span className={styles.eventActor}>{item.actor?.name ?? "система"}</span>
        <span className={styles.eventAction}>{ACTION_LABELS[item.action] ?? item.action}</span>
        <span className={styles.eventSubject}>{auditSubject(item)}</span>
        {summary ? <span className={styles.eventSummary}>{summary}</span> : null}
      </button>
      {open && diff.length ? (
        <div className={styles.diff}>
          <table>
            <caption className="sr-only">Изменения</caption>
            <thead>
              <tr>
                <th scope="col">Поле</th>
                <th scope="col">Было</th>
                <th scope="col">Стало</th>
              </tr>
            </thead>
            <tbody>
              {diff.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.key}</th>
                  <td className={styles.diffBefore}>{row.before}</td>
                  <td className={styles.diffAfter}>{row.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {item.requestId ? <p className={styles.mono}>request {item.requestId}</p> : null}
        </div>
      ) : null}
    </li>
  )
}

export default function AdminAuditPage() {
  const toast = useToast()
  const [searchParams] = useSearchParams()
  const [actorId, setActorId] = useState("")
  const [action, setAction] = useState("")
  const [entity, setEntity] = useState(searchParams.get("entity") ?? "")
  const [period, setPeriod] = useState("30")
  const [pageNumber, setPageNumber] = useState(1)
  const [exporting, setExporting] = useState(false)
  const filters = {
    ...(actorId ? { actorId: Number(actorId) } : {}),
    ...(action ? { action } : {}),
    ...(entity ? { entity } : {}),
    ...(fromDate(period) ? { from: fromDate(period).slice(0, 10) } : {})
  }
  const params = { ...filters, page: pageNumber, limit: PAGE_SIZE }
  const query = useQuery({
    queryKey: qk.audit.list(params),
    queryFn: ({ signal }) => listAudit(params, { signal }),
    placeholderData: (previous) => previous
  })
  const users = useQuery({
    queryKey: qk.users.list({ limit: 100 }),
    queryFn: ({ signal }) => listUsers({ limit: 100 }, { signal }),
    staleTime: 5 * 60_000
  })

  const reset = (setter) => (value) => {
    setter(value)
    setPageNumber(1)
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      const items = []
      for (let next = 1; next <= 10; next += 1) {
        const result = await listAudit({ ...filters, page: next, limit: 100 })
        items.push(...(result.data ?? []))
        if (items.length >= (result.meta?.total ?? 0)) {
          break
        }
      }
      const blob = new Blob([`\ufeff${auditCsv(items)}`], { type: "text/csv;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `prism-audit-${new Date().toISOString().slice(0, 10)}.csv`
      link.click()
      URL.revokeObjectURL(url)
      toast.success(`Выгружено событий: ${formatNumber(items.length)}`)
    } catch (error) {
      toast.error(messageFor(error))
    } finally {
      setExporting(false)
    }
  }

  const items = query.data?.data ?? []
  const meta = query.data?.meta ?? { total: 0 }
  const days = groupByDay(items)

  return (
    <div className={page.page}>
      <PageTitle>Аудит</PageTitle>
      <header className={page.header}>
        <div className={page.heading}>
          <h1 className={page.title}>Аудит</h1>
          <p className={page.lead}>
            Кто, что и когда изменил. Журнал только дополняется
            {meta.total ? ` · ${formatNumber(meta.total)} событий` : ""}
          </p>
        </div>
        <Button
          variant="ghost"
          iconLeft={<Download size={16} strokeWidth={1.75} />}
          onClick={exportCsv}
          loading={exporting}
          disabled={!meta.total}
        >
          Экспорт CSV
        </Button>
      </header>
      <div className={styles.filters}>
        <Select
          size="sm"
          label="Кто"
          options={[
            { value: "", label: "Все пользователи" },
            ...(users.data?.data ?? []).map((user) => ({
              value: String(user.id),
              label: user.name
            }))
          ]}
          value={actorId}
          onChange={reset(setActorId)}
        />
        <Select
          size="sm"
          label="Действие"
          options={ACTION_GROUPS}
          value={action}
          onChange={reset(setAction)}
        />
        <Select
          size="sm"
          label="Объект"
          options={ENTITY_OPTIONS}
          value={entity}
          onChange={reset(setEntity)}
        />
        <div className={styles.periodField}>
          <span className={styles.fieldLabel}>Период</span>
          <SegmentedControl
            size="sm"
            label="Период"
            items={PERIODS}
            value={period}
            onChange={reset(setPeriod)}
          />
        </div>
      </div>
      {query.error ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <Skeleton height={360} radius="var(--radius-lg)" />
      ) : days.length === 0 ? (
        <EmptyState
          title="Событий нет"
          description="Под выбранные фильтры в журнале ничего не попало"
        />
      ) : (
        <div className={styles.feed}>
          {days.map((group) => (
            <section key={group.day} aria-labelledby={`day-${group.day}`}>
              <h2 id={`day-${group.day}`} className={styles.day}>
                {dayTitle.format(new Date(`${group.day}T12:00:00`))}
              </h2>
              <ul className={styles.events}>
                {group.items.map((item) => (
                  <AuditEvent key={item.id} item={item} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {meta.total > PAGE_SIZE ? (
        <Pagination
          page={pageNumber}
          pageSize={PAGE_SIZE}
          total={meta.total}
          onPageChange={setPageNumber}
        />
      ) : null}
    </div>
  )
}
