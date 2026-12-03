import styles from "./PrismLogo.module.css"

export function PrismGlyph({ size = 24, mono = false, className }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1 15.5l7.2-1.4" stroke="var(--text-primary)" />
      <path d="M12 4.5l5.6 10.5H6.4z" stroke="var(--text-primary)" />
      <path d="M15.4 11.6L23 8" stroke={mono ? "var(--text-primary)" : "var(--spectrum-llm)"} />
      <path d="M15.6 12.4L23 12.6" stroke={mono ? "var(--text-primary)" : "var(--spectrum-diff)"} />
      <path d="M15.8 13.2L23 17" stroke={mono ? "var(--text-primary)" : "var(--spectrum-author)"} />
    </svg>
  )
}

export function PrismLogo({ size = "md", withWordmark = true, className }) {
  const glyphSize = size === "lg" ? 32 : size === "sm" ? 20 : 24
  return (
    <span className={[styles.logo, styles[size], className].filter(Boolean).join(" ")}>
      <PrismGlyph size={glyphSize} />
      {withWordmark ? (
        <span className={styles.wordmark}>PRism</span>
      ) : (
        <span className="sr-only">PRism</span>
      )}
    </span>
  )
}

export default PrismLogo
