import {
  ACESFilmicToneMapping,
  AddEquation,
  BackSide,
  BoxGeometry,
  Color,
  ConeGeometry,
  CustomBlending,
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
  ZeroFactor
} from "three"
import { beamFragment, flareFragment, quadVertex } from "./sceneShaders.js"

const FOV = 30
const DEG = Math.PI / 180
const YAW = -12 * DEG
const TILT = 5 * DEG
const PRISM_SCALE = 0.9
const INTRO_MS = 1100
const IDLE_FPS = 30
const SWAY = 3 * DEG
const SWAY_PERIOD = 12
const PARALLAX = 2.5 * DEG

const LIGHT_BLENDING = {
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendSrc: OneFactor,
  blendDst: OneFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
  transparent: true,
  depthTest: false,
  depthWrite: false
}

function easeOut(value) {
  const clamped = Math.min(Math.max(value, 0), 1)
  return 1 - (1 - clamped) ** 3
}

function window01(time, start, duration) {
  return Math.min(Math.max((time - start) / duration, 0), 1)
}

function toColor(value) {
  return new Color().setStyle(value, SRGBColorSpace)
}

export const ENV_PANELS = [
  { size: [5, 12], intensity: 5, color: 0xffffff, direction: [-0.62, 0.5, -0.6] },
  { size: [1.2, 12], intensity: 7, color: 0xffffff, direction: [-0.86, 0.42, -0.3] },
  { size: [0.8, 10], intensity: 9, color: 0xe4ecff, direction: [0.74, 0.62, 0.2] },
  { size: [14, 1], intensity: 3, color: 0xffffff, direction: [0, -0.8, 0.6] },
  { size: [4, 2], intensity: 2.5, color: 0xffffff, direction: [0.2, 0.9, 0.4] }
]

function buildEnvironment(renderer, spectrum, panels = ENV_PANELS) {
  const scene = new Scene()
  const disposables = []
  const add = (geometry, material, setup) => {
    const mesh = new Mesh(geometry, material)
    setup(mesh)
    scene.add(mesh)
    disposables.push(geometry, material)
  }
  add(
    new BoxGeometry(40, 40, 40),
    new MeshBasicMaterial({ color: 0x050608, side: BackSide }),
    () => {}
  )
  const panel = (width, height, intensity, color, position) =>
    add(
      new PlaneGeometry(width, height),
      new MeshBasicMaterial({
        color: new Color(color).multiplyScalar(intensity),
        side: DoubleSide
      }),
      (mesh) => {
        mesh.position.set(...position)
        mesh.lookAt(0, 0, 0)
      }
    )
  panels.forEach(({ size, intensity, color, direction }) => {
    const length = Math.hypot(...direction)
    panel(
      size[0],
      size[1],
      intensity,
      color,
      direction.map((value) => (value / length) * 14)
    )
  })
  spectrum.forEach((color, index) => {
    panel(0.7, 6, 1.2, color, [12, -2 + index * 0.4, 6 - index * 0.8])
  })
  const pmrem = new PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.035)
  pmrem.dispose()
  disposables.forEach((item) => item.dispose())
  return target
}

function beamMaterial(options) {
  return new ShaderMaterial({
    vertexShader: quadVertex,
    fragmentShader: beamFragment,
    ...LIGHT_BLENDING,
    uniforms: {
      uColor: { value: options.color.clone() },
      uColorEnd: { value: (options.colorEnd ?? options.color).clone() },
      uThickness: { value: options.thickness },
      uWidth: { value: options.width },
      uLength: { value: options.length },
      uIntensity: { value: 1 },
      uReveal: { value: 1 },
      uTime: { value: 0 },
      uHalo: { value: options.halo ?? 1 },
      uStartLevel: { value: options.startLevel ?? 1 },
      uEndLevel: { value: options.endLevel ?? 0.55 },
      uFadeIn: { value: options.fadeIn ?? 0.05 },
      uPulse: { value: 0 },
      uSeed: { value: options.seed ?? 0 },
      uDashed: { value: options.dashed ? 1 : 0 },
      uShimmer: { value: options.shimmer ?? 0.035 }
    }
  })
}

function flareMaterial(color, radius, width, height, streak) {
  return new ShaderMaterial({
    vertexShader: quadVertex,
    fragmentShader: flareFragment,
    ...LIGHT_BLENDING,
    uniforms: {
      uColor: { value: color.clone() },
      uIntensity: { value: 0 },
      uRadius: { value: radius },
      uSize: { value: new Vector2(width, height) },
      uStreak: { value: streak },
      uTime: { value: 0 }
    }
  })
}

