import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronDown } from "lucide-react"
import { useMemo, useState } from "react"
import { Link } from "react-router"
import { listAudit } from "@/api/audit.js"
import { qk } from "@/api/queryKeys.js"
import { listRules, simulateRules, updateRule } from "@/api/rules.js"
import { getRulesPrecision } from "@/api/stats.js"
import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { ConfirmDialog } from "@/components/ui/ConfirmDialog.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { RuleWeightRow } from "@/features/rules/RuleWeightRow.jsx"
import rules from "@/features/rules/Rules.module.css"
import { SimulationPanel } from "@/features/rules/SimulationPanel.jsx"
import { useDebounce } from "@/hooks/useDebounce.js"
import { categoryList, categoryMeta } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import { messageFor } from "@/lib/errors.js"
import { formatDate, plural } from "@/lib/format.js"
import page from "../AppPage.module.css"
import { PageTitle } from "@/components/layout/PageTitle.jsx"

const AUDIT_PARAMS = { entity: "Rule", action: "rule.update", limit: 1 }

export function draftChanges(list = [], draft = {}) {
  return list
    .map((rule) => {
      const next = draft[rule.code]
      if (!next) {
        return null
      }
      const body = {}
      if (next.weight !== undefined && next.weight !== rule.weight) {
        body.weight = next.weight
      }
      if (next.enabled !== undefined && next.enabled !== rule.enabled) {
        body.enabled = next.enabled
      }
      return Object.keys(body).length ? { rule, body } : null
    })
    .filter(Boolean)
}

export function simulationBody(changes) {
  const weights = {}
  const enabled = {}
  for (const { rule, body } of changes) {
    if (body.weight !== undefined) {
      weights[rule.code] = body.weight
    }
    if (body.enabled !== undefined) {
      enabled[rule.code] = body.enabled
    }
  }
  return Object.keys(enabled).length ? { weights, enabled, days: 30 } : { weights, days: 30 }
}

async function applySequential(changes) {
  let saved = 0
  for (const { rule, body } of changes) {
    await updateRule(rule.id, body)
    saved += 1
  }
  return saved
}

