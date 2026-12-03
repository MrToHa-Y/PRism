import { PrismGlyph } from "@/components/prism/PrismLogo.jsx"
import styles from "./FullScreenLoader.module.css"

export function FullScreenLoader({ label = "Загружаем PRism" }) {
  return (
    <div className={styles.root} role="status" aria-live="polite">
      <div className={styles.glyph}>
        <PrismGlyph size={40} />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  )
}

export default FullScreenLoader
