import { Shield, ShieldOff } from "lucide-react"
import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { cx } from "@/lib/cx.js"
import { decisionMeta } from "@/lib/verdict.js"
import styles from "./Badge.module.css"

export function Badge({ variant = "outline", size = "md", icon, className, children, ...rest }) {
  return (
    <span className={cx(styles.badge, styles[variant], styles[size], className)} {...rest}>
      {icon ? <span className={styles.icon}>{icon}</span> : null}
      {children}
    </span>
  )
}

export function DecisionBadge({ decision, size = "md" }) {
  const meta = decisionMeta(decision)
  if (decision === "CONFIRMED_SLOP") {
    return (
      <Badge variant="filled" size={size}>
        {meta.label}
      </Badge>
    )
  }
  if (decision === "FALSE_POSITIVE" || decision === "ACCEPTED") {
    return <Badge size={size}>{meta.label}</Badge>
  }
  return (
    <Badge variant="plain" size={size} icon={<span className={styles.mutedDot} />}>
      {meta.label}
    </Badge>
  )
}

export function TrustBadge({ status, size = "md" }) {
  const vouched = status === "VOUCHED"
  return (
    <Badge
      size={size}
      className={vouched ? styles.vouched : styles.denounced}
      icon={
        vouched ? (
          <Shield size={12} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <ShieldOff size={12} strokeWidth={1.75} aria-hidden="true" />
        )
      }
    >
      {vouched ? "Доверенный" : "Под запретом"}
    </Badge>
  )
}

export function TraceBadge({ tool, size = "md" }) {
  return (
    <Badge
      size={size}
      className={styles.trace}
      icon={<CategoryGlyph category="traces" size={12} colored={false} />}
    >
      ИИ-след: {tool}
    </Badge>
  )
}

export function FlagBadge({ name, enabled }) {
  return (
    <Badge
      size="md"
      className={cx(styles.flag, enabled && styles.flagOn)}
      icon={<span className={styles.flagDot} />}
    >
      <span className={styles.flagName}>{name}</span>
      <span className="sr-only">{enabled ? "включён" : "выключен"}</span>
    </Badge>
  )
}

export default Badge
