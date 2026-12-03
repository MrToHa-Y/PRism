import { useQuery } from "@tanstack/react-query"
import { ChevronDown, Search, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { qk } from "@/api/queryKeys.js"
import { listRepositories } from "@/api/repositories.js"
import { Button } from "@/components/ui/Button.jsx"
import { Checkbox } from "@/components/ui/Checkbox.jsx"
import { Input } from "@/components/ui/Input.jsx"
import { Popover } from "@/components/ui/Popover.jsx"
import { RangeSlider } from "@/components/ui/RangeSlider.jsx"
import { useDebounce } from "@/hooks/useDebounce.js"
import { cx } from "@/lib/cx.js"
import { decisionMeta, statusMeta } from "@/lib/verdict.js"
import styles from "./Inbox.module.css"

const VERDICTS = ["CLEAN", "REVIEW", "SLOP"]
const DECISIONS = ["PENDING", "CONFIRMED_SLOP", "FALSE_POSITIVE", "ACCEPTED"]
const STATUSES = ["QUEUED", "RUNNING", "DONE", "FAILED"]
const PERIODS = [
  { days: 7, label: "7 дней" },
  { days: 30, label: "30 дней" },
  { days: 90, label: "90 дней" }
]

export function periodFrom(days, now = new Date()) {
  const date = new Date(now)
  date.setDate(date.getDate() - days)
  return date.toISOString().slice(0, 10)
}

function FilterChip({ label, value, active, onClear, children, width = 240 }) {
  return (
    <span className={cx(styles.chip, active && styles.chipActive)}>
      <Popover
        label={label}
        placement="bottom-start"
        width={width}
        trigger={
          <button type="button" className={cx(styles.chipButton, "ring")}>
            {label}
            {value ? <span className={styles.chipValue}>{value}</span> : null}
            {active ? null : <ChevronDown size={14} strokeWidth={1.5} aria-hidden="true" />}
          </button>
        }
      >
        {children}
      </Popover>
      {active ? (
        <button
          type="button"
          className={styles.chipClear}
          onClick={onClear}
          aria-label={`Сбросить фильтр «${label}»`}
        >
          <X size={12} strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : null}
    </span>
  )
}

function OptionList({ options, value, onSelect, close }) {
  return (
    <div role="listbox" className={styles.options}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="option"
          aria-selected={option.value === value}
          className={cx(styles.option, option.value === value && styles.optionActive)}
          onClick={() => {
            onSelect(option.value)
            close()
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function ScorePanel({ filters, onChange, close }) {
  const [range, setRange] = useState([filters.minScore ?? 0, filters.maxScore ?? 100])
  return (
    <div className={styles.panel}>
      <RangeSlider label="Скор" value={range} onChange={setRange} labels={["Скор от", "Скор до"]} />
      <Button
        size="sm"
        variant="primary"
        spectral={false}
        onClick={() => {
          onChange({
            minScore: range[0] > 0 ? range[0] : undefined,
            maxScore: range[1] < 100 ? range[1] : undefined
          })
          close()
        }}
      >
        Применить
      </Button>
    </div>
  )
}

function AuthorPanel({ value, onChange, close }) {
  const [author, setAuthor] = useState(value ?? "")
  return (
    <form
      className={styles.panel}
      onSubmit={(event) => {
        event.preventDefault()
        onChange({ author: author.trim() || undefined })
        close()
      }}
    >
      <Input
        label="Логин GitHub"
        mono
        value={author}
        data-autofocus
        onChange={(event) => setAuthor(event.target.value)}
        placeholder="code-helper-2026"
      />
      <Button size="sm" type="submit" variant="primary" spectral={false}>
        Применить
      </Button>
    </form>
  )
}

export function hasActiveFilters(filters) {
  return [
    "verdict",
    "repositoryId",
    "author",
    "minScore",
    "maxScore",
    "decision",
    "status",
    "from",
    "q"
  ].some((key) => {
    const value = filters[key]
    return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== ""
  })
}

export function AnalysisFilters({ filters, onChange, onReset }) {
  const [search, setSearch] = useState(filters.q ?? "")
  const debounced = useDebounce(search, 300)
  const repositories = useQuery({
    queryKey: qk.repositories.list({ limit: 100 }),
    queryFn: ({ signal }) => listRepositories({ limit: 100 }, { signal }),
    staleTime: 60_000
  })

  const latest = useRef({ q: filters.q, onChange })
  latest.current = { q: filters.q, onChange }

  useEffect(() => {
    if ((latest.current.q ?? "") !== debounced) {
      latest.current.onChange({ q: debounced || undefined })
    }
  }, [debounced])

  useEffect(() => {
    setSearch(filters.q ?? "")
  }, [filters.q])

  const verdicts = filters.verdict ?? []
  const repoList = repositories.data?.data ?? repositories.data ?? []
  const repo = Array.isArray(repoList)
    ? repoList.find((item) => item.id === filters.repositoryId)
    : null
  const period = PERIODS.find((item) => periodFrom(item.days) === filters.from)
  const scoreActive = filters.minScore !== undefined || filters.maxScore !== undefined

  return (
    <div className={styles.filters} role="search" aria-label="Фильтры анализов">
      <div className={styles.chips}>
        <FilterChip
          label="Вердикт"
          value={verdicts.join(", ")}
          active={verdicts.length > 0}
          onClear={() => onChange({ verdict: undefined })}
          width={200}
        >
          <div className={styles.panel}>
            {VERDICTS.map((verdict) => (
              <Checkbox
                key={verdict}
                label={verdict}
                checked={verdicts.includes(verdict)}
                onChange={() =>
                  onChange({
                    verdict: verdicts.includes(verdict)
                      ? verdicts.filter((item) => item !== verdict)
                      : [...verdicts, verdict]
                  })
                }
              />
            ))}
          </div>
        </FilterChip>
        <FilterChip
          label="Репозиторий"
          value={repo?.fullName}
          active={filters.repositoryId !== undefined}
          onClear={() => onChange({ repositoryId: undefined })}
          width={280}
        >
          {({ close }) => (
            <OptionList
              close={close}
              value={filters.repositoryId}
              onSelect={(value) => onChange({ repositoryId: value })}
              options={
                Array.isArray(repoList)
                  ? repoList.map((item) => ({ value: item.id, label: item.fullName }))
                  : []
              }
            />
          )}
        </FilterChip>
        <FilterChip
          label="Автор"
          value={filters.author}
          active={Boolean(filters.author)}
          onClear={() => onChange({ author: undefined })}
        >
          {({ close }) => <AuthorPanel value={filters.author} onChange={onChange} close={close} />}
        </FilterChip>
        <FilterChip
          label="Скор"
          value={scoreActive ? `${filters.minScore ?? 0}–${filters.maxScore ?? 100}` : null}
          active={scoreActive}
          onClear={() => onChange({ minScore: undefined, maxScore: undefined })}
          width={280}
        >
          {({ close }) => <ScorePanel filters={filters} onChange={onChange} close={close} />}
        </FilterChip>
        <FilterChip
          label="Решение"
          value={filters.decision ? decisionMeta(filters.decision).label : null}
          active={Boolean(filters.decision)}
          onClear={() => onChange({ decision: undefined })}
        >
          {({ close }) => (
            <OptionList
              close={close}
              value={filters.decision}
              onSelect={(value) => onChange({ decision: value })}
              options={DECISIONS.map((value) => ({ value, label: decisionMeta(value).label }))}
            />
          )}
        </FilterChip>
        <FilterChip
          label="Статус"
          value={filters.status ? statusMeta(filters.status).label : null}
          active={Boolean(filters.status)}
          onClear={() => onChange({ status: undefined })}
          width={200}
        >
          {({ close }) => (
            <OptionList
              close={close}
              value={filters.status}
              onSelect={(value) => onChange({ status: value })}
              options={STATUSES.map((value) => ({ value, label: statusMeta(value).label }))}
            />
          )}
        </FilterChip>
        <FilterChip
          label="Период"
          value={period?.label ?? (filters.from ? `с ${filters.from}` : null)}
          active={Boolean(filters.from)}
          onClear={() => onChange({ from: undefined })}
          width={200}
        >
          {({ close }) => (
            <OptionList
              close={close}
              value={period?.days}
              onSelect={(days) => onChange({ from: periodFrom(days) })}
              options={PERIODS.map((item) => ({ value: item.days, label: item.label }))}
            />
          )}
        </FilterChip>
      </div>
      <div className={styles.searchRow}>
        <Input
          size="sm"
          type="search"
          aria-label="Поиск по заголовку или PR"
          placeholder="Заголовок или owner/repo#N"
          iconLeft={<Search size={14} strokeWidth={1.75} />}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className={styles.search}
        />
        {hasActiveFilters(filters) ? (
          <Button size="sm" variant="ghost" onClick={onReset}>
            Сбросить
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export default AnalysisFilters
