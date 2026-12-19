import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { allPopped, createGrid, flip, nextUnpopped, pop, type PopGrid } from '../../lib/popGrid'
import {
  bubblesAlongPath,
  COLLAR_R,
  insidePolygon,
  isPopVariant,
  offsetOutline,
  outlineNormals,
  POP_LAYOUTS,
  RIDGE_R,
  RIM_W,
  SHEET_LIP,
  SPACING,
  type PopLayout,
  type PopVariant,
  type Pt,
} from '../../lib/popLayout'
import { isSettled, stepSpring, type Spring } from '../../lib/spring'
import { play, playAny } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive, popGrab } from '../../state/live'
import { useScene } from '../../state/scene'
import { parseScene } from '../../lib/transition'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { discRaycast, flatRaycast } from '../../lib/raycast'

// Every shape (see popLayout.ts) shares these bubble, sheet and rim proportions.
const THICK = 0.14
const DOME_R = 0.212
const DOME_H = 0.12
const DIP = 0.1
const RING_H = 0.026
const RIM_H = 0.075
const FLIP_DELAY_MS = 350
const HIT_RADIUS = 0.25

const RING_STEPS = 10
/**
 * Round segments of each cap. Extruded arcs use twice their curveSegments, and a multiple of 4
 * lines the lathe's vertices up with the sheet's hole, so no hairline gaps open between them.
 */
const CAP_SEGMENTS = 48
const DOME_STEPS = 18
/** Where the dome meets its collar, as a fraction of the cap profile (the lathe's v coordinate). */
const CREASE_V = RING_STEPS / (RING_STEPS + DOME_STEPS)

/** Cap of one bubble, from the collar edge in to the centre, so the lathe faces point up. */
function capProfile(dome: number): THREE.Vector2[] {
  const pts: THREE.Vector2[] = []
  for (let k = RING_STEPS; k >= 1; k--) {
    const t = k / RING_STEPS
    pts.push(new THREE.Vector2(DOME_R + (COLLAR_R - DOME_R) * t, RING_H * Math.pow(Math.sin(Math.PI * t), 1.4)))
  }
  // A shallow spherical cap: a soft, low dome (or dimple, for a negative height).
  const h = Math.abs(dome)
  const rs = (DOME_R * DOME_R + h * h) / (2 * h)
  for (let k = DOME_STEPS; k >= 0; k--) {
    const r = (DOME_R * k) / DOME_STEPS
    const y = Math.sqrt(rs * rs - r * r) - (rs - h)
    pts.push(new THREE.Vector2(r, Math.sign(dome) * y))
  }
  return pts
}

/** One geometry for every bubble cap: the base pose is the dome, morph target 0 is the dimple. */
function makeCap(): THREE.BufferGeometry {
  const up = new THREE.LatheGeometry(capProfile(DOME_H), CAP_SEGMENTS)
  const down = new THREE.LatheGeometry(capProfile(-DIP), CAP_SEGMENTS)
  up.morphAttributes.position = [down.attributes.position]
  up.morphAttributes.normal = [down.attributes.normal]
  return up
}

/**
 * Plate parts (sheet, rim, ridges) share one colour map laid out in sheet coordinates: u, v are
 * (x, -z), like the extruded sheet's own UVs, scaled into the texture by its repeat and offset.
 */
function setSheetUvs(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i)
    uv[i * 2 + 1] = -pos.getZ(i)
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geo
}

/** Cross-section of the rounded rim: [distance out from the outline, height], a closed loop. */
function rimProfile(): Pt[] {
  const mid = THICK / 2
  const hh = THICK / 2 + RIM_H
  const cr = RIM_W / 2 - 0.004
  const yb = mid - hh
  const yt = mid + hh
  const pts: Pt[] = [[RIM_W / 2, yb]]
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    const n = 10
    for (let k = 0; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n
      pts.push([cx + Math.cos(a) * cr, cy + Math.sin(a) * cr])
    }
  }
  arc(RIM_W - cr, yb + cr, -Math.PI / 2, 0)
  arc(RIM_W - cr, yt - cr, 0, Math.PI / 2)
  arc(cr, yt - cr, Math.PI / 2, Math.PI)
  arc(cr, yb + cr, Math.PI, (Math.PI * 3) / 2)
  pts.push([RIM_W / 2, yb])
  return pts
}

