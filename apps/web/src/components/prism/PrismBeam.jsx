import {
  CATEGORY_KEYS,
  layoutLabels,
  rayAngles,
  rayThickness,
  SPECTRUM_ORDER,
  whiteness
} from "@prism/shared"
import { useState } from "react"
import { Button } from "@/components/ui/Button.jsx"
import { VerdictBadge } from "@/components/ui/VerdictBadge.jsx"
import { useCanRenderWebgl } from "@/hooks/useCanRenderWebgl.js"
import { useCountUp } from "@/hooks/useCountUp.js"
import { useReducedMotion } from "@/hooks/useReducedMotion.js"
import { useSvgId } from "@/hooks/useSvgId.js"
import { categoryMeta } from "@/lib/categories.js"
import { cx } from "@/lib/cx.js"
import { formatScorePoints, plural, pointsLabel, shortSha } from "@/lib/format.js"
import { verdictMeta } from "@/lib/verdict.js"
import { CategoryGlyphPaths } from "./CategoryGlyph.jsx"
import styles from "./PrismBeam.module.css"
import { PrismSceneLayer } from "./PrismSceneLayer.jsx"

export const BEAM_SIZES = {
  report: {
    w: 880,
    h: 320,
    cx: 420,
    cy: 176,
    side: 200,
    rayEnd: 700,
    labelX: 716,
    gap: 20,
    font: 12,
    score: 40,
    inX: 24
  },
  landing: {
    w: 1200,
    h: 520,
    cx: 560,
    cy: 270,
    side: 300,
    rayEnd: 960,
    labelX: 984,
    gap: 28,
    font: 15,
    score: 56,
    inX: 32
  },
  hero: {
    w: 1200,
    h: 760,
    cx: 880,
    cy: 560,
    side: 280,
    rayEnd: 1080,
    labelX: 1096,
    gap: 24,
    font: 13,
    score: 52,
    inX: 0
  },
  compact: {
    w: 560,
    h: 200,
    cx: 250,
    cy: 104,
    side: 120,
    rayEnd: 420,
    labelX: 432,
    gap: 16,
    font: 10,
    score: 28,
    inX: 16
  }
}

const WHITE = "var(--text-primary)"

export function rayColor(category, score) {
  const share = Math.round((1 - whiteness(score)) * 100)
  if (share >= 100) {
    return `var(--spectrum-${category})`
  }
  return `color-mix(in oklch, var(--spectrum-${category}) ${share}%, white)`
}

export function prismGeometry(layout) {
  const height = (Math.sqrt(3) / 2) * layout.side
  const apexY = layout.cy - (2 / 3) * height
  const baseY = layout.cy + height / 3
  const left = layout.cx - layout.side / 2
  const right = layout.cx + layout.side / 2
  return {
    height,
    apex: { x: layout.cx, y: apexY },
    baseLeft: { x: left, y: baseY },
    baseRight: { x: right, y: baseY },
    baseY,
    entry: { x: layout.cx - layout.side / 3, y: layout.cy },
    exit: { x: layout.cx + layout.side / 3, y: layout.cy }
  }
}

export function computeRays(score, categoryPoints, layout) {
  const prism = prismGeometry(layout)
  const angles = rayAngles(score)
  const dx = layout.rayEnd - prism.exit.x
  const rays = SPECTRUM_ORDER.map((category, index) => {
    const points = Number(categoryPoints?.[category] ?? 0)
    const radians = (angles[index] * Math.PI) / 180
    return {
      category,
      points,
      angle: angles[index],
      thickness: rayThickness(points),
      dashed: points <= 0,
      start: prism.exit,
      end: { x: layout.rayEnd, y: prism.exit.y + Math.tan(radians) * dx },
      color: points > 0 ? rayColor(category, score) : WHITE
    }
  })
  const labelYs = layoutLabels(
    rays.map((ray) => ({ y: ray.end.y })),
    layout.gap
  )
  return rays.map((ray, index) => ({ ...ray, labelY: labelYs[index] }))
}

export function beamDescription({ score, verdict, categoryPoints }) {
  const verdictText = verdict ? `, вердикт ${verdict}` : ""
  const parts = CATEGORY_KEYS.map((key) => {
    const points = Number(categoryPoints?.[key] ?? 0)
    return `${categoryMeta(key).label} — ${pointsLabel(points, " ")}`
  })
  return `Скор ${formatScorePoints(score)} из 100${verdictText}. ${parts.join(", ")}.`
}

function signalsLabel(count) {
  return `${count} ${plural(count, "сигнал", "сигнала", "сигналов")}`
}

