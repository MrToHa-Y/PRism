import { useQuery } from "@tanstack/react-query"
import { ExternalLink } from "lucide-react"
import { qk } from "@/api/queryKeys.js"
import { getSystemStatus } from "@/api/system.js"
import { FlagBadge } from "@/components/ui/Badge.jsx"
import { DataTable } from "@/components/ui/DataTable.jsx"
import { EmptyState } from "@/components/ui/EmptyState.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { KpiCard } from "@/components/ui/KpiCard.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { cx } from "@/lib/cx.js"
import { formatNumber, formatRelative } from "@/lib/format.js"
import page from "../AppPage.module.css"
import { PageTitle } from "@/components/layout/PageTitle.jsx"
import styles from "./Admin.module.css"

export const FLAG_TEXT = {
  AUTH_REFRESH:
    "Refresh-токены в httpOnly-cookie и список сессий. Без флага — только короткий access-токен",
  GITHUB_APP: "Приём вебхуков и установка GitHub App. Без флага — анализ только по ссылке",
  QUEUE_ENABLED: "Очередь BullMQ на Redis и живой статус по SSE. Без флага — анализ в запросе",
  LLM_ENABLED: "Второе мнение LLM (бесплатный уровень, дневной лимит). Без флага — только правила",
  CHECK_RUNS: "Публикация нейтральной проверки в PR",
  METRICS_ENABLED: "Эндпоинт /metrics для Prometheus",
  DEMO_MODE: "Вход демо-мейнтейнером одной кнопкой"
}

const QUEUE_KEYS = [
  { key: "waiting", label: "ждут" },
  { key: "active", label: "в работе" },
  { key: "delayed", label: "отложены" },
  { key: "failed", label: "ошибки" },
  { key: "completed", label: "готово" }
]

export function sumQueues(queues = {}, key) {
  return Object.values(queues).reduce((sum, counts) => sum + (counts?.[key] ?? 0), 0)
}

export function systemHealth(status) {
  if (!status) {
    return null
  }
  const problems = []
  if (status.db !== "ok") {
    problems.push("база данных недоступна")
  }
  if (status.redis === "down") {
    problems.push("Redis недоступен")
  }
  return problems.length
    ? { ok: false, text: `Деградация: ${problems.join(", ")}` }
    : { ok: true, text: "Все системы работают" }
}

function formatUptime(seconds = 0) {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days) {
    return `${days} д ${hours} ч`
  }
  if (hours) {
    return `${hours} ч ${minutes} мин`
  }
  return `${minutes} мин`
}

function Arc({ value, max }) {
  const share = max ? Math.max(0, Math.min(1, value / max)) : 0
  const length = Math.PI * 20
  return (
    <svg viewBox="0 0 48 28" className={styles.arc} aria-hidden="true">
      <path d="M4 24a20 20 0 0 1 40 0" className={styles.arcTrack} />
      <path
        d="M4 24a20 20 0 0 1 40 0"
        className={styles.arcValue}
        strokeDasharray={`${share * length} ${length}`}
      />
    </svg>
  )
}

function Meter({ value, max, label }) {
  const share = max ? Math.min(1, value / max) : 0
  return (
    <div className={styles.meter}>
      <div
        className={styles.meterTrack}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
      >
        <span
          className={cx(styles.meterFill, share >= 0.9 && styles.meterHigh)}
          style={{ width: `${share * 100}%` }}
        />
      </div>
    </div>
  )
}

