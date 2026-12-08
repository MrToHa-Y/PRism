import { useContext } from "react"
import { AuthContext } from "@/auth/AuthProvider.jsx"
import { PrismGlyph } from "@/components/prism/PrismLogo.jsx"
import { ConfigContext } from "@/config/ConfigProvider.jsx"
import styles from "./FullScreenLoader.module.css"

export function FullScreenLoader({ label = "Загружаем PRism" }) {
  const auth = useContext(AuthContext)
  const config = useContext(ConfigContext)
  const unreachable = Boolean(auth?.serverDown || config?.retrying)
  return (
    <div className={styles.root} role="status" aria-live="polite">
      <div className={styles.content}>
        <div className={styles.glyph}>
          <PrismGlyph size={40} />
        </div>
        {unreachable ? (
          <div className={styles.message}>
            <p className={styles.title}>Сервер PRism не отвечает</p>
            <p className={styles.hint}>
              Интерфейс ждёт API и повторяет попытку сам. Если ожидание затянулось, посмотрите
              строки <code>[api]</code> в терминале <code>npm run dev</code>: там будет причина,
              например ошибка в <code>apps/api/.env</code>.
            </p>
          </div>
        ) : (
          <span className="sr-only">{label}</span>
        )}
      </div>
    </div>
  )
}

export default FullScreenLoader