function rayLabel(ray, signalCounts) {
  const meta = categoryMeta(ray.category)
  const base = `${meta.label}: ${pointsLabel(ray.points, " ")}`
  const count = signalCounts?.[ray.category]
  return Number.isFinite(count) ? `${base}, ${signalsLabel(count)}` : base
}

function Prism({ geometry, ids, dim, outline }) {
  const points = `${geometry.apex.x},${geometry.apex.y} ${geometry.baseRight.x},${geometry.baseRight.y} ${geometry.baseLeft.x},${geometry.baseLeft.y}`
  return (
    <g className={cx(styles.prism, styles.visual, dim && styles.dim)}>
      <polygon points={points} fill={outline ? "var(--bg-void)" : `url(#${ids.glass})`} />
      <polygon
        points={points}
        fill="none"
        style={{ stroke: "var(--border-strong)" }}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {outline ? null : (
        <line
          x1={geometry.baseLeft.x}
          y1={geometry.baseLeft.y}
          x2={geometry.apex.x}
          y2={geometry.apex.y}
          stroke={`url(#${ids.edge})`}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </g>
  )
}

function IncomingRay({ layout, geometry, ids, broken }) {
  const x2 = broken ? geometry.entry.x - layout.side * 0.28 : geometry.entry.x
  return (
    <g className={cx(styles.incoming, styles.visual)}>
      <line
        x1={layout.inX}
        y1={layout.cy}
        x2={x2}
        y2={layout.cy}
        stroke={`url(#${ids.incoming})`}
        style={{ strokeWidth: "calc(9px * var(--beam-scale))" }}
        strokeOpacity="0.35"
        strokeLinecap="round"
        filter={`url(#${ids.glow})`}
      />
      <line
        x1={layout.inX}
        y1={layout.cy}
        x2={x2}
        y2={layout.cy}
        stroke={`url(#${ids.incoming})`}
        style={{ strokeWidth: "calc(3px * var(--beam-scale))" }}
        strokeLinecap="round"
      />
    </g>
  )
}

function Ray({
  ray,
  index,
  layout,
  ids,
  state,
  signalCounts,
  interactive,
  pulseKey,
  onEnter,
  onLeave,
  onSelect
}) {
  const meta = categoryMeta(ray.category)
  const gradientId = `${ids.ray}-${ray.category}`
  const glyphSize = layout.font + 2
  const textX = layout.labelX + glyphSize + 6
  const displaced = Math.abs(ray.labelY - ray.end.y) > 1
  const nameWidth = meta.label.length * layout.font * 0.58
  const ringWidth =
    glyphSize +
    6 +
    nameWidth +
    8 +
    String(formatScorePoints(ray.points)).length * layout.font * 0.62 +
    12
  const handlers = interactive
    ? {
        tabIndex: 0,
        role: "button",
        "aria-label": rayLabel(ray, signalCounts),
        "aria-pressed": state === "selected",
        onMouseEnter: () => onEnter(ray.category),
        onMouseLeave: onLeave,
        onFocus: () => onEnter(ray.category),
        onBlur: onLeave,
        onClick: () => onSelect(ray.category),
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            onSelect(ray.category)
          }
        }
      }
    : { "aria-hidden": true }

  return (
    <g
      className={cx(styles.ray, state && styles[state], interactive && styles.interactive)}
      data-category={ray.category}
      data-points={ray.points}
      data-pulse={pulseKey ? (pulseKey % 2 ? "odd" : "even") : undefined}
      style={{ "--ray-index": index }}
      {...handlers}
    >
      {ray.dashed ? (
        <line
          className={cx(styles.core, styles.visual)}
          data-thickness="1"
          data-dashed="true"
          x1={ray.start.x}
          y1={ray.start.y}
          x2={ray.end.x}
          y2={ray.end.y}
          style={{ stroke: WHITE }}
          strokeOpacity="0.12"
          strokeWidth="1"
          strokeDasharray="3 5"
          strokeLinecap="round"
        />
      ) : (
        <>
          <line
            className={cx(styles.halo, styles.visual)}
            x1={ray.start.x}
            y1={ray.start.y}
            x2={ray.end.x}
            y2={ray.end.y}
            stroke={`url(#${gradientId})`}
            style={{ strokeWidth: `calc(${ray.thickness * 3}px * var(--beam-scale))` }}
            strokeLinecap="round"
            filter={`url(#${ids.glow})`}
          />
          <line
            className={cx(styles.core, styles.visual)}
            data-thickness={ray.thickness}
            data-dashed="false"
            x1={ray.start.x}
            y1={ray.start.y}
            x2={ray.end.x}
            y2={ray.end.y}
            stroke={`url(#${gradientId})`}
            style={{ strokeWidth: `calc(${ray.thickness}px * var(--beam-scale))` }}
            strokeLinecap="round"
          />
        </>
      )}
      {interactive ? (
        <line
          className={styles.hit}
          x1={ray.start.x + 12}
          y1={ray.start.y}
          x2={ray.end.x}
          y2={ray.end.y}
          strokeWidth="14"
          stroke="transparent"
        />
      ) : null}
      {displaced ? (
        <path
          className={styles.leader}
          d={`M${ray.end.x + 4} ${ray.end.y} L${layout.labelX - 4} ${ray.labelY}`}
          style={{ stroke: WHITE }}
          strokeOpacity="0.16"
          strokeWidth="1"
          fill="none"
        />
      ) : null}
      <g className={styles.label} transform={`translate(0 ${ray.labelY})`}>
        <rect
          className={styles.ring}
          x={layout.labelX - 6}
          y={-glyphSize / 2 - 5}
          width={ringWidth}
          height={glyphSize + 10}
          rx="6"
          fill="none"
          stroke={`url(#${ids.ring})`}
          strokeWidth="1.5"
        />
        {interactive ? (
          <rect
            x={layout.labelX - 6}
            y={-glyphSize / 2 - 5}
            width={ringWidth}
            height={glyphSize + 10}
            fill="transparent"
          />
        ) : null}
        <svg
          x={layout.labelX}
          y={-glyphSize / 2}
          width={glyphSize}
          height={glyphSize}
          viewBox="0 0 16 16"
          style={{ color: meta.cssVar }}
          overflow="visible"
        >
          <CategoryGlyphPaths category={ray.category} />
        </svg>
        <text
          x={textX}
          y="0"
          dominantBaseline="central"
          className={cx(styles.name, ray.dashed && styles.muted)}
          style={{ fontSize: layout.font }}
        >
          {meta.label}
          <tspan
            dx={layout.font * 0.6}
            className={cx(styles.points, ray.dashed && styles.muted)}
            style={{ fontSize: layout.font }}
          >
            {formatScorePoints(ray.points)}
          </tspan>
        </text>
      </g>
    </g>
  )
}

