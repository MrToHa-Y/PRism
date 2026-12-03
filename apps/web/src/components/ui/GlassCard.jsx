import { cx } from "@/lib/cx.js"
import styles from "./GlassCard.module.css"

export function GlassCard({
  as: Tag = "section",
  title,
  description,
  actions,
  padding = "md",
  interactive = false,
  className,
  children,
  ...rest
}) {
  return (
    <Tag
      className={cx(
        "glass",
        styles.card,
        styles[padding],
        interactive && styles.interactive,
        className
      )}
      {...rest}
    >
      {title || actions ? (
        <header className={styles.header}>
          <div className={styles.heading}>
            {title ? <h2 className={styles.title}>{title}</h2> : null}
            {description ? <p className={styles.description}>{description}</p> : null}
          </div>
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </Tag>
  )
}

export default GlassCard
