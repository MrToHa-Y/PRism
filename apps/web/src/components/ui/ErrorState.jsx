import { RotateCw } from "lucide-react"
import { cx } from "@/lib/cx.js"
import { messageFor } from "@/lib/errors.js"
import { Button } from "./Button.jsx"
import { EmptyIllustration } from "./EmptyState.jsx"
import styles from "./EmptyState.module.css"

export function ErrorState({
  title = "Не удалось загрузить данные",
  error,
  onRetry,
  compact = false,
  className
}) {
  const requestId = error?.requestId
  return (
    <div className={cx(styles.root, compact && styles.compact, className)} role="alert">
      <EmptyIllustration broken />
      <div className={styles.text}>
        <h3 className={styles.title}>{title}</h3>
        {error ? <p className={styles.description}>{messageFor(error)}</p> : null}
        {requestId ? (
          <p className={styles.requestId}>
            requestId <span>{requestId}</span>
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <div className={styles.action}>
          <Button iconLeft={<RotateCw strokeWidth={1.5} />} onClick={onRetry}>
            Повторить
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export default ErrorState
