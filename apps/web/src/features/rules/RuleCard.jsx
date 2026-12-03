import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { cx } from "@/lib/cx.js"
import { categoryMeta } from "@/lib/categories.js"
import styles from "./Rules.module.css"

export function RuleCard({ rule, className }) {
  const meta = categoryMeta(rule.category)
  return (
    <article
      className={cx(styles.card, !rule.enabled && styles.cardDisabled, className)}
      style={{ "--cat": meta.cssVar, "--cat-soft": meta.softVar }}
      aria-labelledby={`rule-${rule.code}`}
    >
      <header className={styles.cardHead}>
        <span className={styles.code}>
          <CategoryGlyph category={rule.category} size={14} />
          {rule.code}
        </span>
        <span className={styles.weight}>{rule.weight > 0 ? `до ${rule.weight}` : "0 · метка"}</span>
      </header>
      <h3 id={`rule-${rule.code}`} className={styles.cardTitle}>
        {rule.name}
      </h3>
      <p className={styles.cardText}>{rule.description}</p>
      {rule.exampleEvidence ? (
        <p className={styles.example}>
          <span className={styles.exampleLabel}>Пример</span>
          {rule.exampleEvidence}
        </p>
      ) : null}
      {rule.howToAvoid ? (
        <div className={styles.avoid}>
          <span className={styles.avoidLabel}>Как не попасть под правило</span>
          <p>{rule.howToAvoid}</p>
        </div>
      ) : null}
      {!rule.enabled ? <p className={styles.disabledNote}>Правило выключено</p> : null}
    </article>
  )
}

export default RuleCard
