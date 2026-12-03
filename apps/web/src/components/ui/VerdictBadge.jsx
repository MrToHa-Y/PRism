import { cx } from "@/lib/cx.js"
import { verdictMeta } from "@/lib/verdict.js"
import styles from "./VerdictBadge.module.css"

function VerdictIcon({ verdict, size }) {
  if (verdict === "CLEAN") {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
        <circle cx="6" cy="6" r="4.25" fill="currentColor" />
      </svg>
    )
  }
  if (verdict === "REVIEW") {
    return (
      <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
        <circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6 2a4 4 0 0 1 0 8Z" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path
        d="M1.5 6 10.5 2.25"
        stroke="var(--spectrum-author)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path d="M1.5 6h9" stroke="var(--spectrum-diff)" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M1.5 6 10.5 9.75"
        stroke="var(--spectrum-llm)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function VerdictBadge({ verdict, size = "md", showTitle = false, className }) {
  const meta = verdictMeta(verdict)
  if (!meta) {
    return null
  }
  const iconSize = size === "lg" ? 14 : 12
  return (
    <span
      className={cx(styles.badge, styles[meta.className], styles[size], className)}
      title={meta.description}
      data-verdict={verdict}
    >
      <VerdictIcon verdict={verdict} size={iconSize} />
      <span className={styles.label}>{meta.label}</span>
      {showTitle ? <span className={styles.title}>{meta.title}</span> : null}
      <span className="sr-only">: {meta.description}</span>
    </span>
  )
}

export { VerdictIcon }
export default VerdictBadge
