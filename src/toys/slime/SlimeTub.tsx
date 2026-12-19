import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { SLIME, type SlimeParams, type SlimeTexture } from '../../lib/slimeTextures'
import { createJellyField, relaxStep, stampFinger, surfaceAt, syncShown } from '../../lib/jellyField'
import { approach, dragLoopTarget, popChance } from '../../lib/dragSound'
import { capturePointer, releasePointer } from '../../lib/pointer'
import { play, playAny, setLoop } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import {
  createBubbleMaterial,
  createFieldTexture,
  createFloorMaterial,
  createSlimeMaterial,
  createSlimeUniforms,
  createTubMaterial,
} from './slimeMaterial'
import { foldToppings, Toppings, useToppingPointer } from './Toppings'
import { foldJelly } from '../../lib/slimeFold'
import { FoamBeads } from './FoamBeads'
import { Sparkles } from './Sparkles'
import { createJellyGeometry, createTubFloorGeometry, createTubGeometry, intersectJellyRest, JELLY_R, jellyRestAt, TUB_FLOOR, TUB_H } from './tubGeometry'

const POKE_MS = 180
/** Up to two fingers at once. */
const MAX_FINGERS = 2
/** Heightfield resolution. */
const FIELD_N = 128
/**
 * Heavy, viscous jelly: folds slump to no steeper than this (rise over run), are smoothed a little
 * every stamp, and never pile up past just below the rim (a little above rest in the domed middle).
 * Over the band inside the wall they ease out to rest, so the jelly meets the wall cleanly; the band
 * is wide enough that easing out is gentler than the slope limit.
 */
const FOLD_MAX_SLOPE = 1
const FOLD_SMOOTH = 0.15
const FOLD_CAP_BELOW_RIM = 0.03
const FOLD_MIN_HEADROOM = 0.08
const WALL_MARGIN = 0.24
/** Dent and trough walls slump to no steeper than this, so a drag leaves a rounded trough, not a cliff. */
const DENT_MAX_SLOPE = 1.1
/** A press starts this deep, then sinks towards the texture's full depth while held. */
const START_DEPTH = 0.16
/** A dent's walls curve up to just above the rest surface at the fingertip's edge. */
const DENT_LIP = 0.02
/** A finger held still is only stamped again once it has sunk this much deeper (world units). */
const HELD_MIN_SINK = 0.002
/** Keyboard poke: how deep the dent at the centre goes. */
const KEY_POKE_DEPTH = 0.3
/** A fold is heard every this far of dragging (world units), give or take. */
const FOLD_EVERY = 0.45
/** How wide the sounds spread left and right across the tub. */
const PAN = 0.6
/** Relaxing: shapes hold still for a moment after the last touch, then slowly smooth back over ~20 s, a few steps a second. */
const RELAX_DELAY_MS = 1500
const RELAX_TICK_MS = 250
const RELAX_SMOOTH = 0.35
const RELAX_DECAY = 0.03
/** Low quality: clear jelly becomes an opaque-ish, deeper aqua. */
const LOW_QUALITY_TINT = new THREE.Color('#6cc8d8')
const UP = new THREE.Vector3(0, 1, 0)
/** Where the toppings step's finish twinkles: just over the slime. */
const TUB_GLINTS: [number, number, number][] = [[0, TUB_H - 0.06, 0]]

const _inv = new THREE.Matrix4()
const _ray = new THREE.Ray()
/**
 * Pointer hits on the jelly, worked out against its rest shape directly instead of testing every
 * triangle of the dense mesh (which cost milliseconds per pointer event). Same answer: the mesh
 * is the rest shape, and the shader does the deforming.
 */
function raycastJelly(this: THREE.Mesh, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) {
  _inv.copy(this.matrixWorld).invert()
  _ray.copy(raycaster.ray).applyMatrix4(_inv)
  const { origin: o, direction: d } = _ray
  const t = intersectJellyRest(o.x, o.y, o.z, d.x, d.y, d.z)
  if (t === null) return
  const point = _ray.at(t, new THREE.Vector3()).applyMatrix4(this.matrixWorld)
  const distance = raycaster.ray.origin.distanceTo(point)
  if (distance < raycaster.near || distance > raycaster.far) return
  intersects.push({ distance, point, object: this })
}

