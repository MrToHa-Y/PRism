import { X } from "lucide-react"
import { useMemo, useState } from "react"
import { Tabs } from "@/components/ui/Tabs.jsx"
import { categoryMeta } from "@/lib/categories.js"
import { formatScorePoints, plural } from "@/lib/format.js"
import { RuleRow, SignalRow } from "./SignalRow.jsx"
import styles from "./SignalList.module.css"

const AUTO_EXPANDED = 3

export function sortSignals(signals = []) {
  return [...signals].sort(
    (a, b) =>
      Number(b.status === "TRIGGERED") - Number(a.status === "TRIGGERED") ||
      Number(b.points ?? 0) - Number(a.points ?? 0)
  )
}

function rowHighlight(category, activeCategory) {
  if (!activeCategory) {
    return null
  }
  return category === activeCategory ? "highlighted" : "dimmed"
}

export function SignalList({
  score,
  signals = [],
  notTriggered = [],
  prUrl,
  activeCategory,
  selectedCategory,
  onCategoryHover,
  onSelectCategory,
  onSignalOpen
}) {
  const [tab, setTab] = useState("triggered")
  const sorted = useMemo(() => sortSignals(signals), [signals])
  const [expanded, setExpanded] = useState(
    () => new Set(sorted.slice(0, AUTO_EXPANDED).map((signal) => signal.id))
  )
  const [showQuiet, setShowQuiet] = useState(false)
  const triggeredCount = sorted.filter((signal) => signal.status === "TRIGGERED").length
  const total = sorted.length + notTriggered.length
  const filter = (category) => !selectedCategory || category === selectedCategory
  const visibleSignals = sorted.filter((signal) => filter(signal.rule?.category))
  const visibleRules = notTriggered.filter((rule) => filter(rule.category))
  const quietOpen = tab === "all" || showQuiet

  const toggle = (signal) => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(signal.id)) {
        next.delete(signal.id)
      } else {
        next.add(signal.id)
      }
      return next
    })
    onSignalOpen?.(signal.rule?.category)
  }

  return (
    <section className={styles.root} aria-labelledby="signals-title">
      <header className={styles.header}>
        <h2 id="signals-title" className={styles.title}>
          Почему {formatScorePoints(score)}{" "}
          {plural(Math.round(score ?? 0), "балл", "балла", "баллов")}
        </h2>
        <Tabs
          label="Какие правила показать"
          value={tab}
          onChange={setTab}
          items={[
            { value: "triggered", label: "Сработали", count: triggeredCount },
            { value: "all", label: "Все", count: total }
          ]}
        />
      </header>
      {selectedCategory ? (
        <div className={styles.filterChip}>
          <span
            className={styles.filterDot}
            style={{ background: categoryMeta(selectedCategory).cssVar }}
            aria-hidden="true"
          />
          Категория: {categoryMeta(selectedCategory).label}
          <button
            type="button"
            className={styles.filterReset}
            onClick={() => onSelectCategory?.(null)}
            aria-label="Сбросить фильтр по категории"
          >
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {visibleSignals.length ? (
        <ul className={styles.list}>
          {visibleSignals.map((signal) => (
            <SignalRow
              key={signal.id}
              signal={signal}
              prUrl={prUrl}
              expanded={expanded.has(signal.id)}
              onToggle={toggle}
              onHover={onCategoryHover}
              highlight={rowHighlight(signal.rule?.category, activeCategory)}
            />
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>
          {selectedCategory
            ? "В этой категории ничего не сработало"
            : "Ни одно правило не сработало — свет прошёл неразложенным"}
        </p>
      )}
      {visibleRules.length ? (
        <div className={styles.quietGroup}>
          {tab === "triggered" ? (
            <button
              type="button"
              className={styles.quietToggle}
              aria-expanded={showQuiet}
              onClick={() => setShowQuiet((value) => !value)}
            >
              Не сработало: {visibleRules.length}{" "}
              {plural(visibleRules.length, "правило", "правила", "правил")}
            </button>
          ) : (
            <h3 className={styles.quietTitle}>Не сработало</h3>
          )}
          {quietOpen ? (
            <ul className={styles.list}>
              {visibleRules.map((rule) => (
                <RuleRow
                  key={rule.id}
                  rule={rule}
                  highlight={rowHighlight(rule.category, activeCategory)}
                />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

export default SignalList
