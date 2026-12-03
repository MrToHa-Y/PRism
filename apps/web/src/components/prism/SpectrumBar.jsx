import { CATEGORY_KEYS } from "@prism/shared"
import { Tooltip } from "@/components/ui/Tooltip.jsx"
import { categoryMeta } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import { formatScorePoints } from "@/lib/format.js"
import { CategoryGlyph } from "./CategoryGlyph.jsx"
import styles from "./SpectrumBar.module.css"

export function spectrumSegments(categoryPoints = {}) {
  return CATEGORY_KEYS.map((key) => ({
    key,
    points: Math.max(0, Number(categoryPoints[key] ?? 0))
  })).filter((segment) => segment.points > 0)
}

function Breakdown({ score, categoryPoints }) {
  return (
    <div className={styles.breakdown}>
      <p className={styles.breakdownTitle}>
        Скор <span>{formatScorePoints(score)}</span>
      </p>
      <ul>
        {CATEGORY_KEYS.map((key) => {
          const points = Number(categoryPoints[key] ?? 0)
          return (
            <li key={key} className={cx(points <= 0 && styles.zero)}>
              <CategoryGlyph category={key} size={12} />
              <span className={styles.breakdownName}>{categoryMeta(key).label}</span>
              <span className={styles.breakdownPoints}>{formatScorePoints(points)}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function SpectrumBar({
  score = 0,
  categoryPoints = {},
  variant = "table",
  showScore = true,
  withTooltip = variant === "table",
  className
}) {
  const segments = spectrumSegments(categoryPoints)
  const clean = segments.length === 0
  const label = clean
    ? `Скор ${formatScorePoints(score)}: чистый луч`
    : `Скор ${formatScorePoints(score)}: ${segments
        .map((segment) => `${categoryMeta(segment.key).label} ${formatScorePoints(segment.points)}`)
        .join(", ")}`

  const bar = (
    <div
      className={cx(styles.root, styles[variant], className)}
      role="img"
      aria-label={label}
      tabIndex={withTooltip ? 0 : undefined}
    >
      <div className={styles.track}>
        {clean ? (
          <span className={styles.clean} data-testid="spectrum-clean" />
        ) : (
          segments.map((segment) => (
            <span
              key={segment.key}
              className={styles.segment}
              data-category={segment.key}
              style={{
                width: `${Math.min(segment.points, 100)}%`,
                background: categoryMeta(segment.key).cssVar
              }}
            />
          ))
        )}
      </div>
      {showScore ? <span className={styles.score}>{formatScorePoints(score)}</span> : null}
    </div>
  )

  if (!withTooltip) {
    return bar
  }
  return (
    <Tooltip content={<Breakdown score={score} categoryPoints={categoryPoints} />}>{bar}</Tooltip>
  )
}

export default SpectrumBar