type Finger = {
  x: number
  z: number
  dirX: number
  dirZ: number
  plane: THREE.Plane
  /** When the press started (ms). */
  t: number
  moved: number
  /** How deep the finger had sunk at its last stamp. */
  sunk: number
  /** Dragged since the last fold sound, and how far until the next. */
  folded: number
  nextFold: number
}

/** A few tiny air bubbles suspended low in the jelly: [x, y, z, radius]. */
const BUBBLES: [number, number, number, number][] = [
  [-0.9, 0.2, 0.55, 0.035],
  [-0.78, 0.27, 0.62, 0.016],
  [0.55, 0.16, 0.95, 0.028],
  [1.05, 0.3, -0.35, 0.022],
  [1.12, 0.22, -0.25, 0.012],
  [-0.35, 0.14, -1.05, 0.03],
  [0.2, 0.26, -0.6, 0.014],
  [-1.25, 0.18, -0.4, 0.02],
  [0.95, 0.12, 0.6, 0.018],
  [-0.15, 0.31, 1.25, 0.022],
  [1.35, 0.17, 0.35, 0.026],
  [-0.6, 0.12, 1.2, 0.013],
]

/*
  Steps 3 and 4: the clear tub of the chosen base. During the toppings step a tap adds the chosen
  topping where it lands; on the play step the jelly is pressed and pulled. Toppings ride the
  surface either way.
*/
export function SlimeTub({ texture, mode }: { texture: SlimeTexture; mode: 'toppings' | 'play' }) {
  const markHintSeen = useApp((s) => s.markHintSeen)
  const primaryTick = useLive((s) => s.primaryTick)
  const lowQuality = useLive((s) => s.lowQuality)
  const lastTick = useRef(primaryTick)
  const reduced = useReducedMotion()
  const invalidate = useThree((s) => s.invalidate)
  const mesh = useRef<THREE.Mesh>(null)
  /** Goes up whenever the heightfield changes, so the toppings riding it know to follow. */
  const fieldVersion = useRef(0)
  const modeRef = useRef(mode)
  modeRef.current = mode
  const topping = useToppingPointer()
  /** The pointer pouring a drizzle in the toppings step, tracked on a level plane at the surface. */
  const pouring = useRef<null | { id: number; plane: THREE.Plane }>(null)

  const field = useMemo(
    () =>
      createJellyField({
        n: FIELD_N,
        half: JELLY_R,
        radius: JELLY_R,
        floor: TUB_FLOOR + 0.04,
        restAt: jellyRestAt,
        maxSlope: FOLD_MAX_SLOPE,
        smooth: FOLD_SMOOTH,
        capAt: (x, z) => Math.max(TUB_H - FOLD_CAP_BELOW_RIM, jellyRestAt(x, z) + FOLD_MIN_HEADROOM),
        wallMargin: WALL_MARGIN,
        dentSlope: DENT_MAX_SLOPE,
      }),
    [],
  )
  const fieldTexture = useMemo(() => createFieldTexture(field), [field])
  useEffect(() => () => fieldTexture.dispose(), [fieldTexture])
  const uniforms = useMemo(() => createSlimeUniforms(field, fieldTexture), [field, fieldTexture])
  const material = useMemo(() => createSlimeMaterial(uniforms, SLIME[texture]), [uniforms, texture])
  useEffect(() => () => material.dispose(), [material])
  const tubMaterial = useMemo(() => createTubMaterial(), [])
  const bubbleMaterial = useMemo(() => createBubbleMaterial(), [])
  const floorMaterial = useMemo(() => createFloorMaterial(), [])
  useEffect(
    () => () => {
      tubMaterial.dispose()
      bubbleMaterial.dispose()
      floorMaterial.dispose()
    },
    [tubMaterial, bubbleMaterial, floorMaterial],
  )
  // Low quality trims the mesh detail and drops the see-through.
  const geometry = useMemo(() => createJellyGeometry(lowQuality ? 96 : 176), [lowQuality])
  useEffect(() => () => geometry.dispose(), [geometry])
  const tubGeometry = useMemo(() => createTubGeometry(lowQuality ? 64 : 112), [lowQuality])
  useEffect(() => () => tubGeometry.dispose(), [tubGeometry])
  const floorGeometry = useMemo(() => createTubFloorGeometry(lowQuality ? 48 : 96), [lowQuality])
  useEffect(() => () => floorGeometry.dispose(), [floorGeometry])
  const bubbleGeometry = useMemo(() => new THREE.SphereGeometry(1, 12, 8), [])
  useEffect(() => () => bubbleGeometry.dispose(), [bubbleGeometry])

  const fingers = useRef(new Map<number, Finger>())
  // Scratch vectors reused by the pointer handlers, so moves do not allocate.
  const hit = useMemo(() => new THREE.Vector3(), [])
  const local = useMemo(() => new THREE.Vector3(), [])
  const lastTouch = useRef(0)
  /** The drag sound: distance carved since the last frame, the smoothed finger speed and the loop's loudness. */
  const drag = useRef({ dist: 0, speed: 0, volume: 0 })
  /** The field version last uploaded to the shader. */
  const shownUploaded = useRef(-1)
  const relaxTimer = useRef<number | null>(null)

  // Low quality drops the see-through: the clear jelly turns a deeper, opaque-ish aqua.
  useEffect(() => {
    const p = SLIME[texture]
    material.color.set(p.color)
    material.transmission = lowQuality ? 0 : p.transmission
    if (lowQuality) material.color.lerp(LOW_QUALITY_TINT, p.transmission * 0.6)
    invalidate()
  }, [material, texture, lowQuality, invalidate])

  const params = () => SLIME[texture]

  /** Keeps a finger inside the tub. */
  const clampToTub = (v: THREE.Vector3, r: number) => {
    const max = JELLY_R - r * 0.5
    const d = Math.hypot(v.x, v.z)
    if (d > max) v.multiplyScalar(max / d)
  }

  /** How deep a finger held for `heldMs` has sunk below the rest surface. */
  const depthAfter = (p: SlimeParams, heldMs: number) =>
    START_DEPTH + (p.maxDepth - START_DEPTH) * (1 - Math.exp(-heldMs / 1000 / p.sinkTime))

  const press = (f: Finger, x: number, z: number, nowMs: number) => {
    const p = params()
    f.sunk = depthAfter(p, nowMs - f.t)
    stampFinger(field, {
      x,
      z,
      r: p.finger,
      tipY: jellyRestAt(x, z) - f.sunk,
      topY: jellyRestAt(x, z) + DENT_LIP,
      dirX: f.dirX,
      dirZ: f.dirZ,
      ahead: p.ahead,
    })
  }

  const fieldChanged = () => {
    fieldVersion.current++
    lastTouch.current = performance.now()
    startRelaxing()
    invalidate()
  }

  /** Very slow relaxing in short, sparse steps; stops (and stops rendering) once back at rest. */
  const startRelaxing = () => {
    if (reduced || relaxTimer.current !== null) return
    relaxTimer.current = window.setInterval(() => {
      if (fingers.current.size > 0 || performance.now() - lastTouch.current < RELAX_DELAY_MS) return
      const left = relaxStep(field, RELAX_SMOOTH, RELAX_DECAY)
      fieldVersion.current++
      invalidate()
      if (left === 0 && relaxTimer.current !== null) {
        window.clearInterval(relaxTimer.current)
        relaxTimer.current = null
      }
    }, RELAX_TICK_MS)
  }

  useEffect(() => {
    if (reduced && relaxTimer.current !== null) {
      window.clearInterval(relaxTimer.current)
      relaxTimer.current = null
    }
    return () => {
      if (relaxTimer.current !== null) window.clearInterval(relaxTimer.current)
      relaxTimer.current = null
    }
  }, [reduced])

  // Leaving the tub silences the drag loop.
  useEffect(() => () => setLoop(SLIME[texture].sounds.drag, 0), [texture])

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (!mesh.current) return
    if (modeRef.current === 'toppings') {
      e.stopPropagation()
      mesh.current.worldToLocal(local.copy(e.point))
      if (pouring.current === null && topping.down(local.x, local.z)) {
        const surface = mesh.current.localToWorld(hit.set(local.x, surfaceAt(field, local.x, local.z), local.z))
        pouring.current = { id: e.pointerId, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(UP, surface) }
        capturePointer(e)
      }
      return
    }
    if (fingers.current.has(e.pointerId) || fingers.current.size >= MAX_FINGERS) return
    e.stopPropagation()
    capturePointer(e)
    mesh.current.worldToLocal(local.copy(e.point))
    clampToTub(local, params().finger)
    const now = performance.now()
    // Drags are tracked on a level plane at the jelly's surface, so the finger keeps carving as it sinks.
    const surface = mesh.current.localToWorld(hit.set(local.x, surfaceAt(field, local.x, local.z), local.z))
    const f: Finger = {
      x: local.x,
      z: local.z,
      dirX: 0,
      dirZ: 0,
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(UP, surface),
      t: now,
      moved: 0,
      sunk: 0,
      folded: 0,
      nextFold: FOLD_EVERY * (0.4 + Math.random() * 0.4),
    }
    fingers.current.set(e.pointerId, f)
    press(f, f.x, f.z, now)
    fieldChanged()
    markHintSeen('slime')
    // A gentle press: soft, a little different each time, from where it was pressed.
    playAny(params().sounds.press, 0.5, (f.x / JELLY_R) * PAN, 0.92 + Math.random() * 0.14)
  }

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const pour = pouring.current
    if (pour && pour.id === e.pointerId && mesh.current && e.ray.intersectPlane(pour.plane, hit)) {
      mesh.current.worldToLocal(local.copy(hit))
      topping.move(local.x, local.z)
      return
    }
    const f = fingers.current.get(e.pointerId)
    if (!f || !mesh.current || !e.ray.intersectPlane(f.plane, hit)) return
    const p = params()
    mesh.current.worldToLocal(local.copy(hit))
    clampToTub(local, p.finger)
    const dx = local.x - f.x
    const dz = local.z - f.z
    const dist = Math.hypot(dx, dz)
    if (dist < 1e-4) return
    f.dirX = dx / dist
    f.dirZ = dz / dist
    // A drag folds: the jelly under the fingertip is carried along with it, rolling a lip up ahead
    // and stretching thin behind, and the toppings go with it (carried, tucked under, smeared).
    foldJelly(field, f.x, f.z, dx, dz, p.finger)
    foldToppings(field, f.x, f.z, dx, dz, p.finger)
    f.x = local.x
    f.z = local.z
    f.moved += dist
    // The fingertip stays pressed in where it now is.
    press(f, f.x, f.z, performance.now())
    // Now and then the lip rolls over on itself: a soft fold sound.
    f.folded += dist
    if (f.folded >= f.nextFold) {
      f.folded = 0
      f.nextFold = FOLD_EVERY * (0.7 + Math.random() * 0.6)
      playAny(p.sounds.fold, 0.32 + Math.random() * 0.14, (f.x / JELLY_R) * PAN, 0.9 + Math.random() * 0.2)
    }
    // The drag loop follows how far the fingers carve each frame (see useFrame).
    drag.current.dist += dist
    fieldChanged()
  }

  /** Shared by pointer up, cancel and lost capture: lifts that finger, and a quick tap becomes a poke. */
  const endPress = (pointerId: number) => {
    const f = fingers.current.get(pointerId)
    if (!f) return
    fingers.current.delete(pointerId)
    lastTouch.current = performance.now()
    const quick = performance.now() - f.t < POKE_MS && f.moved < 0.05
    const pan = (f.x / JELLY_R) * PAN
    if (quick) play('poke', 0.6, pan, 0.94 + Math.random() * 0.12)
    else playAny(params().sounds.release, 0.42, pan, 0.92 + Math.random() * 0.16)
    invalidate()
  }

  /** Lifting the pointer that pours a drizzle ends the stream. */
  const endPour = (pointerId: number) => {
    if (pouring.current?.id !== pointerId) return false
    pouring.current = null
    topping.up()
    return true
  }

  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (pouring.current?.id === e.pointerId) {
      releasePointer(e)
      endPour(e.pointerId)
      return
    }
    if (!fingers.current.has(e.pointerId)) return
    releasePointer(e)
    endPress(e.pointerId)
  }

  const onLostCapture = (e: ThreeEvent<PointerEvent>) => {
    if (!endPour(e.pointerId)) endPress(e.pointerId)
  }

  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    if (modeRef.current === 'toppings') {
      // Space adds the current topping somewhere near the middle.
      const a = Math.random() * Math.PI * 2
      const r = Math.random() * 0.9
      // (The drizzle needs a hold; space pours a short one.)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (topping.down(x, z)) {
        topping.move(x + 0.4, z + 0.2)
        window.setTimeout(() => topping.up(), 500)
      }
      return
    }
    const p = params()
    const top = jellyRestAt(0, 0)
    stampFinger(field, { x: 0, z: 0, r: p.finger, tipY: top - Math.min(KEY_POKE_DEPTH, p.maxDepth), topY: top + DENT_LIP })
    fieldChanged()
    play('poke')
    markHintSeen('slime')
  }, [primaryTick])

  useFrame((state, dt) => {
    let moving = false

    // Held fingers keep sinking deeper: stamped again once they have sunk a little further, so a
    // finger resting still does not redo the whole fold settling every frame for nothing.
    if (fingers.current.size > 0) {
      const now = performance.now()
      const p = params()
      for (const f of fingers.current.values()) {
        // Still sinking: keep frames coming. Fully sunk: nothing changes until it moves.
        if (p.maxDepth - f.sunk > HELD_MIN_SINK) moving = true
        if (depthAfter(p, now - f.t) - f.sunk < HELD_MIN_SINK) continue
        press(f, f.x, f.z, now)
        fieldVersion.current++
      }
      lastTouch.current = now
    }

    // The drawn surface is a soft blur of the field, worked out at most once a frame.
    if (shownUploaded.current !== field.version) {
      syncShown(field)
      fieldTexture.needsUpdate = true
      shownUploaded.current = field.version
    }

    // One continuous wet drag sound: loudness and rate follow the fingers' speed, easing out when
    // they stop, with an air-bubble pop now and then.
    const d = drag.current
    const step = THREE.MathUtils.clamp(dt, 1 / 240, 0.1)
    const instant = d.dist / step
    d.dist = 0
    d.speed += (instant - d.speed) * (1 - Math.exp(-step / 0.05))
    if (fingers.current.size === 0) d.speed = Math.min(d.speed, instant)
    const sounds = params().sounds
    const target = dragLoopTarget(d.speed, sounds.voice)
    d.volume = approach(d.volume, target.volume, step)
    setLoop(sounds.drag, d.volume, target.rate)
    // Sparse one-shots on top (bubble pops, squelches, crackles), each a little different and placed
    // round the fingers.
    if (sounds.pops.length > 0 && Math.random() < popChance(d.speed, step, sounds.voice)) {
      let x = 0
      for (const f of fingers.current.values()) x = f.x
      playAny(sounds.pops, 0.16 + Math.random() * 0.14, (x / JELLY_R) * PAN + (Math.random() - 0.5) * 0.3, 0.88 + Math.random() * 0.24)
    }
    if (d.volume > 0) moving = true

    if (moving) state.invalidate()
  })

  return (
    <group>
      <mesh
        ref={mesh}
        geometry={geometry}
        material={material}
        raycast={raycastJelly}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onLostPointerCapture={onLostCapture}
      />
      {BUBBLES.map(([x, y, z, r], i) => (
        <mesh
          key={i}
          geometry={bubbleGeometry}
          material={bubbleMaterial}
          position={[x, TUB_FLOOR + y, z]}
          scale={r}
          raycast={() => null}
        />
      ))}
      {texture === 'crunchy' && <FoamBeads field={field} fieldVersion={fieldVersion} radius={JELLY_R - 0.06} />}
      <Toppings field={field} fieldVersion={fieldVersion} />
      <Sparkles step="toppings" spots={TUB_GLINTS} spread={JELLY_R * 0.75} height={0.18} count={22} size={0.045} />
      <mesh geometry={floorGeometry} material={floorMaterial} raycast={() => null} />
      <mesh geometry={tubGeometry} material={tubMaterial} raycast={() => null} />
    </group>
  )
}
