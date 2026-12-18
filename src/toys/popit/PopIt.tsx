import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { allPopped, bubblePosition, bubblesAlong, createGrid, flip, nextUnpopped, pop, type PopGrid } from '../../lib/popGrid'
import { isSettled, stepSpring, type Spring } from '../../lib/spring'
import { play, playAny } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { discRaycast } from '../../lib/raycast'

// Round pop-it, laid out like the classic toy: rows of 3, 5, 6, 6, 5, 3.
const LAYOUT = [3, 5, 6, 6, 5, 3] as const
const SPACING = 0.56
const THICK = 0.14
const DOME_R = 0.212
const COLLAR_R = 0.262
const DOME_H = 0.12
const DIP = 0.1
const RING_H = 0.026
const R_IN = 1.8
const R_OUT = 1.95
const RIM_H = 0.075
const RIDGE_R = 0.025
const FLIP_DELAY_MS = 350
const HIT_RADIUS = 0.25
const COLOR = '#d590b2'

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

/** Rounded rim, symmetric about the sheet's mid-plane, so both faces have the raised edge. */
function makeRim(): THREE.BufferGeometry {
  const mid = THICK / 2
  const hh = THICK / 2 + RIM_H
  const cr = (R_OUT - R_IN) / 2 - 0.004
  const yb = mid - hh
  const yt = mid + hh
  const pts: THREE.Vector2[] = [new THREE.Vector2((R_IN + R_OUT) / 2, yb)]
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    const n = 10
    for (let k = 0; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n
      pts.push(new THREE.Vector2(cx + Math.cos(a) * cr, cy + Math.sin(a) * cr))
    }
  }
  // Counter-clockwise in (r, y) so the lathe normals face outwards.
  arc(R_OUT - cr, yb + cr, -Math.PI / 2, 0)
  arc(R_OUT - cr, yt - cr, 0, Math.PI / 2)
  arc(R_IN + cr, yt - cr, Math.PI / 2, Math.PI)
  arc(R_IN + cr, yb + cr, Math.PI, (Math.PI * 3) / 2)
  pts.push(new THREE.Vector2((R_IN + R_OUT) / 2, yb))
  return new THREE.LatheGeometry(pts, 128)
}

/** Flat sheet with a hole under every bubble, spanning y = 0..THICK. */
function makeSheet(): THREE.BufferGeometry {
  const g = createGrid(LAYOUT)
  const shape = new THREE.Shape()
  shape.absarc(0, 0, R_IN + 0.04, 0, Math.PI * 2, false)
  for (let i = 0; i < g.popped.length; i++) {
    const [x, z] = bubblePosition(g, i, SPACING)
    const hole = new THREE.Path()
    hole.absarc(x, -z, COLLAR_R, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: false, curveSegments: CAP_SEGMENTS / 2 })
  geo.rotateX(-Math.PI / 2)
  return geo
}

/** Thin ridges between the rows, edge to edge inside the rim, on both faces. */
function ridgeLines(): { z: number; length: number }[] {
  const out: { z: number; length: number }[] = []
  for (let k = 1; k < LAYOUT.length; k++) {
    const z = (k - LAYOUT.length / 2) * SPACING
    out.push({ z, length: 2 * Math.sqrt(R_IN * R_IN - z * z) })
  }
  return out
}

const SHEET_EXTENT = R_IN + 0.04

/*
  Pointer hits test flat discs instead of every triangle (the caps alone are tens of thousands,
  with morph targets): a bubble at its collar, the whole toy at its top face. Purely decorative
  parts are not tested at all.
*/
const CAP_RAYCAST = discRaycast(0, COLLAR_R)
const SHEET_RAYCAST = discRaycast(THICK, R_OUT)
const NO_RAYCAST = () => null

function makeSilicone(aoMap?: THREE.Texture): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: COLOR,
    roughness: 0.6,
    sheen: 0.35,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#ffe4ef'),
    aoMap: aoMap ?? null,
    aoMapIntensity: 0.85,
  })
}

/**
 * Baked soft occlusion for the flat sheet: a gentle falloff around every collar, along both
 * sides of each ridge and inside the rim. The extruded sheet's UVs are its shape coordinates,
 * so the canvas is drawn straight in (x, z).
 */