/**
 * Rounded rim swept along the outline, symmetric about the sheet's mid-plane, so both faces have
 * the raised edge. On the round sheet this is the same surface as a lathe.
 */
function makeRim(outline: readonly Pt[]): THREE.BufferGeometry {
  const profile = rimProfile()
  const normals = outlineNormals(outline)
  const n = outline.length
  const m = profile.length
  const pos = new Float32Array(n * m * 3)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const [d, y] = profile[j]
      const k = (i * m + j) * 3
      pos[k] = outline[i][0] + normals[i][0] * d
      pos[k + 1] = y
      pos[k + 2] = outline[i][1] + normals[i][1] * d
    }
  }
  const build = (flipped: boolean) => {
    const index: number[] = []
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n
      for (let j = 0; j < m - 1; j++) {
        const a = i * m + j
        const b = i2 * m + j
        if (flipped) index.push(a, a + 1, b, b, a + 1, b + 1)
        else index.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    return geo
  }
  // Wind the faces so they face outwards, whichever way the outline runs.
  let geo = build(false)
  const far = profile.findIndex(([d], j) => j > 0 && d >= RIM_W - 1e-6)
  const nrm = geo.attributes.normal
  if (nrm.getX(far) * normals[0][0] + nrm.getZ(far) * normals[0][1] < 0) {
    geo.dispose()
    geo = build(true)
  }
  return setSheetUvs(geo)
}

/** Flat sheet with a hole under every bubble, spanning y = 0..THICK. */
function makeSheet(layout: PopLayout): THREE.BufferGeometry {
  const shape = new THREE.Shape(offsetOutline(layout.outline, SHEET_LIP).map(([x, z]) => new THREE.Vector2(x, -z)))
  for (const [x, z] of layout.bubbles) {
    const hole = new THREE.Path()
    hole.absarc(x, -z, COLLAR_R, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: false, curveSegments: CAP_SEGMENTS / 2 })
  geo.rotateX(-Math.PI / 2)
  return geo
}

/** One thin ridge, a capsule when straight and a tube when curved; its ends run into the rim. */
function makeRidge(points: readonly Pt[]): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry
  if (points.length === 2) {
    const [[x0, z0], [x1, z1]] = points
    geo = new THREE.CapsuleGeometry(RIDGE_R, Math.hypot(x1 - x0, z1 - z0), 6, 12)
    geo.rotateZ(Math.PI / 2)
    geo.rotateY(-Math.atan2(z1 - z0, x1 - x0))
    geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
  } else {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)))
    geo = new THREE.TubeGeometry(curve, points.length * 3, RIDGE_R, 12, false)
  }
  return setSheetUvs(geo)
}

/** Half the side of the square the plate's textures cover, in sheet units. */
function textureExtent(layout: PopLayout): number {
  return Math.max(layout.half[0], layout.half[1]) + 0.05
}

/*
  Pointer hits test flat shapes instead of every triangle (the caps alone are tens of thousands,
  with morph targets): a bubble at its collar, the whole toy at its top face. Purely decorative
  parts are not tested at all.
*/
const CAP_RAYCAST = discRaycast(0, COLLAR_R)
const NO_RAYCAST = () => null

function sheetRaycast(layout: PopLayout) {
  const outer = offsetOutline(layout.outline, RIM_W)
  const [hx, hz] = layout.half
  return flatRaycast(THICK, (x, z) => Math.abs(x) <= hx && Math.abs(z) <= hz && insidePolygon(outer, x, z))
}

type Built = {
  sheet: THREE.BufferGeometry
  rim: THREE.BufferGeometry
  ridges: { key: string; geo: THREE.BufferGeometry }[]
  sheetRaycast: ReturnType<typeof flatRaycast>
}

/** Geometry per shape, built the first time it is shown and kept, like the shared cap. */
const BUILT = new Map<PopVariant, Built>()
function built(layout: PopLayout): Built {
  let b = BUILT.get(layout.id)
  if (!b) {
    b = {
      sheet: makeSheet(layout),
      rim: makeRim(layout.outline),
      ridges: layout.ridges.map((r, k) => ({ key: `${k}`, geo: makeRidge(r) })),
      sheetRaycast: sheetRaycast(layout),
    }
    BUILT.set(layout.id, b)
  }
  return b
}

