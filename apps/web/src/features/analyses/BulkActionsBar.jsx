import { CircleSlash, RotateCw, ShieldAlert, X } from "lucide-react"
import { Button } from "@/components/ui/Button.jsx"
import styles from "./Inbox.module.css"

export function BulkActionsBar({ count, busy, onConfirm, onFalsePositive, onRerun, onClear }) {
  if (!count) {
    return null
  }
  return (
    <div
      className={`glass glass--modal ${styles.bulk}`}
      role="region"
      aria-label="Массовые действия"
    >
      <span className={styles.bulkCount}>
        Выбрано <span className={styles.mono}>{count}</span>
      </span>
      <div className={styles.bulkActions}>
        <Button
          size="sm"
          iconLeft={<ShieldAlert size={14} strokeWidth={1.75} />}
          onClick={onConfirm}
          disabled={busy}
        >
          Подтвердить слоп
        </Button>
        <Button
          size="sm"
          iconLeft={<CircleSlash size={14} strokeWidth={1.75} />}
          onClick={onFalsePositive}
          disabled={busy}
        >
          Ложное срабатывание
        </Button>
        <Button
          size="sm"
          variant="ghost"
          iconLeft={<RotateCw size={14} strokeWidth={1.75} />}
          onClick={onRerun}
          disabled={busy}
        >
          Перезапустить
        </Button>
        <Button
          size="sm"
          variant="ghost"
          iconLeft={<X size={14} strokeWidth={1.75} />}
          onClick={onClear}
        >
          Снять выбор
        </Button>
      </div>
    </div>
  )
}

export default BulkActionsBar
