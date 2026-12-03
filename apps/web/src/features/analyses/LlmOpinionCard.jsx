import { Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/Badge.jsx"
import { GlassCard } from "@/components/ui/GlassCard.jsx"
import { formatPoints, formatScorePoints, formatStrength } from "@/lib/format.js"
import styles from "./Report.module.css"

const STATES = {
  PENDING: {
    title: "Мнение готовится",
    text: "Правила уже посчитаны. LLM смотрит, совпадает ли описание с диффом — скор может вырасти."
  },
  DISABLED: {
    title: "Выключено администратором",
    text: "Второе мнение LLM отключено флагом. Скор посчитан только детерминированными правилами."
  },
  LIMITED: {
    title: "Дневной лимит исчерпан",
    text: "Бесплатная квота LLM на сегодня закончилась. Скор посчитан только правилами, повторных запросов не будет."
  },
  FAILED: {
    title: "Мнение не получено",
    text: "LLM не ответила вовремя или ответила не по схеме. Скор остаётся скором правил."
  }
}

export function llmSignal(signals = []) {
  return signals.find((signal) => signal.rule?.category === "llm" && signal.status === "TRIGGERED")
}

export function LlmOpinionCard({ llmStatus, llmOpinion, signals }) {
  const signal = llmSignal(signals)
  const state = llmStatus === "DONE" && llmOpinion ? null : (STATES[llmStatus] ?? STATES.FAILED)
  const confidence = Math.round(Number(llmOpinion?.confidence ?? 0) * 100)
  return (
    <GlassCard
      title="Второе мнение LLM"
      actions={
        llmOpinion?.model ? (
          <span className={styles.model}>
            {llmOpinion.model}
            {llmOpinion.cached ? <Badge size="sm">из кэша</Badge> : null}
          </span>
        ) : null
      }
    >
      {state ? (
        <div className={styles.llmState}>
          <span className={styles.llmIcon} aria-hidden="true">
            {llmStatus === "PENDING" ? <span className="live-dot" /> : <Sparkles size={16} />}
          </span>
          <div>
            <p className={styles.llmStateTitle}>{state.title}</p>
            <p className={styles.muted}>{state.text}</p>
          </div>
        </div>
      ) : (
        <div className={styles.llmBody}>
          <div className={styles.llmVerdict}>
            <p className={styles.llmClaim}>
              {llmOpinion.claimsMatchDiff
                ? "Описание совпадает с изменениями"
                : "Описание не совпадает с изменениями"}
            </p>
            <div
              className={styles.confidence}
              role="meter"
              aria-label="Уверенность модели"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={confidence}
            >
              <span className={styles.confidenceTrack}>
                <span className={styles.confidenceFill} style={{ width: `${confidence}%` }} />
              </span>
              <span className={styles.mono}>{confidence}%</span>
            </div>
          </div>
          {llmOpinion.reasons?.length ? (
            <ul className={styles.reasons}>
              {llmOpinion.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
          <p className={styles.llmPoints}>
            <span className={styles.mono}>{formatPoints(signal?.points ?? 0)}</span>
            {signal ? (
              <span className={styles.muted}>
                ({formatScorePoints(signal.rule?.weight)} × {formatStrength(signal.strength)})
              </span>
            ) : null}
          </p>
        </div>
      )}
      <p className={styles.footnote}>LLM только добавляет баллы и никогда не снижает скор.</p>
    </GlassCard>
  )
}

export default LlmOpinionCard
