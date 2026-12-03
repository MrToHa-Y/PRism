import { whiteness } from "@prism/shared"
import { useEffect, useRef } from "react"
import styles from "./PrismBeam.module.css"

function readVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function hexToRgb(value) {
  const match = /^#?([0-9a-f]{6})$/i.exec(value)
  if (!match) {
    return [255, 255, 255]
  }
  const number = Number.parseInt(match[1], 16)
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255]
}

export function mixWithWhite(hex, share) {
  const [r, g, b] = hexToRgb(hex)
  const mix = (channel) => Math.round(channel * share + 255 * (1 - share))
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`
}

function sceneData({ layout, geometry, rays, state, score, reducedMotion, playIntro }) {
  const share = 1 - whiteness(score ?? 0)
  return {
    layout,
    geometry,
    state,
    score,
    reducedMotion,
    playIntro,
    rays: rays.map((ray) => ({
      ...ray,
      hex: mixWithWhite(readVar(`--spectrum-${ray.category}`), share)
    }))
  }
}

export function PrismSceneLayer({
  layout,
  geometry,
  rays,
  state,
  score,
  activeCategory,
  selectedCategory,
  pulse,
  playIntro,
  reducedMotion,
  onReady,
  onFail
}) {
  const canvasRef = useRef(null)
  const sceneRef = useRef(null)
  const latest = useRef(null)
  latest.current = { layout, geometry, rays, state, score, reducedMotion, playIntro }
  const callbacks = useRef({ onReady, onFail })
  callbacks.current = { onReady, onFail }
  const raysKey = rays.map((ray) => `${ray.category}:${ray.points}:${ray.angle}`).join("|")

  useEffect(() => {
    const canvas = canvasRef.current
    const figure = canvas?.parentElement
    if (!canvas || !figure) {
      return undefined
    }
    let cancelled = false
    let scene = null
    let resizeObserver = null
    let visibilityObserver = null
    const onPointer = (event) => {
      const rect = figure.getBoundingClientRect()
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      const y = ((event.clientY - rect.top) / rect.height) * 2 - 1
      scene?.setPointer(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)))
    }
    const onLeave = () => scene?.setPointer(0, 0)
    const onHidden = () => scene?.setVisible(document.visibilityState === "visible")

    import("./PrismScene.js")
      .then(({ createPrismScene }) => {
        if (cancelled) {
          return
        }
        const rect = figure.getBoundingClientRect()
        const spectrum = [
          "author",
          "description",
          "commits",
          "diff",
          "branch",
          "traces",
          "llm"
        ].map((key) => readVar(`--spectrum-${key}`) || "#ffffff")
        scene = createPrismScene(canvas, {
          ...sceneData(latest.current),
          spectrum,
          cssWidth: Math.max(rect.width, 1),
          cssHeight: Math.max(rect.height, 1),
          onLost: () => callbacks.current.onFail?.()
        })
        sceneRef.current = scene
        resizeObserver = new ResizeObserver(([entry]) => {
          const box = entry.contentRect
          if (box.width > 0 && box.height > 0) {
            scene.resize(box.width, box.height)
          }
        })
        resizeObserver.observe(figure)
        visibilityObserver = new IntersectionObserver(([entry]) => {
          scene.setVisible(entry.isIntersecting && document.visibilityState === "visible")
        })
        visibilityObserver.observe(figure)
        figure.addEventListener("pointermove", onPointer)
        figure.addEventListener("pointerleave", onLeave)
        document.addEventListener("visibilitychange", onHidden)
        requestAnimationFrame(() => {
          if (!cancelled) {
            callbacks.current.onReady?.()
          }
        })
      })
      .catch(() => {
        if (!cancelled) {
          callbacks.current.onFail?.()
        }
      })

    return () => {
      cancelled = true
      resizeObserver?.disconnect()
      visibilityObserver?.disconnect()
      figure.removeEventListener("pointermove", onPointer)
      figure.removeEventListener("pointerleave", onLeave)
      document.removeEventListener("visibilitychange", onHidden)
      scene?.dispose()
      sceneRef.current = null
    }
  }, [])

  useEffect(() => {
    sceneRef.current?.update(sceneData(latest.current))
  }, [raysKey, state, score, reducedMotion, layout])

  useEffect(() => {
    sceneRef.current?.setFocus(activeCategory, selectedCategory)
  }, [activeCategory, selectedCategory])

  useEffect(() => {
    if (pulse?.category) {
      sceneRef.current?.pulse(pulse.category)
    }
  }, [pulse])

  return <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
}

export default PrismSceneLayer
