import { SPECTRUM_ORDER } from "@prism/shared"
import { Check } from "lucide-react"
import { useSvgId } from "@/hooks/useSvgId.js"
import { cx } from "@/lib/cx.js"
import styles from "./LightPassProgress.module.css"

const W = 800
const H = 160
const CX = 400
const CY = 84
const SIDE = 96
const START_X = 24
const FAN_END = 776
const FAN_SPREAD = 16

const STAGES = [
  { key: "QUEUED", label: "В очереди" },
  { key: "FETCHING", label: "Загрузка PR" },
  { key: "ANALYZING", label: "Правила" },
  { key: "LLM", label: "Мнение LLM" },
  { key: "DONE", label: "Готово" }
]

const STAGE_ALIASES = { SAVING: "ANALYZING", RUNNING: "FETCHING" }

export function progressStages(llmEnabled) {
  return llmEnabled ? STAGES : STAGES.filter((stage) => stage.key !== "LLM")
}

export function stageIndex(stage, llmEnabled) {
  const list = progressStages(llmEnabled)
  const key = STAGE_ALIASES[stage] ?? stage
  const index = list.findIndex((item) => item.key === key)
  return index === -1 ? 0 : index
}

export function stageLabel(stage, llmEnabled = true) {
  return progressStages(llmEnabled)[stageIndex(stage, llmEnabled)]?.label ?? ""
}

export function LightPassProgress({
  stage = "QUEUED",
  llmEnabled = false,
  failed = false,
  errorMessage,
  queuedNote,
  className
}) {
  const uid = useSvgId("pass")
  const stages = progressStages(llmEnabled)
  const current = stageIndex(stage, llmEnabled)
  const done = !failed && stages[current]?.key === "DONE"
  const height = (Math.sqrt(3) / 2) * SIDE
  const apexY = CY - (2 / 3) * height
  const baseY = CY + height / 3
  const entryX = CX - SIDE / 3
  const exitX = CX + SIDE / 3
  const progress = stages.length > 1 ? current / (stages.length - 1) : 1
  const beamEnd = failed
    ? START_X + (entryX - 40 - START_X) * Math.max(progress, 0.35)
    : START_X + (entryX - START_X) * progress
  const beamStyle = {
    transform: `scaleX(${Math.max((beamEnd - START_X) / (entryX - START_X), 0.001)})`,
    transformOrigin: `${START_X}px ${CY}px`
  }
  const triangle = `${CX},${apexY} ${CX + SIDE / 2},${baseY} ${CX - SIDE / 2},${baseY}`

  return (
    <div
      className={cx(styles.root, className)}
      data-stage={stages[current]?.key}
      data-failed={failed || undefined}
    >
      <svg
        className={styles.scene}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id={`${uid}-beam`}
            gradientUnits="userSpaceOnUse"
            x1={START_X}
            y1="0"
            x2={entryX}
            y2="0"
          >
            <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0.1" />
            <stop offset="1" stopColor="var(--text-primary)" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0.1" />
            <stop offset="1" stopColor="var(--text-primary)" stopOpacity="0.02" />
          </linearGradient>
          <filter id={`${uid}-glow`} x="-20%" y="-200%" width="140%" height="500%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <line
          x1={START_X}
          y1={CY}
          x2={entryX}
          y2={CY}
          className={styles.track}
          strokeDasharray="2 6"
        />
        <line
          x1={START_X}
          y1={CY}
          x2={entryX}
          y2={CY}
          style={beamStyle}
          stroke={`url(#${uid}-beam)`}
          strokeWidth="9"
          strokeOpacity="0.35"
          strokeLinecap="round"
          filter={`url(#${uid}-glow)`}
          className={styles.beam}
        />
        <line
          x1={START_X}
          y1={CY}
          x2={entryX}
          y2={CY}
          style={beamStyle}
          stroke={`url(#${uid}-beam)`}
          strokeWidth="3"
          strokeLinecap="round"
          className={styles.beam}
        />
        {!done && !failed ? (
          <circle
            cx={START_X}
            cy={CY}
            r="4"
            className={styles.head}
            style={{ transform: `translateX(${beamEnd - START_X}px)` }}
          />
        ) : null}
        <polygon points={triangle} fill={`url(#${uid}-glass)`} className={styles.prism} />
        <polygon points={triangle} className={styles.prismEdge} />
        {done ? (
          <g className={styles.fan}>
            {SPECTRUM_ORDER.map((category, index) => {
              const angle = (-FAN_SPREAD + (2 * FAN_SPREAD * index) / 6) * (Math.PI / 180)
              const y = CY + Math.tan(angle) * (FAN_END - exitX)
              return (
                <line
                  key={category}
                  x1={exitX}
                  y1={CY}
                  x2={FAN_END}
                  y2={y}
                  style={{ stroke: `var(--spectrum-${category})`, "--ray-index": index }}
                  strokeWidth="2"
                  strokeLinecap="round"
                  className={styles.ray}
                />
              )
            })}
          </g>
        ) : null}
      </svg>
      <ol className={styles.stages} aria-label="Стадии анализа">
        {stages.map((item, index) => {
          const state = failed
            ? index < current
              ? "passed"
              : index === current
                ? "failed"
                : "future"
            : index < current || done
              ? "passed"
              : index === current
                ? "active"
                : "future"
          return (
            <li
              key={item.key}
              className={cx(styles.stage, styles[state])}
              aria-current={state === "active" ? "step" : undefined}
            >
              <span className={styles.marker} aria-hidden="true">
                {state === "passed" ? <Check size={12} strokeWidth={2} /> : null}
                {state === "active" ? <span className="live-dot" /> : null}
              </span>
              <span className={styles.stageText}>
                <span className={styles.stageLabel}>{item.label}</span>
                {item.key === "QUEUED" && queuedNote ? (
                  <span className={styles.note}>{queuedNote}</span>
                ) : null}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="sr-only" role="status">
        {failed
          ? `Анализ не удался${errorMessage ? `: ${errorMessage}` : ""}`
          : `Стадия: ${stages[current]?.label ?? ""}`}
      </p>
      {failed && errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
    </div>
  )
}

export default LightPassProgress
