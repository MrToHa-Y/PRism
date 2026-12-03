import { cx } from "@/lib/cx.js"
import styles from "./RefractionBackground.module.css"
import { ShaderCanvas } from "./ShaderCanvas.jsx"

function FlutedFallback() {
  return (
    <div className={cx("fluted", styles.fill)}>
      <div className={cx("fluted__source", styles.source)} />
      <div className="fluted__glass" />
    </div>
  )
}

function Glow({ color, className }) {
  return <div className={cx("glow", styles.glow, className)} style={{ "--glow-color": color }} />
}

function VoidRays() {
  return (
    <svg
      className={styles.rays}
      viewBox="0 0 1200 800"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="void-ray" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--text-primary)", stopOpacity: 0.16 }} />
          <stop offset="1" style={{ stopColor: "var(--text-primary)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d="M560 -20 L380 800 L470 800 Z" fill="url(#void-ray)" />
      <path d="M600 -20 L620 800 L700 800 Z" fill="url(#void-ray)" opacity="0.6" />
      <path d="M640 -20 L900 800 L960 800 Z" fill="url(#void-ray)" opacity="0.35" />
    </svg>
  )
}

export function RefractionBackground({ variant = "app", className, children }) {
  return (
    <div
      className={cx(styles.root, styles[variant], variant !== "auth" && "grain", className)}
      aria-hidden="true"
    >
      {variant === "landing" ? (
        <>
          <Glow color="var(--spectrum-author-glow)" className={styles.glowTopLeft} />
          <Glow color="var(--spectrum-commits-glow)" className={styles.glowCenter} />
          <Glow color="var(--spectrum-traces-glow)" className={styles.glowRight} />
        </>
      ) : null}
      {variant === "app" ? (
        <>
          <Glow color="var(--spectrum-author-glow)" className={styles.appGlowA} />
          <Glow color="var(--spectrum-description-glow)" className={styles.appGlowB} />
        </>
      ) : null}
      {variant === "auth" ? <ShaderCanvas preset="auth" fallback={<FlutedFallback />} /> : null}
      {variant === "void" ? <VoidRays /> : null}
      {children}
    </div>
  )
}

export default RefractionBackground
