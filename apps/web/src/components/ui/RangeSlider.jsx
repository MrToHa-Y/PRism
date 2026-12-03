import { useId } from "react"
import { cx } from "@/lib/cx.js"
import styles from "./Slider.module.css"

export function RangeSlider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  minGap = 1,
  labels = ["Нижний порог", "Верхний порог"],
  disabled = false,
  className
}) {
  const id = useId()
  const [low, high] = value
  const span = max - min
  const lowPercent = ((low - min) / span) * 100
  const highPercent = ((high - min) / span) * 100

  return (
    <div className={cx(styles.root, disabled && styles.disabled, className)}>
      {label ? (
        <div className={styles.head}>
          <span id={`${id}-label`} className={styles.label}>
            {label}
          </span>
          <span className={styles.output}>
            {low} · {high}
          </span>
        </div>
      ) : null}
      <div
        className={styles.track}
        role="group"
        aria-labelledby={label ? `${id}-label` : undefined}
      >
        <span className={styles.zones} aria-hidden="true">
          <span className={styles.zoneClean} style={{ width: `${lowPercent}%` }} />
          <span className={styles.zoneReview} style={{ width: `${highPercent - lowPercent}%` }} />
          <span className={styles.zoneSlop} />
        </span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={low}
          disabled={disabled}
          className={styles.thumbInput}
          aria-label={labels[0]}
          onChange={(event) =>
            onChange([Math.min(Number(event.target.value), high - minGap), high])
          }
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={high}
          disabled={disabled}
          className={styles.thumbInput}
          aria-label={labels[1]}
          onChange={(event) => onChange([low, Math.max(Number(event.target.value), low + minGap)])}
        />
      </div>
      <div className={styles.legend} aria-hidden="true">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  )
}

export default RangeSlider
