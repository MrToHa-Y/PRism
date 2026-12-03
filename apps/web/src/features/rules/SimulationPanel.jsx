import { ArrowRight } from "lucide-react"
import { Link } from "react-router"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { VerdictBadge } from "@/components/ui/VerdictBadge.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { cx } from "@/lib/cx.js"
import { formatNumber } from "@/lib/format.js"
import styles from "./Rules.module.css"

const VERDICTS = [
  { key: "CLEAN", className: "dist_clean" },
  { key: "REVIEW", className: "dist_review" },
  { key: "SLOP", className: "dist_slop" }
]

export function VerdictDistribution({ label, counts = {}, total }) {
  const sum = total ?? VERDICTS.reduce((acc, item) => acc + (counts[item.key] ?? 0), 0)
  return (
    <div className={styles.dist}>
      <div className={styles.distHead}>
        <span className={styles.distLabel}>{label}</span>
        <span className={styles.distNumbers}>
          {VERDICTS.map((item) => (
            <span key={item.key}>
              {item.key} {formatNumber(counts[item.key] ?? 0)}
            </span>
          ))}
        </span>
      </div>
      <div
        className={styles.distBar}
        role="img"
        aria-label={`${label}: ${VERDICTS.map((item) => `${item.key} ${counts[item.key] ?? 0}`).join(", ")}`}
      >
        {VERDICTS.map((item) =>
          counts[item.key] ? (
            <span
              key={item.key}
              className={styles[item.className]}
              style={{ flexGrow: sum ? counts[item.key] : 0 }}
            />
          ) : null
        )}
      </div>
    </div>
  )
}

export function verdictChanges(result) {
  const list = result?.changes ?? []
  const count = list.filter((change) => change.before.verdict !== change.after.verdict).length
  const truncated = list.length < (result?.changed ?? 0) && count === list.length
  return { count, truncated }
}

export function SimulationPanel({ result, loading = false, error, hasChanges = false, onRetry }) {
  const verdict = verdictChanges(result)
  return (
    <GlassCard
      title="Симулятор «что если»"
      description="Пересчёт последних анализов за 30 дней на новых весах. Ничего не сохраняется"
      className={styles.simulator}
    >
      {!hasChanges ? (
        <p className={styles.simHint}>
          Измените вес правила, чтобы увидеть, как поменяются вердикты за 30 дней
        </p>
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : !result ? (
        <div className={styles.simBody} aria-busy="true">
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={96} />
        </div>
      ) : (
        <div className={cx(styles.simBody, loading && styles.simLoading)} aria-live="polite">
          <VerdictDistribution label="Сейчас" counts={result.before} total={result.sampleSize} />
          <VerdictDistribution label="После" counts={result.after} total={result.sampleSize} />
          <p className={styles.simSummary}>
            Сменят вердикт:{" "}
            <strong>
              {verdict.truncated ? "от " : ""}
              {formatNumber(verdict.count)} PR
            </strong>{" "}
            из {formatNumber(result.sampleSize)} · скор изменится у{" "}
            <strong>{formatNumber(result.changed)}</strong>
          </p>
          <dl className={styles.simMetrics}>
            <div>
              <dt>Ложных срабатываний уйдёт</dt>
              <dd>{formatNumber(result.falsePositivesResolved)}</dd>
            </div>
            <div>
              <dt>Подтверждённых слопов потеряем</dt>
              <dd>{formatNumber(result.truePositivesLost)}</dd>
            </div>
          </dl>
          {result.changes?.length ? (
            <ul className={styles.changes}>
              {result.changes.map((change) => (
                <li key={change.id}>
                  <Link
                    to={`/app/analyses/${change.id}`}
                    className={cx(
                      styles.change,
                      change.before.verdict !== change.after.verdict && styles.changeMoved
                    )}
                  >
                    <span className={styles.changeKey}>{change.prKey}</span>
                    <span className={styles.changeVerdicts}>
                      {change.before.verdict === change.after.verdict ? (
                        <VerdictBadge verdict={change.after.verdict} size="sm" />
                      ) : (
                        <>
                          <VerdictBadge verdict={change.before.verdict} size="sm" />
                          <ArrowRight size={12} strokeWidth={1.75} aria-label="станет" />
                          <VerdictBadge verdict={change.after.verdict} size="sm" />
                        </>
                      )}
                    </span>
                    <span className={styles.changeScore}>
                      {change.before.score} → {change.after.score}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </GlassCard>
  )
}

export default SimulationPanel