function makeSheetAo(): THREE.Texture {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const tex = new THREE.CanvasTexture(canvas)
  tex.repeat.set(1 / (2 * SHEET_EXTENT), 1 / (2 * SHEET_EXTENT))
  tex.offset.set(0.5, 0.5)
  if (!ctx) return tex
  const px = size / (2 * SHEET_EXTENT)
  const X = (x: number) => (x + SHEET_EXTENT) * px
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size, size)
  ctx.globalCompositeOperation = 'multiply'
  const g = createGrid(LAYOUT)
  for (let i = 0; i < g.popped.length; i++) {
    const [x, z] = bubblePosition(g, i, SPACING)
    const grad = ctx.createRadialGradient(X(x), X(z), COLLAR_R * px, X(x), X(z), (COLLAR_R + 0.09) * px)
    grad.addColorStop(0, '#8a8a8a')
    grad.addColorStop(0.35, '#cfcfcf')
    grad.addColorStop(1, '#fff')
    ctx.fillStyle = grad
    ctx.fillRect(X(x - COLLAR_R - 0.1), X(z - COLLAR_R - 0.1), (COLLAR_R + 0.1) * 2 * px, (COLLAR_R + 0.1) * 2 * px)
  }
  for (const { z } of ridgeLines()) {
    const w = 0.07
    const grad = ctx.createLinearGradient(0, X(z - w), 0, X(z + w))
    grad.addColorStop(0, '#fff')
    grad.addColorStop(0.5, '#9a9a9a')
    grad.addColorStop(1, '#fff')
    ctx.fillStyle = grad
    ctx.fillRect(0, X(z - w), size, 2 * w * px)
  }
  const rim = ctx.createRadialGradient(X(0), X(0), (R_IN - 0.12) * px, X(0), X(0), R_IN * px)
  rim.addColorStop(0, '#fff')
  rim.addColorStop(1, '#808080')
  ctx.fillStyle = rim
  ctx.fillRect(0, 0, size, size)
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
const RIM = makeRim()
const SHEET = makeSheet()
const RIDGES = ridgeLines().map(({ z, length }) => {
  const geo = new THREE.CapsuleGeometry(RIDGE_R, length, 6, 12)
  geo.rotateZ(Math.PI / 2)
  return { z, geo }
})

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

export function PopIt() {
  const [grid, setGrid] = useState<PopGrid>(() => createGrid(LAYOUT))
  const gridRef = useRef(grid)
  gridRef.current = grid
  const pointerDown = useRef(false)
  const content = useRef<THREE.Group>(null)
  const lastPoint = useRef<[number, number] | null>(null)
  const plane = useMemo(() => new THREE.Plane(), [])
  const tmpA = useMemo(() => new THREE.Vector3(), [])
  const tmpB = useMemo(() => new THREE.Vector3(), [])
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
  const materials = useMemo(() => {
    const sheetAo = makeSheetAo()
    const domeAo = makeCapAo(false)
    const dimpleAo = makeCapAo(true)
    return {
      plain: makeSilicone(),
      sheet: makeSilicone(sheetAo),
      caps: { dome: makeSilicone(domeAo), dimple: makeSilicone(dimpleAo) },
      textures: [sheetAo, domeAo, dimpleAo],
    }
  }, [])
  useEffect(
    () => () => {
      materials.plain.dispose()
      materials.sheet.dispose()
      materials.caps.dome.dispose()
      materials.caps.dimple.dispose()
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
    if (spin.current) spin.current.rotation.x = 0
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
    if (spin.current) spin.current.rotation.x = v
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
    c.getWorldPosition(tmpA)
    plane.setFromNormalAndCoplanarPoint(tmpB.set(0, 1, 0), tmpA.setY(tmpA.y + THICK))
    if (!e.ray.intersectPlane(plane, tmpA)) return
    const p = c.worldToLocal(tmpA)
    // After the pointer leaves and comes back mid-drag, resume from where it re-entered.
    const last = lastPoint.current ?? [p.x, p.z]
    for (const i of bubblesAlong(gridRef.current, last[0], last[1], p.x, p.z, SPACING, HIT_RADIUS)) doPop(i)
    lastPoint.current = [p.x, p.z]
  }

  // The raised rim reaches RIM_H below the sheet, so the whole toy is lifted by that much to rest
  // its rim on the floor rather than sink into it.
  return (
    <group position={[0, RIM_H, 0]}>
      <group
        ref={lift}
        onPointerDown={(e) => {
          pointerDown.current = true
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
            <group ref={content} position={[0, -THICK / 2, 0]}>
              <mesh geometry={SHEET} material={materials.sheet} raycast={SHEET_RAYCAST} castShadow receiveShadow />
              <mesh geometry={RIM} material={material} raycast={NO_RAYCAST} castShadow receiveShadow />
              {RIDGES.map(({ z, geo }) => (
                <group key={z} position={[0, 0, z]}>
                  <mesh geometry={geo} material={material} position={[0, THICK, 0]} raycast={NO_RAYCAST} castShadow receiveShadow />
                  <mesh geometry={geo} material={material} raycast={NO_RAYCAST} castShadow receiveShadow />
                </group>
              ))}
              {grid.popped.map((popped, i) => {
                const [x, z] = bubblePosition(grid, i, SPACING)
                return (
                  <Bubble
                    key={`${grid.side}-${i}`}
                    x={x}
                    z={z}
                    popped={popped}
                    materials={materials.caps}
                    resetDelay={resetDelays ? 40 + i * 16 : 0}
                    onDown={(e) => {
                      pointerDown.current = true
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
