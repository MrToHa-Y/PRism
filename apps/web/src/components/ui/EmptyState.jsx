import { useSvgId } from "@/hooks/useSvgId.js"
import { cx } from "@/lib/cx.js"
import styles from "./EmptyState.module.css"

const WHITE = "var(--text-primary)"

export function EmptyIllustration({ broken = false }) {
  const uid = useSvgId("empty")
  const inId = `${uid}-in`
  const outId = `${uid}-out`
  return (
    <svg
      className={styles.art}
      viewBox="0 0 160 64"
      width="160"
      height="64"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={inId} x1="0" x2="1">
          <stop offset="0" style={{ stopColor: WHITE, stopOpacity: 0 }} />
          <stop offset="1" style={{ stopColor: WHITE, stopOpacity: 0.7 }} />
        </linearGradient>
        <linearGradient id={outId} x1="0" x2="1">
          <stop offset="0" style={{ stopColor: WHITE, stopOpacity: 0.5 }} />
          <stop offset="1" style={{ stopColor: WHITE, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {broken ? (
        <>
          <path d="M4 36h34" stroke={`url(#${inId})`} strokeWidth="1.5" strokeLinecap="round" />
          <path
            d="M42 36h4M50 36h2"
            style={{ stroke: WHITE }}
            strokeOpacity="0.4"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </>
      ) : (
        <path d="M4 38 64 34" stroke={`url(#${inId})`} strokeWidth="1.5" strokeLinecap="round" />
      )}
      <path
        d="M80 8 108 56H52Z"
        style={{ fill: "var(--glass-fill)", stroke: "var(--border-strong)" }}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {broken ? null : (
        <path d="M94 34h62" stroke={`url(#${outId})`} strokeWidth="1.5" strokeLinecap="round" />
      )}
    </svg>
  )
}

export function EmptyState({ title, description, action, compact = false, className }) {
  return (
    <div className={cx(styles.root, compact && styles.compact, className)}>
      <EmptyIllustration />
      <div className={styles.text}>
        <h3 className={styles.title}>{title}</h3>
        {description ? <p className={styles.description}>{description}</p> : null}
      </div>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  )
}

export default EmptyState
