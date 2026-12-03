import { SPECTRUM_ORDER } from "@prism/shared"
import { useSvgId } from "@/hooks/useSvgId.js"
import { cx } from "@/lib/cx.js"
import styles from "./PrismLogo.module.css"

const APEX = [12.2, 3]
const LEFT = [4.6, 16.4]
const FRONT = [10.4, 18.6]
const RIGHT = [18.4, 16]
const BEAM_Y = 12.2
const FAN_X = 23.6
const FAN_TOP = 5.6
const FAN_BOTTOM = 18.4
const BAND_GAP = 0.18

function onEdge(from, to, y) {
  const share = (y - from[1]) / (to[1] - from[1])
  return [from[0] + (to[0] - from[0]) * share, y]
}

const ENTRY = onEdge(APEX, LEFT, BEAM_Y)
const EXIT = onEdge(APEX, RIGHT, BEAM_Y - 0.6)

function point([x, y]) {
  return `${x.toFixed(2)},${y.toFixed(2)}`
}

export const LOGO_BANDS = SPECTRUM_ORDER.map((category, index) => {
  const step = (FAN_BOTTOM - FAN_TOP) / SPECTRUM_ORDER.length
  const top = FAN_TOP + step * index + BAND_GAP / 2
  const bottom = FAN_TOP + step * (index + 1) - BAND_GAP / 2
  return {
    category,
    points: [point(EXIT), point([FAN_X, top]), point([FAN_X, bottom])].join(" ")
  }
})

const LEFT_FACE = [APEX, LEFT, FRONT].map(point).join(" ")
const RIGHT_FACE = [APEX, FRONT, RIGHT].map(point).join(" ")
const OUTLINE = [APEX, LEFT, FRONT, RIGHT].map(point).join(" ")

export function PrismGlyph({ size = 24, mono = false, className }) {
  const uid = useSvgId("logo")
  const ids = {
    left: `${uid}-left`,
    right: `${uid}-right`,
    beam: `${uid}-beam`,
    fade: `${uid}-fade`
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={ids.left} x1="0.2" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--text-primary)" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={ids.right} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0.16" />
          <stop offset="1" stopColor="var(--text-primary)" stopOpacity="0.03" />
        </linearGradient>
        <linearGradient
          id={ids.beam}
          gradientUnits="userSpaceOnUse"
          x1="0.4"
          y1="0"
          x2={ENTRY[0]}
          y2="0"
        >
          <stop offset="0" stopColor="var(--text-primary)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--text-primary)" stopOpacity="1" />
        </linearGradient>
        <linearGradient
          id={ids.fade}
          gradientUnits="userSpaceOnUse"
          x1={EXIT[0]}
          y1="0"
          x2={FAN_X}
          y2="0"
        >
          <stop offset="0" stopColor="white" stopOpacity="1" />
          <stop offset="1" stopColor="white" stopOpacity="0.55" />
        </linearGradient>
        <mask id={`${ids.fade}-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect x="0" y="0" width="24" height="24" fill={`url(#${ids.fade})`} />
        </mask>
      </defs>
      <g mask={`url(#${ids.fade}-mask)`}>
        {LOGO_BANDS.map((band, index) => (
          <polygon
            key={band.category}
            points={band.points}
            fill={mono ? "var(--text-primary)" : `var(--spectrum-${band.category})`}
            fillOpacity={mono ? 0.9 - index * 0.1 : 1}
          />
        ))}
      </g>
      <polygon points={LEFT_FACE} fill={`url(#${ids.left})`} />
      <polygon points={RIGHT_FACE} fill={`url(#${ids.right})`} />
      <polygon
        points={OUTLINE}
        stroke="var(--text-primary)"
        strokeOpacity="0.9"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <line
        x1={APEX[0]}
        y1={APEX[1]}
        x2={FRONT[0]}
        y2={FRONT[1]}
        stroke="var(--text-primary)"
        strokeOpacity="0.7"
        strokeWidth="0.8"
        strokeLinecap="round"
      />
      <line
        x1="0.4"
        y1={BEAM_Y}
        x2={ENTRY[0]}
        y2={BEAM_Y}
        stroke={`url(#${ids.beam})`}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function PrismLogo({ size = "md", withWordmark = true, className }) {
  const glyphSize = size === "lg" ? 32 : size === "sm" ? 20 : 24
  return (
    <span className={cx(styles.logo, styles[size], className)}>
      <PrismGlyph size={glyphSize} />
      {withWordmark ? (
        <span className={styles.wordmark}>
          <span className={styles.pr}>PR</span>
          <span className={styles.ism}>ism</span>
        </span>
      ) : (
        <span className="sr-only">PRism</span>
      )}
    </span>
  )
}

export default PrismLogo
