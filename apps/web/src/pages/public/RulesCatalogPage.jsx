import styles from "../PublicStub.module.css"
import { StubPage } from "../StubPage.jsx"

export default function RulesCatalogPage() {
  return (
    <div className={styles.wrap}>
      <StubPage title="Каталог правил" overline="Открытая методика" />
    </div>
  )
}
