import { MAX_RULE_WEIGHT } from "@prism/shared"
import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { Toggle } from "@/components/ui/Toggle.jsx"
import { cx } from "@/lib/cx.js"
import { categoryMeta } from "@/lib/categories.js"
import styles from "./Rules.module.css"

export function RuleWeightRow({
  rule,
  weight,
  enabled,
  precision,
  onWeightChange,
  onEnabledChange
}) {
  const meta = categoryMeta(rule.category)
  const changed = weight !== rule.weight || enabled !== rule.enabled
  return (
    <li
      className={cx(
        styles.weightRow,
        changed && styles.weightChanged,
        !enabled && styles.weightOff
      )}
      style={{ "--cat": meta.cssVar }}
    >
      <div className={styles.weightMain}>
        <span className={styles.code}>
          <CategoryGlyph category={rule.category} size={14} />
          {rule.code}
        </span>
        <span className={styles.weightName}>{rule.name}</span>
        {precision?.enoughData ? (
          <span className={cx(styles.weightPrecision, precision.lowPrecision && styles.low)}>
            точность {Math.round((precision.precision ?? 0) * 100)}% · n={precision.n}
          </span>
        ) : null}
      </div>
      <div className={styles.weightControls}>
        <label className={styles.weightSlider}>
          <span className="sr-only">Вес правила {rule.code}</span>
          <input
            type="range"
            min={0}
            max={MAX_RULE_WEIGHT}
            step={1}
            value={weight}
            disabled={!enabled}
            onChange={(event) => onWeightChange(Number(event.target.value))}
            style={{ "--fill": `${(weight / MAX_RULE_WEIGHT) * 100}%` }}
          />
        </label>
        <span className={styles.weightValue}>
          {changed && weight !== rule.weight ? (
            <span className={styles.weightWas}>{rule.weight} →</span>
          ) : null}
          {weight}
        </span>
        <Toggle
          aria-label={`Правило ${rule.code} включено`}
          checked={enabled}
          onChange={onEnabledChange}
        />
      </div>
    </li>
  )
}

export default RuleWeightRow
