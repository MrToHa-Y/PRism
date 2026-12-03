import { ExternalLink } from "lucide-react"
import { categoryMeta } from "@/lib/categories.js"
import { formatScorePoints, formatStrength } from "@/lib/format.js"
import styles from "./SignalList.module.css"

const QUOTE = /(“[^”]+”|"[^"]+")/g
const QUOTED = /^(“[^”]+”|"[^"]+")$/

export function highlightEvidence(text = "", color) {
  return String(text)
    .split(QUOTE)
    .filter((part) => part !== "")
    .map((part, index) =>
      QUOTED.test(part) ? (
        <mark key={index} className={styles.mark} style={{ "--mark-color": color }}>
          {part}
        </mark>
      ) : (
        <span key={index}>{part}</span>
      )
    )
}

export function EvidenceBlock({ signal, prUrl }) {
  const rule = signal.rule ?? {}
  const meta = categoryMeta(rule.category)
  const strength = Number(signal.strength ?? 0)
  return (
    <div className={styles.evidence}>
      <p className={styles.evidenceQuote}>{highlightEvidence(signal.evidence, meta.cssVar)}</p>
      <dl className={styles.evidenceFacts}>
        <div>
          <dt>Расчёт</dt>
          <dd className={styles.mono}>
            {formatScorePoints(rule.weight)} × {formatStrength(strength)} ={" "}
            {formatScorePoints(signal.points)}
          </dd>
        </div>
        {rule.description ? (
          <div>
            <dt>Что проверяет</dt>
            <dd>{rule.description}</dd>
          </div>
        ) : null}
        {rule.howToAvoid ? (
          <div>
            <dt>Как не попасть под правило</dt>
            <dd>{rule.howToAvoid}</dd>
          </div>
        ) : null}
      </dl>
      {prUrl ? (
        <a className={styles.evidenceLink} href={prUrl} target="_blank" rel="noreferrer">
          Открыть на GitHub
          <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
        </a>
      ) : null}
    </div>
  )
}

export default EvidenceBlock
