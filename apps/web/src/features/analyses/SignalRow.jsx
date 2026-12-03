import { ChevronDown } from "lucide-react"
import { useId } from "react"
import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { categoryMeta } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import { formatPoints } from "@/lib/format.js"
import { EvidenceBlock, highlightEvidence } from "./EvidenceBlock.jsx"
import styles from "./SignalList.module.css"

export function SignalRow({ signal, prUrl, expanded, onToggle, highlight, onHover }) {
  const rule = signal.rule ?? {}
  const meta = categoryMeta(rule.category)
  const panelId = useId()
  const failed = signal.status === "ERROR"
  return (
    <li
      className={cx(styles.row, highlight && styles[highlight], expanded && styles.expanded)}
      style={{ "--cat": meta.cssVar, "--cat-soft": meta.softVar }}
      data-category={rule.category}
      onMouseEnter={() => onHover?.(rule.category)}
      onMouseLeave={() => onHover?.(null)}
    >
      <button
        type="button"
        className={cx(styles.rowButton, "ring")}
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => onToggle?.(signal)}
      >
        <span className={styles.rowHead}>
          <CategoryGlyph category={rule.category} size={16} />
          <span className={styles.code}>{rule.code}</span>
          <span className={styles.name}>{rule.name}</span>
          <span className={cx(styles.points, failed && styles.pointsMuted)}>
            {failed ? "ошибка" : formatPoints(signal.points)}
          </span>
          <ChevronDown size={16} strokeWidth={1.5} className={styles.chevron} aria-hidden="true" />
        </span>
        {signal.evidence ? (
          <span className={styles.evidenceLine}>
            {highlightEvidence(signal.evidence, meta.cssVar)}
          </span>
        ) : null}
      </button>
      <div id={panelId} className={styles.panel} hidden={!expanded}>
        {expanded ? <EvidenceBlock signal={signal} prUrl={prUrl} /> : null}
      </div>
    </li>
  )
}

export function RuleRow({ rule, highlight }) {
  const meta = categoryMeta(rule.category)
  return (
    <li
      className={cx(styles.row, styles.quiet, highlight && styles[highlight])}
      style={{ "--cat": "var(--border-default)", "--cat-soft": meta.softVar }}
      data-category={rule.category}
    >
      <div className={styles.rowStatic}>
        <span className={styles.rowHead}>
          <CategoryGlyph category={rule.category} size={16} colored={false} />
          <span className={styles.code}>{rule.code}</span>
          <span className={styles.name}>{rule.name}</span>
          <span className={cx(styles.points, styles.pointsMuted)}>0</span>
        </span>
        {rule.description ? <span className={styles.evidenceLine}>{rule.description}</span> : null}
      </div>
    </li>
  )
}

export default SignalRow