function makeSilicone(opts: { color: string; sheen: string; map?: THREE.Texture; aoMap?: THREE.Texture }): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: opts.map ? '#ffffff' : opts.color,
    map: opts.map ?? null,
    roughness: 0.6,
    sheen: 0.35,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(opts.sheen),
    aoMap: opts.aoMap ?? null,
    aoMapIntensity: 0.85,
  })
}

/** The plate's colours, from the layout's colour bands, in sheet coordinates (see setSheetUvs). */
function makeColorMap(layout: PopLayout): THREE.Texture {
  const size = 256
  const E = textureExtent(layout)
  const data = new Uint8Array(size * size * 4)
  for (let row = 0; row < size; row++) {
    const z = (0.5 - (row + 0.5) / size) * 2 * E
    for (let col = 0; col < size; col++) {
      const x = ((col + 0.5) / size - 0.5) * 2 * E
      const [r, g, b] = layout.plateColor(x, z)
      data.set([Math.round(r), Math.round(g), Math.round(b), 255], (row * size + col) * 4)
    }
  }
  const tex = new THREE.DataTexture(data, size, size)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.repeat.set(1 / (2 * E), 1 / (2 * E))
  tex.offset.set(0.5, 0.5)
  tex.needsUpdate = true
  return tex
}

/**
 * Baked soft occlusion for the flat sheet: a gentle falloff around every collar, along both
 * sides of each ridge and inside the rim. The extruded sheet's UVs are its shape coordinates,
 * so the canvas is drawn straight in (x, z).
 */
function makeSheetAo(layout: PopLayout): THREE.Texture {
  const size = 1024
  const E = textureExtent(layout)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const tex = new THREE.CanvasTexture(canvas)
  tex.repeat.set(1 / (2 * E), 1 / (2 * E))
  tex.offset.set(0.5, 0.5)
  if (!ctx) return tex
  const px = size / (2 * E)
  const X = (x: number) => (x + E) * px
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size, size)
  ctx.globalCompositeOperation = 'multiply'
  for (const [x, z] of layout.bubbles) {
    const grad = ctx.createRadialGradient(X(x), X(z), COLLAR_R * px, X(x), X(z), (COLLAR_R + 0.09) * px)
    grad.addColorStop(0, '#8a8a8a')
    grad.addColorStop(0.35, '#cfcfcf')
    grad.addColorStop(1, '#fff')
    ctx.fillStyle = grad
    ctx.fillRect(X(x - COLLAR_R - 0.1), X(z - COLLAR_R - 0.1), (COLLAR_R + 0.1) * 2 * px, (COLLAR_R + 0.1) * 2 * px)
  }
  // A soft line: stacked strokes, each a little narrower, multiply to a falloff towards the middle.
  const softLine = (path: readonly Pt[], closed: boolean, halfWidth: number, darkest: number) => {
    const N = 10
    const v = Math.round(255 * Math.pow(darkest, 1 / N))
    ctx.strokeStyle = `rgb(${v}, ${v}, ${v})`
    ctx.lineJoin = 'round'
    ctx.lineCap = 'butt'
    for (let k = 0; k < N; k++) {
      ctx.lineWidth = 2 * halfWidth * px * (1 - k / N)
      ctx.beginPath()
      path.forEach(([x, z], i) => (i === 0 ? ctx.moveTo(X(x), X(z)) : ctx.lineTo(X(x), X(z))))
      if (closed) ctx.closePath()
      ctx.stroke()
    }
  }
  for (const ridge of layout.ridges) softLine(ridge, false, 0.07, 0.6)
  softLine(layout.outline, true, 0.12, 0.5)
  tex.needsUpdate = true
  return tex
}

/**
 * Occlusion along the cap profile (v = 0 at the collar's outer edge, v = 1 at the dome's centre).
 * A dimple is shaded deeper inside, so a popped bubble reads at a glance.
 */
