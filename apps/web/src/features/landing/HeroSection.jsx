import { ArrowRight } from "lucide-react"
import { PrismBeam } from "@/components/prism/PrismBeam.jsx"
import { Button } from "@/components/ui/Button.jsx"
import { cx } from "@/lib/cx.js"
import { HERO_PR } from "./demoData.js"
import styles from "./Landing.module.css"

export function HeroSection({ demoLink }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.heroInner}>
        <div className={styles.heroBeam}>
          <PrismBeam
            size="hero"
            score={HERO_PR.score}
            verdict={HERO_PR.verdict}
            categoryPoints={HERO_PR.categoryPoints}
            signalCounts={HERO_PR.signalCounts}
            playIntro
          />
        </div>
        <div className={styles.heroText}>
          <p className={styles.overline}>Open-source · триаж пул-реквестов</p>
          <h1 id="hero-title" className={styles.heroTitle}>
            <span className={styles.heroLine}>Разложи пул-реквест</span>
            <span className={cx(styles.heroLine, styles.heroTitleDim)}>на спектр</span>
          </h1>
          <p className={styles.heroLead}>
            PRism пропускает каждый PR через 20 правил и показывает, на что он распадается: автор,
            описание, коммиты, дифф. Каждый балл объяснён. Решение всегда за человеком.
          </p>
          <div className={styles.heroActions}>
            <Button
              variant="primary"
              size="lg"
              to={demoLink}
              iconRight={<ArrowRight size={18} strokeWidth={1.75} />}
            >
              Открыть демо-отчёт
            </Button>
            <Button size="lg" to="/app/repositories">
              Подключить GitHub App
            </Button>
          </div>
          <p className={styles.heroNote}>
            Работает без LLM · не закрывает PR автоматически · open source, MIT
          </p>
        </div>
      </div>
    </section>
  )
}

export default HeroSection