export default function AdminSystemPage() {
  const query = useQuery({
    queryKey: qk.system.status(),
    queryFn: ({ signal }) => getSystemStatus({ signal }),
    refetchInterval: 10_000
  })
  const status = query.data
  const health = systemHealth(status)
  const core = status?.githubRateLimit?.core
  const queues = status?.queues ?? {}
  const queueNames = Object.keys(queues)

  const webhookColumns = [
    {
      key: "deliveryId",
      header: "X-GitHub-Delivery",
      width: 140,
      render: (row) => (
        <span className={styles.mono} title={row.deliveryId}>
          {row.deliveryId.slice(0, 8)}…
        </span>
      )
    },
    {
      key: "event",
      header: "Событие",
      render: (row) => (
        <span className={styles.mono}>{row.action ? `${row.event}.${row.action}` : row.event}</span>
      )
    },
    {
      key: "repo",
      header: "Репозиторий",
      render: (row) => <span className={styles.mono}>{row.repo ?? "—"}</span>
    },
    {
      key: "result",
      header: "Результат",
      width: 180,
      render: (row) => (
        <span className={cx(styles.result, row.status >= 400 && styles.resultBad)}>
          <span className={styles.mono}>{row.status}</span> {row.result}
        </span>
      )
    },
    { key: "at", header: "Время", width: 128, render: (row) => formatRelative(row.at) }
  ]

  if (query.error) {
    return (
      <div className={page.page}>
        <PageTitle>Система</PageTitle>
        <h1 className={page.title}>Система</h1>
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    )
  }

  return (
    <div className={page.page}>
      <PageTitle>Система</PageTitle>
      <h1 className={page.title}>Система</h1>
      {!status ? (
        <Skeleton height={56} radius="var(--radius-md)" />
      ) : (
        <section
          className={cx("glass", styles.statusBar, !health.ok && styles.statusBad)}
          role="status"
        >
          <span className={styles.statusText}>
            <span className={health.ok ? "live-dot" : styles.dangerDot} aria-hidden="true" />
            {health.text}
          </span>
          <span className={styles.statusMeta}>
            <span>
              GITHUB_MODE=<b>{status.githubMode}</b>
            </span>
            <span>v{status.version}</span>
            <span>engine {status.engineVersion}</span>
            <span>аптайм {formatUptime(status.uptimeSeconds)}</span>
          </span>
        </section>
      )}

      <div className={page.kpis4}>
        <KpiCard
          label="В очереди"
          value={status ? sumQueues(queues, "waiting") : undefined}
          loading={!status}
          footer={
            status ? (
              <span className={page.muted}>
                Отложено по расписанию: {formatNumber(sumQueues(queues, "delayed"))}
              </span>
            ) : null
          }
        />
        <KpiCard
          label="В работе"
          value={status ? sumQueues(queues, "active") : undefined}
          loading={!status}
        />
        <KpiCard
          label="Ошибок за час"
          value={status?.failedLastHour}
          loading={!status}
          footer={<span className={page.muted}>FAILED-анализы за последние 60 минут</span>}
        />
        <KpiCard
          label="Лимит GitHub"
          value={core ? formatNumber(core.remaining) : "—"}
          unit={core ? `/ ${formatNumber(core.limit)}` : undefined}
          loading={!status}
          footer={
            core ? (
              <span className={styles.arcRow}>
                <Arc value={core.remaining} max={core.limit} />
                <span className={page.muted}>
                  {core.resetAt ? `сброс ${formatRelative(core.resetAt)}` : "окно в 1 час"}
                </span>
              </span>
            ) : (
              <span className={page.muted}>Режим фикстур — к GitHub API не обращаемся</span>
            )
          }
        />
      </div>

      <div className={page.split}>
        <GlassCard
          title="Очереди"
          description="Задачи BullMQ по очередям, обновление каждые 10 секунд"
        >
          {!status ? (
            <Skeleton height={160} />
          ) : queueNames.length === 0 ? (
            <EmptyState
              compact
              title="Очередь выключена"
              description="QUEUE_ENABLED=false — анализы выполняются прямо в запросе"
            />
          ) : (
            <table className={styles.queues}>
              <caption className="sr-only">Задачи по очередям</caption>
              <thead>
                <tr>
                  <th scope="col">Очередь</th>
                  {QUEUE_KEYS.map((item) => (
                    <th key={item.key} scope="col">
                      {item.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {queueNames.map((name) => (
                  <tr key={name}>
                    <th scope="row" className={styles.mono}>
                      {name}
                    </th>
                    {QUEUE_KEYS.map((item) => (
                      <td
                        key={item.key}
                        className={cx(
                          item.key === "failed" && queues[name]?.failed && styles.resultBad
                        )}
                      >
                        {formatNumber(queues[name]?.[item.key] ?? 0)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </GlassCard>
        <GlassCard title="Расход LLM" description="Бесплатный уровень, без повторов при 429">
          {!status ? (
            <Skeleton height={120} />
          ) : (
            <div className={styles.llm}>
              <p className={styles.llmValue}>
                Сегодня <b>{formatNumber(status.llmUsage.today)}</b> /{" "}
                {formatNumber(status.llmUsage.limit)} запросов
              </p>
              <Meter
                value={status.llmUsage.today}
                max={status.llmUsage.limit}
                label="Расход дневного лимита LLM"
              />
              <p className={page.muted}>
                {status.llmUsage.provider}
                {status.llmUsage.model ? ` · ${status.llmUsage.model}` : ""}
                {status.flags?.LLM_ENABLED ? "" : " · выключено флагом"}
              </p>
            </div>
          )}
        </GlassCard>
      </div>

      <GlassCard title="Флаги" description="Задаются в .env сервера, здесь только чтение">
        {!status ? (
          <Skeleton height={200} />
        ) : (
          <ul className={styles.flags}>
            {Object.entries(status.flags).map(([name, enabled]) => (
              <li key={name} className={styles.flagRow}>
                <FlagBadge name={name} enabled={enabled} />
                <span className={styles.flagText}>{FLAG_TEXT[name] ?? ""}</span>
                <span className={styles.flagState}>{enabled ? "включён" : "выключен"}</span>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      <GlassCard title="Последние вебхуки">
        <DataTable
          caption="Последние вебхуки GitHub"
          columns={webhookColumns}
          rows={status?.webhooks ?? []}
          rowKey={(row) => row.deliveryId}
          loading={!status}
          skeletonRows={4}
          density="compact"
          empty={
            <EmptyState
              compact
              title="Вебхуков ещё не было"
              description={
                status?.flags?.GITHUB_APP
                  ? "Они появятся после первого события в репозитории"
                  : "GITHUB_APP=false — вебхуки не принимаются"
              }
            />
          }
        />
      </GlassCard>

      <p className={styles.links}>
        <a href="/metrics" target="_blank" rel="noreferrer">
          /metrics (Prometheus) <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
        </a>
        <a href="/api/docs" target="_blank" rel="noreferrer">
          /api/docs (OpenAPI) <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </p>
    </div>
  )
}