export function PrismBeam({
  score = 0,
  verdict,
  categoryPoints = {},
  signalCounts,
  prKey,
  sha,
  size = "report",
  state = "done",
  stageLabel,
  errorMessage,
  onRetry,
  activeCategory = null,
  selectedCategory = null,
  onCategoryHover,
  onCategoryClick,
  footer,
  webgl = true,
  playIntro = false,
  pulse,
  className
}) {
  const layout = BEAM_SIZES[size] ?? BEAM_SIZES.report
  const uid = useSvgId("beam")
  const ids = {
    glass: `${uid}-glass`,
    edge: `${uid}-edge`,
    incoming: `${uid}-incoming`,
    glow: `${uid}-glow`,
    core: `${uid}-core`,
    ray: `${uid}-ray`,
    ring: `${uid}-ring`,
    title: `${uid}-title`,
    desc: `${uid}-desc`
  }
  const [hovered, setHovered] = useState(null)
  const [sceneStatus, setSceneStatus] = useState("idle")
  const reducedMotion = useReducedMotion()
  const canWebgl = useCanRenderWebgl({ minWidth: 480, allowReducedMotion: true })
  const useScene = webgl && canWebgl && size !== "compact" && sceneStatus !== "failed"
  const intro = playIntro && !reducedMotion && state === "done"
  const shownScore = useCountUp(score, { enabled: intro, delay: 600, duration: 800 })
  const geometry = prismGeometry(layout)
  const done = state === "done"
  const rays = done ? computeRays(score, categoryPoints, layout) : []
  const focus = activeCategory ?? hovered
  const interactive = done && Boolean(onCategoryHover || onCategoryClick)
  const strongest = rays.reduce(
    (best, ray) => (ray.points > (best?.points ?? 0) ? ray : best),
    null
  )
  const coreColor = strongest ? strongest.color : WHITE
  const coreOpacity = done ? 0.25 + Math.min(score, 100) / 160 : 0

  const enter = (category) => {
    setHovered(category)
    onCategoryHover?.(category)
  }
  const leave = () => {
    setHovered(null)
    onCategoryHover?.(null)
  }
  const select = (category) => onCategoryClick?.(category)

  const title = done
    ? `Призма PRism: скор ${formatScorePoints(score)}`
    : state === "loading"
      ? "Призма PRism: анализ выполняется"
      : "Призма PRism: анализ не удался"
  const description = done
    ? beamDescription({ score, verdict, categoryPoints })
    : state === "loading"
      ? `Идёт анализ${stageLabel ? `, стадия: ${stageLabel}` : ""}.`
      : `Ошибка анализа${errorMessage ? `: ${errorMessage}` : ""}.`
  const verdictInfo = verdictMeta(verdict)
  const tooltipRay = hovered && interactive ? rays.find((ray) => ray.category === hovered) : null

  return (
    <figure
      className={cx(styles.root, styles[size], className)}
      data-state={state}
      data-webgl={useScene ? sceneStatus : "off"}
      data-intro={intro ? "true" : "false"}
      style={{ "--beam-ratio": `${layout.w} / ${layout.h}` }}
    >
      {useScene ? (
        <PrismSceneLayer
          layout={layout}
          geometry={geometry}
          rays={rays}
          state={state}
          score={score}
          activeCategory={focus}
          selectedCategory={selectedCategory}
          pulse={pulse}
          playIntro={playIntro}
          reducedMotion={reducedMotion}
          onReady={() => setSceneStatus("ready")}
          onFail={() => setSceneStatus("failed")}
        />
      ) : null}
      <svg
        className={styles.svg}
        viewBox={`0 0 ${layout.w} ${layout.h}`}
        role={interactive ? "group" : "img"}
        aria-labelledby={ids.title}
        aria-describedby={ids.desc}
        preserveAspectRatio="xMidYMid meet"
      >
        <title id={ids.title}>{title}</title>
        <desc id={ids.desc}>{description}</desc>
        <defs>
          <linearGradient id={ids.glass} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: WHITE, stopOpacity: 0.12 }} />
            <stop offset="0.55" style={{ stopColor: WHITE, stopOpacity: 0.05 }} />
            <stop offset="1" style={{ stopColor: WHITE, stopOpacity: 0.025 }} />
          </linearGradient>
          <linearGradient
            id={ids.edge}
            gradientUnits="userSpaceOnUse"
            x1={geometry.baseLeft.x}
            y1={geometry.baseLeft.y}
            x2={geometry.apex.x}
            y2={geometry.apex.y}
          >
            <stop offset="0" style={{ stopColor: WHITE, stopOpacity: 0.1 }} />
            <stop offset="0.5" style={{ stopColor: WHITE, stopOpacity: 0.4 }} />
            <stop offset="1" style={{ stopColor: WHITE, stopOpacity: 0.15 }} />
          </linearGradient>
          <linearGradient
            id={ids.incoming}
            gradientUnits="userSpaceOnUse"
            x1={layout.inX}
            y1="0"
            x2={geometry.entry.x}
            y2="0"
          >
            <stop offset="0" style={{ stopColor: WHITE, stopOpacity: 0.2 }} />
            <stop offset="0.3" style={{ stopColor: WHITE, stopOpacity: 0.75 }} />
            <stop offset="1" style={{ stopColor: WHITE, stopOpacity: 0.9 }} />
          </linearGradient>
          <radialGradient id={ids.core}>
            <stop offset="0" style={{ stopColor: coreColor, stopOpacity: 0.9 }} />
            <stop offset="0.45" style={{ stopColor: coreColor, stopOpacity: 0.28 }} />
            <stop offset="1" style={{ stopColor: coreColor, stopOpacity: 0 }} />
          </radialGradient>
          <linearGradient id={ids.ring} x1="0" y1="0" x2="1" y2="0">
            {SPECTRUM_ORDER.toReversed().map((category, index) => (
              <stop
                key={category}
                offset={index / 6}
                style={{ stopColor: `var(--spectrum-${category})` }}
              />
            ))}
          </linearGradient>
          <filter
            id={ids.glow}
            filterUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={layout.w}
            height={layout.h}
          >
            <feGaussianBlur stdDeviation={size === "compact" ? 3 : 4} />
          </filter>
          {rays
            .filter((ray) => !ray.dashed)
            .map((ray) => (
              <linearGradient
                key={ray.category}
                id={`${ids.ray}-${ray.category}`}
                gradientUnits="userSpaceOnUse"
                x1={ray.start.x}
                y1={ray.start.y}
                x2={ray.end.x}
                y2={ray.end.y}
              >
                <stop offset="0" style={{ stopColor: ray.color, stopOpacity: 0 }} />
                <stop offset="0.08" style={{ stopColor: ray.color, stopOpacity: 1 }} />
                <stop offset="0.7" style={{ stopColor: ray.color, stopOpacity: 0.95 }} />
                <stop offset="1" style={{ stopColor: ray.color, stopOpacity: 0.7 }} />
              </linearGradient>
            ))}
        </defs>

        {prKey ? (
          <g className={styles.source} aria-hidden="true">
            <text
              x={layout.inX}
              y={layout.cy - 26}
              className={styles.prKey}
              style={{ fontSize: layout.font + 1 }}
            >
              {prKey}
            </text>
            {sha ? (
              <text
                x={layout.inX}
                y={layout.cy - 10}
                className={styles.sha}
                style={{ fontSize: layout.font }}
              >
                {shortSha(sha)}
              </text>
            ) : null}
          </g>
        ) : null}

        <IncomingRay layout={layout} geometry={geometry} ids={ids} broken={state === "failed"} />

        {done ? (
          <circle
            className={cx(styles.coreGlow, styles.visual)}
            cx={geometry.exit.x - layout.side * 0.06}
            cy={geometry.exit.y}
            r={layout.side * 0.26}
            fill={`url(#${ids.core})`}
            opacity={coreOpacity}
          />
        ) : null}

        <Prism geometry={geometry} ids={ids} dim={state === "failed"} outline={!done} />

        {done ? (
          <line
            className={cx(styles.inner, styles.visual)}
            x1={geometry.entry.x}
            y1={geometry.entry.y}
            x2={geometry.exit.x}
            y2={geometry.exit.y}
            style={{ stroke: WHITE }}
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeLinecap="round"
          />
        ) : null}

        {done ? (
          <g className={styles.rays}>
            {rays.map((ray, index) => (
              <Ray
                key={ray.category}
                ray={ray}
                index={index}
                pulseKey={pulse?.category === ray.category ? pulse.key : undefined}
                layout={layout}
                ids={ids}
                signalCounts={signalCounts}
                interactive={interactive}
                state={
                  selectedCategory === ray.category
                    ? "selected"
                    : focus === ray.category
                      ? "active"
                      : focus || selectedCategory
                        ? "rayMuted"
                        : null
                }
                onEnter={enter}
                onLeave={leave}
                onSelect={select}
              />
            ))}
          </g>
        ) : null}

        {done ? (
          <text
            x={layout.cx}
            y={layout.cy + layout.score * 0.08}
            textAnchor="middle"
            dominantBaseline="central"
            className={styles.score}
            style={{ fontSize: layout.score }}
            aria-hidden="true"
          >
            {formatScorePoints(intro ? shownScore : score)}
          </text>
        ) : null}

        <foreignObject
          x={layout.cx - layout.side}
          y={geometry.baseY + (size === "compact" ? 8 : 14)}
          width={layout.side * 2}
          height={layout.h - geometry.baseY - (size === "compact" ? 8 : 14)}
        >
          <div className={styles.under}>
            {done && verdictInfo ? (
              <VerdictBadge
                verdict={verdict}
                size={
                  size === "landing" || size === "hero" ? "lg" : size === "compact" ? "sm" : "md"
                }
              />
            ) : null}
            {done && footer ? <div className={styles.footer}>{footer}</div> : null}
            {state === "loading" ? (
              <>
                <p className={styles.stateTitle}>Анализируем…</p>
                {stageLabel ? <p className={styles.stateText}>{stageLabel}</p> : null}
              </>
            ) : null}
            {state === "failed" ? (
              <>
                <p className={styles.stateTitle}>Анализ не удался</p>
                {errorMessage ? <p className={styles.stateText}>{errorMessage}</p> : null}
                {onRetry ? (
                  <Button size="sm" onClick={onRetry} className={styles.retry}>
                    Повторить
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        </foreignObject>
      </svg>
      {tooltipRay ? (
        <div
          className={styles.tooltip}
          role="presentation"
          style={{
            right: 0,
            top: `${(tooltipRay.labelY / layout.h) * 100}%`
          }}
        >
          <span
            className={styles.tooltipDot}
            style={{ background: categoryMeta(tooltipRay.category).cssVar }}
          />
          {categoryMeta(tooltipRay.category).label} · {pointsLabel(tooltipRay.points)}
          {Number.isFinite(signalCounts?.[tooltipRay.category])
            ? ` · ${signalsLabel(signalCounts[tooltipRay.category])}`
            : ""}
        </div>
      ) : null}
    </figure>
  )
}

export default PrismBeam
