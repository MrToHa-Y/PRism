import { DEFAULT_THRESHOLDS } from "@prism/shared"
import { Link } from "react-router"
import { ScoreGauge } from "@/components/prism/ScoreGauge.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { VerdictBadge } from "@/components/ui/VerdictBadge.jsx"
import { verdictMeta } from "@/lib/verdict.js"
import styles from "./Report.module.css"

export function ScoreCard({ score, verdict, repository, readOnly = false }) {
  const thresholds = {
    reviewThreshold: repository?.reviewThreshold ?? DEFAULT_THRESHOLDS.reviewThreshold,
    slopThreshold: repository?.slopThreshold ?? DEFAULT_THRESHOLDS.slopThreshold
  }
  return (
    <GlassCard className={styles.scoreCard} aria-label="Скор">
      <ScoreGauge score={score ?? 0} thresholds={thresholds} />
      {verdict ? <VerdictBadge verdict={verdict} size="lg" showTitle /> : null}
      {verdict ? <p className={styles.verdictText}>{verdictMeta(verdict)?.description}</p> : null}
      <p className={styles.thresholds}>
        Пороги репозитория: REVIEW от {thresholds.reviewThreshold}, SLOP от{" "}
        {thresholds.slopThreshold}
        {repository?.id && !readOnly ? (
          <>
            {" · "}
            <Link to={`/app/repositories/${repository.id}`} className={styles.inlineLink}>
              Изменить
            </Link>
          </>
        ) : null}
      </p>
    </GlassCard>
  )
}

export default ScoreCard
