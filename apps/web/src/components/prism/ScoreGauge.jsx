import { DEFAULT_THRESHOLDS, verdictFor } from "@prism/shared"
import { useRef } from "react"
import { useSvgId } from "@/hooks/useSvgId.js"
import { cx } from "@/lib/cx.js"
import { formatScorePoints } from "@/lib/format.js"
import styles from "./ScoreGauge.module.css"

const START = 150
const SWEEP = 240
const RADIUS = 88
const STROKE = 10
const CENTER = 100

function polar(angle, radius = RADIUS) {
  const radians = (angle * Math.PI) / 180
  return { x: CENTER + radius * Math.cos(radians), y: CENTER + radius * Math.sin(radians) }
}

function arcPath(fromValue, toValue) {
  const from = polar(START + (SWEEP * fromValue) / 100)
  const to = polar(START + (SWEEP * toValue) / 100)
  const large = (SWEEP * (toValue - fromValue)) / 100 > 180 ? 1 : 0
  return `M ${from.x} ${from.y} A ${RADIUS} ${RADIUS} 0 ${large} 1 ${to.x} ${to.y}`
}

function valueFromPoint(svg, clientX, clientY) {
  const rect = svg.getBoundingClientRect()
  const x = ((clientX - rect.left) / rect.width) * 200 - CENTER
  const y = ((clientY - rect.top) / rect.height) * 200 - CENTER
  let angle = (Math.atan2(y, x) * 180) / Math.PI
  if (angle < START - 360 + SWEEP + 60) {
    angle += 360
  }
  const value = ((angle - START) / SWEEP) * 100
  return Math.round(Math.max(0, Math.min(100, value)))
}

function Tick({ value, label, draggable, onPointerDown, onKeyDown, name }) {
  const angle = START + (SWEEP * value) / 100
  const inner = polar(angle, RADIUS - 7)
  const outer = polar(angle, RADIUS + 7)
  const text = polar(angle, RADIUS - 24)
  return (
    <g
      className={cx(styles.tick, draggable && styles.draggable)}
      tabIndex={draggable ? 0 : undefined}
      role={draggable ? "slider" : undefined}
      aria-label={draggable ? name : undefined}
      aria-valuemin={draggable ? 0 : undefined}
      aria-valuemax={draggable ? 100 : undefined}
      aria-valuenow={draggable ? value : undefined}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    >
      {draggable ? <circle cx={outer.x} cy={outer.y} r="10" className={styles.tickHit} /> : null}
      <line x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} className={styles.tickLine} />
      <text
        x={text.x}
        y={text.y}
        className={styles.tickLabel}
        textAnchor="middle"
        dominantBaseline="central"
      >
        {label ?? value}
      </text>
    </g>
  )
}

export function ScoreGauge({
  score = 0,
  thresholds = DEFAULT_THRESHOLDS,
  size = 200,
  interactive = false,
  onThresholdsChange,
  className
}) {
  const uid = useSvgId("gauge")
  const svgRef = useRef(null)
  const value = Math.max(0, Math.min(100, Number(score) || 0))
  const verdict = verdictFor(value, thresholds)
  const review = thresholds.reviewThreshold ?? DEFAULT_THRESHOLDS.reviewThreshold
  const slop = thresholds.slopThreshold ?? DEFAULT_THRESHOLDS.slopThreshold

  const update = (key, next) => {
    if (key === "review") {
      onThresholdsChange?.({
        reviewThreshold: Math.max(1, Math.min(next, slop - 1)),
        slopThreshold: slop
      })
    } else {
      onThresholdsChange?.({
        reviewThreshold: review,
        slopThreshold: Math.min(99, Math.max(next, review + 1))
      })
    }
  }

  const drag = (key) => (event) => {
    if (!interactive || !svgRef.current) {
      return
    }
    event.preventDefault()
    const target = event.currentTarget
    target.setPointerCapture?.(event.pointerId)
    const move = (moveEvent) =>
      update(key, valueFromPoint(svgRef.current, moveEvent.clientX, moveEvent.clientY))
    const end = () => {
      target.removeEventListener("pointermove", move)
      target.removeEventListener("pointerup", end)
      target.removeEventListener("pointercancel", end)
    }
    target.addEventListener("pointermove", move)
    target.addEventListener("pointerup", end)
    target.addEventListener("pointercancel", end)
  }

  const keys = (key) => (event) => {
    const current = key === "review" ? review : slop
    const step = event.shiftKey ? 5 : 1
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault()
      update(key, current + step)
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault()
      update(key, current - step)
    }
  }

  const valueTo = Math.max(value, 0.5)
  const slopColors = ["author", "description", "commits", "diff", "branch", "traces", "llm"]

  return (
    <div className={cx(styles.root, className)} style={{ width: size, height: size }}>
      <svg
        ref={svgRef}
        viewBox="0 0 200 200"
        width={size}
        height={size}
        role={interactive ? "group" : "img"}
        aria-label={`Скор ${formatScorePoints(value)} из 100, вердикт ${verdict}. Пороги ${review} и ${slop}`}
      >
        <defs>
          <linearGradient id={`${uid}-slop`} x1="0" y1="1" x2="1" y2="1">
            {slopColors.map((category, index) => (
              <stop
                key={category}
                offset={index / 6}
                style={{ stopColor: `var(--spectrum-${category})` }}
              />
            ))}
          </linearGradient>
          <filter id={`${uid}-glow`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <path d={arcPath(0, 100)} className={styles.track} strokeWidth={STROKE} />
        {value > 0 && verdict === "CLEAN" ? (
          <path
            d={arcPath(0, valueTo)}
            className={styles.cleanGlow}
            strokeWidth={STROKE + 4}
            filter={`url(#${uid}-glow)`}
          />
        ) : null}
        {value > 0 ? (
          <path
            d={arcPath(0, valueTo)}
            className={cx(styles.value, styles[verdict.toLowerCase()])}
            stroke={verdict === "SLOP" ? `url(#${uid}-slop)` : undefined}
            strokeWidth={STROKE}
          />
        ) : null}
        <Tick
          value={review}
          name="Порог REVIEW"
          draggable={interactive}
          onPointerDown={drag("review")}
          onKeyDown={interactive ? keys("review") : undefined}
        />
        <Tick
          value={slop}
          name="Порог SLOP"
          draggable={interactive}
          onPointerDown={drag("slop")}
          onKeyDown={interactive ? keys("slop") : undefined}
        />
      </svg>
      <div className={styles.center} aria-hidden="true">
        <span className={styles.number} style={{ fontSize: size >= 200 ? 56 : 44 }}>
          {formatScorePoints(value)}
        </span>
        <span className={styles.caption}>из 100</span>
      </div>
    </div>
  )
}

export default ScoreGauge
