import { useEffect, useRef, useState } from "react"
import { useCanRenderWebgl } from "@/hooks/useCanRenderWebgl.js"
import { useReducedMotion } from "@/hooks/useReducedMotion.js"
import { cx } from "@/lib/cx.js"
import styles from "./ShaderCanvas.module.css"

const AUTH_SPECTRUM = {
  speed: 0.08,
  angle: -62,
  beams: 2,
  width: 0.22,
  dispersion: 2.2,
  palette: "film",
  hue: 0,
  glass: true,
  mottle: 0.35,
  texture: 1.4,
  smear: 0.85,
  crinkle: 0.15,
  intensity: 1.05,
  backdrop: "#040406",
  grain: 0.035,
  interactive: false,
  responsiveness: 0.5
}

const AUTH_FLUTES = {
  showHighlights: true,
  showSeams: true,
  profile: "round",
  flutes: 26,
  angle: 0,
  distortion: 0.9,
  frost: 0.45,
  highlight: 0.22,
  shade: 0.35
}

function flutedSpectrum(spectrumOptions, fluteOptions) {
  return async () => {
    const [{ layers }, { spec: spectrum }, { spec: flutedGlass }] = await Promise.all([
      import("@/vendor/ittybitty/layers.js"),
      import("@/vendor/ittybitty/spectrum.js"),
      import("@/vendor/ittybitty/fluted-glass.js")
    ])
    return (canvas, { reducedMotion }) =>
      layers(
        canvas,
        [
          { effect: spectrum, options: spectrumOptions },
          { effect: flutedGlass, options: fluteOptions }
        ],
        { dpr: 1.6, adaptive: true, reducedMotion }
      )
  }
}

const PRESETS = {
  auth: flutedSpectrum(AUTH_SPECTRUM, AUTH_FLUTES),
  cta: flutedSpectrum(
    { ...AUTH_SPECTRUM, angle: -8, beams: 2, width: 0.16, intensity: 0.5, speed: 0.05 },
    { ...AUTH_FLUTES, flutes: 48, distortion: 0.7, frost: 0.55 }
  )
}

export function ShaderCanvas({ preset = "auth", minWidth = 0, fallback, className }) {
  const canvasRef = useRef(null)
  const canRender = useCanRenderWebgl({ minWidth, allowReducedMotion: true })
  const reducedMotion = useReducedMotion()
  const [status, setStatus] = useState("idle")

  useEffect(() => {
    if (!canRender || !canvasRef.current || !PRESETS[preset]) {
      return undefined
    }
    let effect = null
    let cancelled = false
    PRESETS[preset]()
      .then((create) => {
        if (cancelled || !canvasRef.current) {
          return
        }
        effect = create(canvasRef.current, { reducedMotion })
        setStatus(effect.status === "unsupported" || effect.status === "lost" ? "failed" : "ready")
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("failed")
        }
      })
    return () => {
      cancelled = true
      effect?.destroy()
    }
  }, [canRender, preset, reducedMotion])

  const showCanvas = canRender && status !== "failed"
  return (
    <div
      className={cx(styles.root, className)}
      aria-hidden="true"
      data-status={showCanvas ? status : "fallback"}
    >
      {!showCanvas || status !== "settled" ? (
        <div className={styles.fallback}>{fallback}</div>
      ) : null}
      {showCanvas ? (
        <canvas
          ref={canvasRef}
          className={cx(
            styles.canvas,
            (status === "ready" || status === "settled") && styles.visible
          )}
          onTransitionEnd={() =>
            setStatus((current) => (current === "ready" ? "settled" : current))
          }
        />
      ) : null}
    </div>
  )
}

export default ShaderCanvas
