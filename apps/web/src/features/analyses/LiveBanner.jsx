import { ArrowUp } from "lucide-react"
import { plural } from "@/lib/format.js"
import styles from "./Inbox.module.css"

export function LiveBanner({ count, onShow }) {
  if (!count) {
    return null
  }
  return (
    <div className={styles.liveBanner} role="status">
      <span className="live-dot" aria-hidden="true" />
      <span>
        {count} {plural(count, "новый анализ", "новых анализа", "новых анализов")}
      </span>
      <button type="button" className={styles.liveButton} onClick={onShow}>
        Показать
        <ArrowUp size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  )
}

export default LiveBanner
