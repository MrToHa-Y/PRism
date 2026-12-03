import { CircleSlash, ShieldAlert } from "lucide-react"
import { useEffect, useState } from "react"
import { CategoryGlyph } from "@/components/prism/CategoryGlyph.jsx"
import { PrismBeam } from "@/components/prism/PrismBeam.jsx"
import { Reveal } from "@/components/ui/Reveal.jsx"
import { SegmentedControl } from "@/components/ui/SegmentedControl.jsx"
import { useReducedMotion } from "@/hooks/useReducedMotion.js"
import { cx } from "@/lib/cx.js"
import { SAMPLE_PRS } from "./demoData.js"
import styles from "./Landing.module.css"

const SWITCH_MS = 4000

function BeamCycler() {
  const reducedMotion = useReducedMotion()
  const [index, setIndex] = useState(SAMPLE_PRS.length - 1)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (reducedMotion || paused) {
      return undefined
    }
    const timer = setInterval(
      () => setIndex((current) => (current + 1) % SAMPLE_PRS.length),
      SWITCH_MS
    )
    return () => clearInterval(timer)
  }, [reducedMotion, paused])

  const active = SAMPLE_PRS[index]
  return (
    <div
      className={styles.cycler}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className={styles.cyclerStage}>
        {SAMPLE_PRS.map((sample, sampleIndex) => (
          <div
            key={sample.key}
            className={cx(styles.cyclerLayer, sampleIndex === index && styles.cyclerActive)}
            aria-hidden={sampleIndex !== index}
          >
            <PrismBeam
              size="compact"
              score={sample.score}
              verdict={sample.verdict}
              categoryPoints={sample.categoryPoints}
              prKey={sample.prKey}
              webgl={false}
            />
          </div>
        ))}
      </div>
      <div className={styles.cyclerFoot}>
        <span className={styles.cyclerNote}>Автопереключение каждые 4 с</span>
        <SegmentedControl
          size="sm"
          label="Пример вердикта"
          items={SAMPLE_PRS.map((sample) => ({ value: sample.key, label: sample.label }))}
          value={active.key}
          onChange={(value) => {
            setPaused(true)
            setIndex(SAMPLE_PRS.findIndex((sample) => sample.key === value))
          }}
        />
      </div>
    </div>
  )
}

function MiniSignal() {
  return (
    <div className={styles.miniSignal} style={{ "--cat": "var(--spectrum-description)" }}>
      <div className={styles.miniSignalHead}>
        <CategoryGlyph category="description" size={14} />
        <span className={styles.mono}>DESC_LLM_PHRASES</span>
        <span className={styles.miniPoints}>+10</span>
      </div>
      <p className={styles.miniEvidence}>
        Найдено 4 характерные фразы: <mark>“This PR addresses”</mark>,{" "}
        <mark>“comprehensive solution”</mark>, <mark>“ensures robust”</mark>,{" "}
        <mark>“seamlessly integrates”</mark>
      </p>
      <p className={cx(styles.mono, styles.miniCalc)}>10 × 1,00 = 10 баллов</p>
    </div>
  )
}

function MiniDecision() {
  return (
    <div className={styles.miniDecision}>
      <span className={cx(styles.miniOption, "spectral-border")}>
        <ShieldAlert size={16} strokeWidth={1.5} aria-hidden="true" />
        Подтвердить слоп
      </span>
      <span className={styles.miniOption}>
        <CircleSlash size={16} strokeWidth={1.5} aria-hidden="true" />
        Ложное срабатывание
      </span>
      <p className={styles.miniPrecision}>
        Точность DESC_LLM_PHRASES <span className={styles.mono}>91%</span> по 34 решениям
      </p>
    </div>
  )
}

export function HowItWorks() {
  return (
    <section id="how" className={styles.section} aria-labelledby="how-title">
      <Reveal className={styles.sectionHead}>
        <p className={styles.overline}>Как это работает</p>
        <h2 id="how-title" className={styles.sectionTitle}>
          Свет, правила и человек
        </h2>
      </Reveal>
      <div className={styles.howGrid}>
        <Reveal className={cx("glass", styles.howBig)}>
          <BeamCycler />
          <div className={styles.howCaption}>
            <span className={styles.step}>1</span>
            <div>
              <h3 className={styles.cardTitle}>Анализ</h3>
              <p className={styles.cardText}>
                20 детерминированных правил: один и тот же PR всегда даёт один и тот же скор
              </p>
            </div>
          </div>
        </Reveal>
        <div className={styles.howSide}>
          <Reveal className={cx("glass", styles.howCard)} delay={80}>
            <div className={styles.howCaption}>
              <span className={styles.step}>2</span>
              <div>
                <h3 className={styles.cardTitle}>Объяснение</h3>
                <p className={styles.cardText}>У каждого балла есть доказательство</p>
              </div>
            </div>
            <MiniSignal />
          </Reveal>
          <Reveal className={cx("glass", styles.howCard)} delay={160}>
            <div className={styles.howCaption}>
              <span className={styles.step}>3</span>
              <div>
                <h3 className={styles.cardTitle}>Решение</h3>
                <p className={styles.cardText}>
                  Вы подтверждаете или отклоняете, точность правил считается сама
                </p>
              </div>
            </div>
            <MiniDecision />
          </Reveal>
        </div>
      </div>
    </section>
  )
}

export default HowItWorks