function makeCapAo(dimple: boolean): THREE.Texture {
  const n = 64
  const data = new Uint8Array(n * 4)
  for (let j = 0; j < n; j++) {
    const v = j / (n - 1)
    const outer = Math.exp(-((v / 0.08) ** 2)) * 0.4
    const inner = Math.exp(-(((v - CREASE_V) / 0.07) ** 2)) * 0.45
    const bowl = dimple && v > CREASE_V ? 0.42 - 0.12 * ((v - CREASE_V) / (1 - CREASE_V)) : 0
    const a = Math.round(255 * (1 - Math.min(0.65, outer + inner + bowl)))
    data.set([a, a, a, 255], j * 4)
  }
  const tex = new THREE.DataTexture(data, 1, n)
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

const CAP = makeCap()

type BubbleProps = {
  x: number
  z: number
  popped: boolean
  materials: { dome: THREE.Material; dimple: THREE.Material }
  /** ms to wait before springing back up after a reset (0 = at once). */
  resetDelay: number
  onDown: (e: ThreeEvent<PointerEvent>) => void
}

function Bubble({ x, z, popped, materials, resetDelay, onDown }: BubbleProps) {
  const top = useRef<THREE.Mesh>(null)
  const bottom = useRef<THREE.Mesh>(null)
  const spring = useRef<Spring>({ value: popped ? 1 : 0, velocity: 0 })
  const invalidate = useThree((s) => s.invalidate)
  // After a reset the bubble lingers popped for its stagger delay, then springs up.
  const [lingering, setLingering] = useState(false)
  const wasPopped = useRef(popped)
  const shown = popped || lingering

  useEffect(() => {
    const was = wasPopped.current
    wasPopped.current = popped
    if (popped) return setLingering(false)
    if (!was) return
    if (resetDelay <= 0) {
      spring.current = { value: 0, velocity: 0 }
      return
    }
    setLingering(true)
    const id = window.setTimeout(() => setLingering(false), resetDelay)
    return () => window.clearTimeout(id)
  }, [popped, resetDelay])

  useLayoutEffect(() => {
    top.current?.updateMorphTargets()
    bottom.current?.updateMorphTargets()
  }, [])

  useEffect(() => invalidate(), [shown, invalidate])

  useFrame((state, dt) => {
    const target = shown ? 1 : 0
    if (isSettled(spring.current, target)) spring.current = { value: target, velocity: 0 }
    else {
      spring.current = stepSpring(spring.current, target, 420, 20, dt)
      state.invalidate()
    }
    const p = spring.current.value
    // Top dome sinks into a dimple; the underside does the opposite, like real silicone.
    const t = top.current?.morphTargetInfluences
    if (t) t[0] = p
    const b = bottom.current?.morphTargetInfluences
    if (b) b[0] = 1 - p
  })

  const down = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    onDown(e)
  }

  return (
    <group position={[x, 0, z]}>
      <mesh ref={top} geometry={CAP} material={shown ? materials.dimple : materials.dome} position={[0, THICK, 0]} onPointerDown={down} raycast={CAP_RAYCAST} castShadow receiveShadow />
      <mesh ref={bottom} geometry={CAP} material={shown ? materials.dome : materials.dimple} rotation={[Math.PI, 0, 0]} raycast={NO_RAYCAST} castShadow receiveShadow />
    </group>
  )
}

/** The pop-it in the chosen shape. Switching shape starts a fresh sheet. */
export function PopIt() {
  const chosen = useApp((s) => s.popitVariant)
  // The shape on screen follows the scene transition: the old one slides out first.
  const shown = useScene((s) => s.tr.shown)
  const { toy, part } = parseScene(shown)
  const variant = toy === 'popit' && isPopVariant(part) ? part : chosen
  return <PopItSheet key={variant} layout={POP_LAYOUTS[variant]} />
}

const UP = new THREE.Vector3(0, 1, 0)