export function createPrismScene(canvas, initial) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: "high-performance"
  })
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const { w, h } = initial.layout
  const toWorld = (point) => [point.x - w / 2, h / 2 - point.y]
  const distance = h / 2 / Math.tan((FOV / 2) * DEG)
  const camera = new PerspectiveCamera(FOV, w / h, 10, distance * 4)
  camera.position.set(0, 0, distance)
  camera.lookAt(0, 0, 0)

  const scene = new Scene()
  const environment = buildEnvironment(
    renderer,
    initial.spectrum.map((value) => toColor(value))
  )
  scene.environment = environment.texture

  const disposables = []
  const track = (...items) => {
    disposables.push(...items)
    return items[0]
  }

  const { side, cx, cy } = initial.layout
  const height = (Math.sqrt(3) / 2) * side
  const quarter = Math.PI / 2
  const offset = (((quarter - (YAW + Math.PI / 4)) % quarter) + quarter) % quarter
  const faceAngle = Math.min(offset, quarter - offset)
  const halfEdge = (side / 2) * Math.cos(faceAngle) * PRISM_SCALE
  const radius = halfEdge * Math.SQRT2
  const coneHeight = height * PRISM_SCALE

  const prism = new Group()
  const [px, py] = toWorld({ x: cx, y: cy - coneHeight / 6 })
  prism.position.set(px, py, 0)
  prism.rotation.order = "YXZ"
  scene.add(prism)

  const prismGeometry = track(new ConeGeometry(radius, coneHeight, 4, 1, false))
  const glass = track(
    new MeshPhysicalMaterial({
      color: 0x000000,
      metalness: 0,
      roughness: 0.04,
      ior: 1.5,
      iridescence: 0.3,
      iridescenceIOR: 1.3,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      specularIntensity: 1,
      envMapIntensity: 1,
      flatShading: true,
      side: DoubleSide,
      transparent: true,
      opacity: 0.32,
      premultipliedAlpha: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    })
  )
  const prismMesh = new Mesh(prismGeometry, glass)
  prismMesh.renderOrder = 0
  prism.add(prismMesh)

  const edgesGeometry = track(new EdgesGeometry(prismGeometry, 1))
  const frontEdges = track(
    new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false })
  )
  const ghostEdges = track(
    new LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      depthTest: false,
      depthWrite: false
    })
  )
  prism.add(new LineSegments(edgesGeometry, frontEdges))
  prism.add(new LineSegments(edgesGeometry, ghostEdges))

  const quad = track(new PlaneGeometry(1, 1))
  const lights = new Group()
  lights.renderOrder = 2
  scene.add(lights)

  const placeQuad = (mesh, from, to, width) => {
    const [x1, y1] = toWorld(from)
    const [x2, y2] = toWorld(to)
    const length = Math.hypot(x2 - x1, y2 - y1)
    mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0)
    mesh.rotation.z = Math.atan2(y2 - y1, x2 - x1)
    mesh.scale.set(length, width, 1)
    return length
  }

  const white = new Color(1, 1, 1)
  const incomingMaterial = track(
    beamMaterial({
      color: white,
      thickness: 3,
      width: 60,
      length: 1,
      halo: 1.6,
      startLevel: 0.12,
      endLevel: 1,
      fadeIn: 0.02,
      shimmer: 0.02
    })
  )
  const incoming = new Mesh(quad, incomingMaterial)
  lights.add(incoming)

  const innerMaterial = track(
    beamMaterial({
      color: white,
      thickness: 4,
      width: 48,
      length: 1,
      halo: 1.2,
      startLevel: 0.9,
      endLevel: 0.7,
      fadeIn: 0.001,
      shimmer: 0
    })
  )
  const inner = new Mesh(quad, innerMaterial)
  lights.add(inner)

  const entryFlare = new Mesh(quad, track(flareMaterial(white, 26, 260, 90, 0.55)))
  const exitFlare = new Mesh(quad, track(flareMaterial(white, 30, 120, 120, 0)))
  lights.add(entryFlare, exitFlare)

  let rayMeshes = []
  let data = initial
  let focus = { active: null, selected: null }
  const pulses = new Map()
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  let introStart = performance.now()
  let introDone = initial.reducedMotion || !initial.playIntro
  let visible = true
  let frame = 0
  let lastRender = 0
  let disposed = false

  const disposeRays = () => {
    rayMeshes.forEach(({ mesh }) => {
      lights.remove(mesh)
      mesh.material.dispose()
    })
    rayMeshes = []
  }

  const applyData = (next) => {
    data = next
    const { layout, geometry, rays, state, score } = next
    const done = state === "done"
    const failed = state === "failed"
    const entry = geometry.entry
    const brokenX = entry.x - layout.side * 0.28
    placeQuad(
      incoming,
      { x: layout.inX, y: layout.cy },
      { x: failed ? brokenX : entry.x, y: layout.cy },
      60
    )
    incomingMaterial.uniforms.uLength.value = incoming.scale.x
    const [ex, ey] = toWorld(entry)
    entryFlare.position.set(ex, ey, 0)
    entryFlare.scale.set(260, 90, 1)
    entryFlare.visible = !failed

    disposeRays()
    const strongest = done
      ? rays.reduce((best, ray) => (ray.points > (best?.points ?? 0) ? ray : best), null)
      : null
    const strongColor = strongest ? toColor(strongest.hex) : white
    placeQuad(inner, entry, geometry.exit, 48)
    innerMaterial.uniforms.uLength.value = inner.scale.x
    innerMaterial.uniforms.uColorEnd.value.copy(white).lerp(strongColor, 0.45)
    inner.visible = done

    const [xx, xy] = toWorld(geometry.exit)
    exitFlare.position.set(xx, xy, 0)
    const exitSize = 56 + Math.min(score ?? 0, 100) * 0.6
    exitFlare.scale.set(exitSize, exitSize, 1)
    exitFlare.material.uniforms.uSize.value.set(exitSize, exitSize)
    exitFlare.material.uniforms.uRadius.value = exitSize * 0.22
    exitFlare.material.uniforms.uColor.value.copy(strongColor)
    exitFlare.visible = done

    if (done) {
      rays.forEach((ray, index) => {
        const thickness = ray.dashed ? 1 : ray.thickness
        const width = ray.dashed ? 6 : thickness * 6 + 28
        const color = ray.dashed ? white : toColor(ray.hex)
        const material = beamMaterial({
          color,
          thickness,
          width,
          length: 1,
          dashed: ray.dashed,
          seed: index * 1.7,
          halo: 1
        })
        const mesh = new Mesh(quad, material)
        const length = placeQuad(mesh, ray.start, ray.end, width)
        material.uniforms.uLength.value = length
        lights.add(mesh)
        rayMeshes.push({ mesh, ray, index, intensity: 1 })
      })
    }
    glass.envMapIntensity = done ? 1 : failed ? 0.4 : 0.65
    frontEdges.opacity = failed ? 0.25 : 0.55
  }

  applyData(initial)

  const timeline = (now) => {
    const elapsed = introDone ? INTRO_MS * 2 : now - introStart
    if (!introDone && elapsed > INTRO_MS + 200) {
      introDone = true
    }
    const t = now / 1000
    const state = data.state
    const incomingReveal = easeOut(window01(elapsed, 0, 250))
    incomingMaterial.uniforms.uReveal.value = incomingReveal
    incomingMaterial.uniforms.uTime.value = t
    if (state === "loading") {
      incomingMaterial.uniforms.uIntensity.value = data.reducedMotion
        ? 0.7
        : 0.6 + 0.25 * Math.sin(t * 2.4)
    } else {
      incomingMaterial.uniforms.uIntensity.value = state === "failed" ? 0.55 : 1
    }

    const flash = window01(elapsed, 200, 250)
    const flashLevel = flash < 0.5 ? 0.3 + flash * 1.4 : 1 - (flash - 0.5) * 0.8
    const entryLevel = state === "done" ? flashLevel : state === "loading" ? 0.45 : 0
    entryFlare.material.uniforms.uIntensity.value =
      elapsed < 200 ? 0.3 * incomingReveal : entryLevel
    entryFlare.material.uniforms.uTime.value = t

    const innerReveal = easeOut(window01(elapsed, 260, 220))
    innerMaterial.uniforms.uReveal.value = innerReveal
    innerMaterial.uniforms.uTime.value = t

    const exitReveal = easeOut(window01(elapsed, 400, 400))
    const scoreLevel = 0.35 + Math.min(data.score ?? 0, 100) / 180
    exitFlare.material.uniforms.uIntensity.value = exitReveal * scoreLevel
    exitFlare.material.uniforms.uTime.value = t

    const anyFocus = focus.active ?? focus.selected
    let animating = !introDone || state === "loading"
    rayMeshes.forEach((entry) => {
      const { mesh, ray, index } = entry
      const uniforms = mesh.material.uniforms
      uniforms.uReveal.value = easeOut(window01(elapsed, 400 + index * 60, 600 - index * 30))
      uniforms.uTime.value = t
      const highlighted = ray.category === focus.active || ray.category === focus.selected
      const target = anyFocus ? (highlighted ? 1.15 : 0.3) : 1
      entry.intensity += (target - entry.intensity) * (data.reducedMotion ? 1 : 0.18)
      if (Math.abs(target - entry.intensity) > 0.004) {
        animating = true
      }
      uniforms.uIntensity.value = entry.intensity
      uniforms.uHalo.value = highlighted ? 1.45 : 1
      const pulseStart = pulses.get(ray.category)
      if (pulseStart !== undefined) {
        const progress = (now - pulseStart) / 600
        if (progress >= 1) {
          pulses.delete(ray.category)
          uniforms.uPulse.value = 0
        } else {
          uniforms.uPulse.value = Math.sin(progress * Math.PI)
          animating = true
        }
      }
      uniforms.uShimmer.value = data.reducedMotion ? 0 : 0.035
    })

    const sway = data.reducedMotion ? 0 : Math.sin((t * 2 * Math.PI) / SWAY_PERIOD) * SWAY
    pointer.x += (pointer.tx - pointer.x) * 0.06
    pointer.y += (pointer.ty - pointer.y) * 0.06
    if (Math.abs(pointer.tx - pointer.x) > 0.001 || Math.abs(pointer.ty - pointer.y) > 0.001) {
      animating = true
    }
    prism.rotation.y = YAW + sway + pointer.x * PARALLAX
    prism.rotation.x = TILT + pointer.y * PARALLAX
    return animating
  }

  const render = (now) => {
    timeline(now)
    renderer.render(scene, camera)
    lastRender = now
  }

  const loop = (now) => {
    if (disposed) {
      return
    }
    frame = requestAnimationFrame(loop)
    if (!visible) {
      return
    }
    if (data.reducedMotion) {
      if (needsRender) {
        needsRender = false
        render(now)
      }
      return
    }
    const busy = !introDone || pulses.size > 0 || pointerActive || data.state === "loading"
    if (!busy && now - lastRender < 1000 / IDLE_FPS) {
      return
    }
    render(now)
  }

  let needsRender = true
  let pointerActive = false
  let pointerTimer = 0

  const resize = (cssWidth, cssHeight) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(dpr)
    renderer.setSize(cssWidth, cssHeight, false)
    needsRender = true
  }

  const onLost = (event) => {
    event.preventDefault()
    initial.onLost?.()
  }
  canvas.addEventListener("webglcontextlost", onLost)

  resize(initial.cssWidth, initial.cssHeight)
  render(performance.now())
  frame = requestAnimationFrame(loop)

  return {
    update(next) {
      const replay = next.playIntro && next.state === "done" && data.state !== "done"
      applyData({ ...data, ...next })
      if (replay && !next.reducedMotion) {
        introStart = performance.now()
        introDone = false
      }
      needsRender = true
    },
    replay() {
      if (!data.reducedMotion) {
        introStart = performance.now()
        introDone = false
      }
      needsRender = true
    },
    setFocus(active, selected) {
      focus = { active: active ?? null, selected: selected ?? null }
      needsRender = true
      pointerActive = true
      clearTimeout(pointerTimer)
      pointerTimer = setTimeout(() => {
        pointerActive = false
      }, 600)
    },
    pulse(category) {
      pulses.set(category, performance.now())
      needsRender = true
    },
    setPointer(x, y) {
      if (data.reducedMotion) {
        return
      }
      pointer.tx = x
      pointer.ty = y
      pointerActive = true
      clearTimeout(pointerTimer)
      pointerTimer = setTimeout(() => {
        pointerActive = false
      }, 1200)
    },
    setVisible(value) {
      visible = value
      needsRender = true
    },
    resize,
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      clearTimeout(pointerTimer)
      canvas.removeEventListener("webglcontextlost", onLost)
      disposeRays()
      disposables.forEach((item) => item.dispose())
      environment.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}
