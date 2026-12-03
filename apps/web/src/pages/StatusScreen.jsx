import { RefractionBackground } from "@/components/prism/RefractionBackground.jsx"
import { useSvgId } from "@/hooks/useSvgId.js"
import { cx } from "@/lib/cx.js"
import styles from "./StatusScreen.module.css"

export function BlockedPrism() {
  const uid = useSvgId("blocked")
  return (
    <svg className={styles.art} viewBox="0 0 320 120" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={uid} x1="0" x2="1">
          <stop offset="0" style={{ stopColor: "var(--text-primary)", stopOpacity: 0 }} />
          <stop offset="1" style={{ stopColor: "var(--text-primary)", stopOpacity: 0.85 }} />
        </linearGradient>
      </defs>
      <path d="M8 76 H150" stroke={`url(#${uid})`} strokeWidth="2" strokeLinecap="round" />
      <path
        d="M196 16 236 92 H156 Z"
        style={{ fill: "var(--glass-fill)", stroke: "var(--border-strong)" }}
        strokeWidth="1.5"
        strokeLinejoin="round"
        opacity="0.6"
      />
    </svg>
  )
}

export function StatusScreen({ code, title, text, art, actions, fullScreen = true }) {
  return (
    <section className={cx(styles.root, fullScreen && styles.full)}>
      <RefractionBackground variant="void" />
      <div className={styles.content}>
        {code ? (
          <p className={cx(styles.code, "aberration")} aria-hidden="true">
            {code}
          </p>
        ) : null}
        {art}
        <h1 className={styles.title}>{title}</h1>
        {text ? <p className={styles.text}>{text}</p> : null}
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </section>
  )
}

export default StatusScreen