function PopItSheet({ layout }: { layout: PopLayout }) {
  const parts = built(layout)
  const [grid, setGrid] = useState<PopGrid>(() => createGrid(layout.rows))
  const gridRef = useRef(grid)
  gridRef.current = grid
  const pointerDown = useRef(false)
  const content = useRef<THREE.Group>(null)
  const lastPoint = useRef<[number, number] | null>(null)
  const plane = useMemo(() => new THREE.Plane(), [])
  const tmpA = useMemo(() => new THREE.Vector3(), [])
  const tmpM = useMemo(() => new THREE.Matrix4(), [])
  const localRay = useMemo(() => new THREE.Ray(), [])
  const flipping = useRef(false)
  const flipSpring = useRef<Spring>({ value: 0, velocity: 0 })
  const flipTarget = useRef(0)
  const lift = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const timer = useRef<number | undefined>(undefined)
  const reduced = useReducedMotion()
  const invalidate = useThree((s) => s.invalidate)
  const markHintSeen = useApp((s) => s.markHintSeen)
  const primaryTick = useLive((s) => s.primaryTick)
  const lastTick = useRef(primaryTick)
  const resetTick = useLive((s) => s.resetTick)
  const lastReset = useRef(resetTick)
  const [resetDelays, setResetDelays] = useState(false)

  // Soft-touch silicone: matte, with a gentle fabric-like sheen and no clearcoat gloss.
  // The sheet and the caps carry baked soft occlusion; the rim and ridges use the plain material.
  // The plate takes its colour bands from one map; each bubble cap is the plain colour of its band.
  const materials = useMemo(() => {
    const colorMap = makeColorMap(layout)
    const sheetAo = makeSheetAo(layout)
    const domeAo = makeCapAo(false)
    const dimpleAo = makeCapAo(true)
    const { sheen } = layout
    const caps = new Map<string, { dome: THREE.Material; dimple: THREE.Material }>()
    for (const color of new Set(layout.bubbleColor)) {
      caps.set(color, { dome: makeSilicone({ color, sheen, aoMap: domeAo }), dimple: makeSilicone({ color, sheen, aoMap: dimpleAo }) })
    }
    return {
      plain: makeSilicone({ color: '#fff', sheen, map: colorMap }),
      sheet: makeSilicone({ color: '#fff', sheen, map: colorMap, aoMap: sheetAo }),
      caps,
      textures: [colorMap, sheetAo, domeAo, dimpleAo],
    }
  }, [layout])
  useEffect(
    () => () => {
      materials.plain.dispose()
      materials.sheet.dispose()
      for (const c of materials.caps.values()) {
        c.dome.dispose()
        c.dimple.dispose()
      }
      materials.textures.forEach((t) => t.dispose())
    },
    [materials],
  )
  const material = materials.plain

  const finishFlip = useCallback(() => {
    flipTarget.current = 0
    lastPoint.current = null
    const next = flip(gridRef.current)
    gridRef.current = next
    setGrid(next)
    invalidate()
  }, [invalidate])

  // Reset the pose in the same commit that swaps the grid, so no frame shows the old grid unrotated.
  const seenSide = useRef(grid.side)
  useLayoutEffect(() => {
    if (seenSide.current === grid.side) return
    seenSide.current = grid.side
    if (spin.current) spin.current.rotation.z = 0
    if (lift.current) lift.current.position.y = 0
    flipSpring.current = { value: 0, velocity: 0 }
    flipping.current = false
    invalidate()
  }, [grid.side, invalidate])

  const startFlip = useCallback(() => {
    flipping.current = true
    timer.current = window.setTimeout(() => {
      play('flip')
      if (reduced) finishFlip()
      else {
        flipTarget.current = Math.PI
        invalidate()
      }
    }, FLIP_DELAY_MS)
  }, [reduced, finishFlip, invalidate])

  const doPop = useCallback(
    (i: number) => {
      if (flipping.current) return
      const g = gridRef.current
      const next = pop(g, i)
      if (next === g) return
      gridRef.current = next
      setGrid(next)
      playAny(['pop-1', 'pop-2', 'pop-3', 'pop-4', 'pop-5', 'pop-6'])
      markHintSeen('popit')
      if (allPopped(next)) startFlip()
    },
    [markHintSeen, startFlip],
  )

  useEffect(() => {
    const up = () => {
      pointerDown.current = false
      lastPoint.current = null
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    doPop(nextUnpopped(gridRef.current))
  }, [primaryTick, doPop])

  useEffect(() => {
    if (resetTick === lastReset.current) return
    lastReset.current = resetTick
    const g = gridRef.current
    if (flipping.current || !g.popped.some(Boolean)) return
    lastPoint.current = null
    const next = createGrid(g.rows, g.side)
    gridRef.current = next
    setResetDelays(!reduced)
    setGrid(next)
    play('flip', 0.5)
    invalidate()
  }, [resetTick, reduced, invalidate])

  // Let the footer button know what it can do.
  const poppedCount = grid.popped.filter(Boolean).length
  const setPopState = useLive((s) => s.setPopState)
  useEffect(() => {
    setPopState(poppedCount, flipping.current)
  }, [poppedCount, setPopState])
  useEffect(() => () => useLive.getState().setPopState(0, false), [])

  useFrame((state, dt) => {
    if (flipTarget.current === 0) return
    flipSpring.current = stepSpring(flipSpring.current, flipTarget.current, 60, 11, dt)
    const v = flipSpring.current.value
    if (spin.current) spin.current.rotation.z = v
    if (lift.current) lift.current.position.y = Math.sin(Math.min(Math.max(v / Math.PI, 0), 1) * Math.PI) * 0.8
    if (isSettled(flipSpring.current, flipTarget.current, 0.01)) finishFlip()
    else state.invalidate()
  })

  const recordPoint = (e: ThreeEvent<PointerEvent>) => {
    if (!content.current) return
    const p = content.current.worldToLocal(tmpA.copy(e.point))
    lastPoint.current = [p.x, p.z]
  }

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const c = content.current
    if (!c || !pointerDown.current || flipping.current) return
    // The sheet's top face, in the sheet's own (scaled, maybe mirrored) space.
    localRay.copy(e.ray).applyMatrix4(tmpM.copy(c.matrixWorld).invert())
    plane.set(UP, -THICK)
    const p = localRay.intersectPlane(plane, tmpA)
    if (!p) return
    // After the pointer leaves and comes back mid-drag, resume from where it re-entered.
    const last = lastPoint.current ?? [p.x, p.z]
    for (const i of bubblesAlongPath(layout.bubbles, last[0], last[1], p.x, p.z, SPACING / 4, HIT_RADIUS)) doPop(i)
    lastPoint.current = [p.x, p.z]
  }

  // The raised rim reaches RIM_H below the sheet, so the whole toy is lifted by that much to rest
  // its rim on the floor rather than sink into it. Each shape is drawn at its own scale so all of
  // them fit the same framing.
  return (
    <group position={[0, RIM_H * layout.scale, 0]} scale={layout.scale}>
      <group
        ref={lift}
        onPointerDown={(e) => {
          pointerDown.current = true
          popGrab.active = true
          recordPoint(e)
        }}
        onPointerMove={onMove}
        onPointerLeave={(e) => {
          // R3F sends a leave whenever the hit face changes, even inside the toy. Only a real
          // exit (no part of the toy under the pointer any more) breaks the sweep.
          const toy = lift.current
          const stillOver = e.intersections.some((hit) => {
            for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o === toy) return true
            return false
          })
          if (!stillOver) lastPoint.current = null
        }}
      >
        <group position={[0, THICK / 2, 0]}>
          <group ref={spin}>
            {/* The flip turns the sheet over side to side, so its far side is its mirror image. */}
            <group ref={content} position={[0, -THICK / 2, 0]} scale={[grid.side === 1 ? -1 : 1, 1, 1]}>
              <mesh geometry={parts.sheet} material={materials.sheet} raycast={parts.sheetRaycast} castShadow receiveShadow />
              <mesh geometry={parts.rim} material={material} raycast={NO_RAYCAST} castShadow receiveShadow />
              {parts.ridges.map(({ key, geo }) => (
                <group key={key}>
                  <mesh geometry={geo} material={material} position={[0, THICK, 0]} raycast={NO_RAYCAST} castShadow receiveShadow />
                  <mesh geometry={geo} material={material} raycast={NO_RAYCAST} castShadow receiveShadow />
                </group>
              ))}
              {grid.popped.map((popped, i) => {
                const [x, z] = layout.bubbles[i]
                return (
                  <Bubble
                    key={`${grid.side}-${i}`}
                    x={x}
                    z={z}
                    popped={popped}
                    materials={materials.caps.get(layout.bubbleColor[i])!}
                    resetDelay={resetDelays ? 40 + i * 16 : 0}
                    onDown={(e) => {
                      pointerDown.current = true
                      popGrab.active = true
                      recordPoint(e)
                      doPop(i)
                    }}
                  />
                )
              })}
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