function PrecisionCard({ data, error, onRetry }) {
  const [open, setOpen] = useState(false)
  const rows = (data ?? []).filter((row) => row.n > 0)
  const low = rows.filter((row) => row.lowPrecision).length
  return (
    <GlassCard
      title="Точность правил"
      description={
        data
          ? `По решениям мейнтейнеров: доля подтверждённых среди сработавших. Ниже 70% — правило стоит ослабить${low ? ` · ${low} ${plural(low, "правило", "правила", "правил")} ниже порога` : ""}`
          : "Загружаем статистику решений"
      }
      actions={
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          iconRight={
            <ChevronDown
              size={14}
              strokeWidth={1.75}
              style={{ transform: open ? "rotate(180deg)" : undefined }}
            />
          }
        >
          {open ? "Свернуть" : "Показать"}
        </Button>
      }
    >
      {!open ? null : error ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : !data ? (
        <Skeleton height={200} />
      ) : rows.length === 0 ? (
        <p className={page.muted}>Решений пока нет — точность появится после первых разборов</p>
      ) : (
        <ul className={rules.precisionList}>
          {rows.map((row) => (
            <li
              key={row.ruleId}
              className={rules.precisionRow}
              style={{ "--cat": categoryMeta(row.category).cssVar }}
            >
              <span className={rules.code}>
                <CategoryGlyph category={row.category} size={12} />
                {row.code}
              </span>
              <span className={rules.precisionTrack} aria-hidden="true">
                {row.precision !== null ? (
                  <span
                    className={cx(rules.precisionDot, row.lowPrecision && rules.precisionDotLow)}
                    style={{ left: `${row.precision * 100}%` }}
                  />
                ) : null}
              </span>
              <span className={rules.precisionValue}>
                {row.precision === null ? "—" : `${Math.round(row.precision * 100)}%`} · n={row.n}
                {!row.enoughData ? "*" : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && data ? (
        <p className={page.muted}>* мало решений (меньше 5) — оценка неустойчива</p>
      ) : null}
    </GlassCard>
  )
}

export default function AdminRulesPage() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [draft, setDraft] = useState({})
  const [confirm, setConfirm] = useState(false)

  const query = useQuery({
    queryKey: qk.rules.list({ includeDisabled: true }),
    queryFn: ({ signal }) => listRules({ includeDisabled: true }, { signal })
  })
  const precision = useQuery({
    queryKey: qk.stats.rules(),
    queryFn: ({ signal }) => getRulesPrecision({ signal })
  })
  const lastChange = useQuery({
    queryKey: qk.audit.list(AUDIT_PARAMS),
    queryFn: ({ signal }) => listAudit(AUDIT_PARAMS, { signal })
  })

  const list = useMemo(() => (Array.isArray(query.data) ? query.data : []), [query.data])
  const changes = useMemo(() => draftChanges(list, draft), [list, draft])
  const body = useMemo(() => simulationBody(changes), [changes])
  const debouncedBody = useDebounce(body, 400)
  const debouncedKey = JSON.stringify(debouncedBody)
  const hasChanges = changes.length > 0

  const simulation = useQuery({
    queryKey: ["rules", "simulate", debouncedKey],
    queryFn: ({ signal }) => simulateRules(debouncedBody, { signal }),
    enabled:
      hasChanges &&
      Object.keys(debouncedBody.weights).length + Object.keys(debouncedBody.enabled ?? {}).length >
        0,
    placeholderData: (previous) => previous,
    staleTime: 60_000
  })

  const apply = useMutation({
    mutationFn: () => applySequential(changes),
    onSuccess: (saved) => {
      toast.success(`Применено: ${saved} ${plural(saved, "правило", "правила", "правил")}`)
      setDraft({})
      setConfirm(false)
    },
    onError: (error) => toast.error(messageFor(error)),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: qk.rules.all() })
      queryClient.invalidateQueries({ queryKey: qk.audit.list(AUDIT_PARAMS) })
    }
  })

  const precisionByCode = useMemo(
    () => new Map((precision.data ?? []).map((row) => [row.code, row])),
    [precision.data]
  )
  const groups = categoryList()
    .map((meta) => ({ ...meta, items: list.filter((rule) => rule.category === meta.key) }))
    .filter((group) => group.items.length)

  const setRule = (code, patch) =>
    setDraft((current) => ({ ...current, [code]: { ...current[code], ...patch } }))

  const latest = list.reduce(
    (best, rule) => (!best || rule.updatedAt > best ? rule.updatedAt : best),
    null
  )
  const lastActor = lastChange.data?.data?.[0]?.actor?.name

  return (
    <div className={page.page}>
      <PageTitle>Правила движка</PageTitle>
      <header className={page.header}>
        <div className={page.heading}>
          <h1 className={page.title}>Правила движка</h1>
          <p className={page.muted}>
            {list.length} правил
            {latest ? ` · изменено ${formatDate(latest)}` : ""}
            {lastActor ? ` пользователем ${lastActor}` : ""} ·{" "}
            <Link to="/admin/audit?entity=Rule" className={page.link}>
              История в аудите
            </Link>
          </p>
        </div>
      </header>

      <PrecisionCard
        data={precision.data}
        error={precision.error}
        onRetry={() => precision.refetch()}
      />

      {query.error ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <div className={cx(page.split, rules.rulesSplit)}>
          <div className={page.stack}>
            {query.isPending
              ? [0, 1, 2].map((index) => (
                  <Skeleton key={index} height={180} radius="var(--radius-lg)" />
                ))
              : groups.map((group) => (
                  <GlassCard key={group.key} padding="none" className={rules.groupCard}>
                    <header
                      className={cx(rules.groupHead, rules.groupCardHead)}
                      style={{ "--cat": group.cssVar }}
                    >
                      <CategoryGlyph category={group.key} size={16} />
                      <h2 className="t-h3">{group.label}</h2>
                      <span className={rules.groupMeta}>
                        до{" "}
                        {group.items.reduce((sum, rule) => {
                          const next = draft[rule.code] ?? {}
                          const enabled = next.enabled ?? rule.enabled
                          return sum + (enabled ? (next.weight ?? rule.weight) : 0)
                        }, 0)}{" "}
                        баллов
                      </span>
                    </header>
                    <ul className={rules.weightList}>
                      {group.items.map((rule) => (
                        <RuleWeightRow
                          key={rule.code}
                          rule={rule}
                          weight={draft[rule.code]?.weight ?? rule.weight}
                          enabled={draft[rule.code]?.enabled ?? rule.enabled}
                          precision={precisionByCode.get(rule.code)}
                          onWeightChange={(weight) => setRule(rule.code, { weight })}
                          onEnabledChange={(enabled) => setRule(rule.code, { enabled })}
                        />
                      ))}
                    </ul>
                  </GlassCard>
                ))}
          </div>
          <SimulationPanel
            hasChanges={hasChanges}
            result={simulation.data}
            loading={simulation.isFetching}
            error={simulation.error}
            onRetry={() => simulation.refetch()}
          />
        </div>
      )}

      {hasChanges ? (
        <div className={cx("glass", rules.applyBar)} role="status">
          <span className={page.lead}>
            Изменено {changes.length} {plural(changes.length, "правило", "правила", "правил")}
          </span>
          <div className={rules.applyActions}>
            <Button variant="ghost" size="sm" onClick={() => setDraft({})}>
              Сбросить
            </Button>
            <Button variant="primary" size="sm" onClick={() => setConfirm(true)}>
              Применить
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => apply.mutate()}
        loading={apply.isPending}
        title="Применить новые веса?"
        description="Новые веса применятся к будущим анализам. Прошлые анализы не пересчитываются. Изменение записывается в аудит."
        consequences={
          <ul className={rules.consequences}>
            {changes.map(({ rule, body: change }) => (
              <li key={rule.code}>
                <span className={page.mono}>{rule.code}</span>
                {change.weight !== undefined ? ` · вес ${rule.weight} → ${change.weight}` : ""}
                {change.enabled !== undefined
                  ? change.enabled
                    ? " · включить"
                    : " · выключить"
                  : ""}
              </li>
            ))}
          </ul>
        }
        confirmLabel="Применить"
      />
    </div>
  )
}
