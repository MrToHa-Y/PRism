import styles from "../PublicStub.module.css"
import { StubPage } from "../StubPage.jsx"

export default function LandingPage() {
  return (
    <div className={styles.wrap}>
      <StubPage title="PRism" overline="Главная" />
    </div>
  )
}
