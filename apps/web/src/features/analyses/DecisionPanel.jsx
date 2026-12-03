import { Check, CircleSlash, ShieldAlert } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"
import { Button } from "@/components/ui/Button.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { Textarea } from "@/components/ui/Textarea.jsx"
import { Tooltip } from "@/components/ui/Tooltip.jsx"
import { cx } from "@/lib/cx.js"
import { formatRelative } from "@/lib/format.js"
import { decisionMeta } from "@/lib/verdict.js"
import styles from "./Report.module.css"

const OPTIONS = [
  {
    value: "CONFIRMED_SLOP",
    label: "Подтвердить слоп",
    hint: "Правила не ошиблись",
    icon: <ShieldAlert size={18} strokeWidth={1.5} aria-hidden="true" />
  },
  {
    value: "FALSE_POSITIVE",
    label: "Ложное срабатывание",
    hint: "PR в порядке, правила ошиблись",
    icon: <CircleSlash size={18} strokeWidth={1.5} aria-hidden="true" />
  }
]

export const LOCKED_HINT = "Доступно после входа"

export function DecisionPanel({
  analysis,
  onDecide,
  pending = false,
  isAdmin = false,
  readOnly = false
}) {
  const [notes, setNotes] = useState(analysis.notes ?? "")
  const decided = analysis.decision && analysis.decision !== "PENDING"
  const ready = analysis.status === "DONE"
  const notesChanged = (analysis.notes ?? "") !== notes

  const decide = (decision) => onDecide({ decision, notes: notes.trim() ? notes.trim() : null })

  return (
    <GlassCard title="Ваше решение" className={styles.decision}>
      <div className={styles.decisionOptions} role="group" aria-label="Решение по PR">
        {OPTIONS.map((option) => {
          const selected = analysis.decision === option.value
          const button = (
            <button
              key={option.value}
              type="button"
              className={cx(
                styles.decisionOption,
                "ring",
                selected && "spectral-border",
                selected && styles.decisionSelected
              )}
              aria-pressed={selected}
              aria-disabled={readOnly || undefined}
              disabled={!readOnly && (!ready || pending)}
              onClick={readOnly ? undefined : () => decide(option.value)}
            >
              <span className={styles.decisionIcon}>
                {selected ? <Check size={18} strokeWidth={1.75} aria-hidden="true" /> : option.icon}
              </span>
              <span className={styles.decisionText}>
                <span className={styles.decisionLabel}>{option.label}</span>
                <span className={styles.decisionHint}>{option.hint}</span>
              </span>
            </button>
          )
          return readOnly ? (
            <Tooltip key={option.value} content={LOCKED_HINT}>
              {button}
            </Tooltip>
          ) : (
            button
          )
        })}
      </div>
      <Textarea
        label="Заметка"
        hint="Видна вам и администратору, попадает в аудит"
        value={notes}
        maxLength={2000}
        minRows={2}
        maxRows={6}
        disabled={!ready || readOnly}
        onChange={(event) => setNotes(event.target.value)}
      />
      {decided && notesChanged ? (
        <Button size="sm" onClick={() => decide(analysis.decision)} loading={pending}>
          Сохранить заметку
        </Button>
      ) : null}
      {!ready ? (
        <p className={styles.muted}>Решение можно принять, когда анализ завершится.</p>
      ) : null}
      {readOnly ? (
        <p className={styles.muted}>
          Решение принимает мейнтейнер после входа. В демо-режиме данные не меняются.
        </p>
      ) : null}
      {decided && !readOnly ? (
        <p className={styles.decisionDone} role="status">
          <span>
            {decisionMeta(analysis.decision).label}
            {analysis.decidedAt ? ` · ${formatRelative(analysis.decidedAt)}` : ""}
            {analysis.decidedBy?.name ? ` · ${analysis.decidedBy.name}` : ""}
          </span>
          <span className={styles.decisionLinks}>
            <button
              type="button"
              className={styles.linkButton}
              onClick={() =>
                onDecide({ decision: "PENDING", notes: notes.trim() ? notes.trim() : null })
              }
              disabled={pending}
            >
              Отменить
            </button>
            {isAdmin ? (
              <Link className={styles.linkButton} to="/admin/audit">
                В аудит
              </Link>
            ) : null}
          </span>
        </p>
      ) : null}
    </GlassCard>
  )
}

export default DecisionPanel
