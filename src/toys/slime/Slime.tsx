import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { SLIME, type SlimeParams } from '../../lib/slimeTextures'
import { isSettled, stepSpring, type Spring } from '../../lib/spring'
import { capturePointer, releasePointer } from '../../lib/pointer'
import { play, playAny } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { createSlimeMaterial, createSlimeUniforms, THUMBS, type SlimeUniforms } from './slimeMaterial'
import { createPillowGeometry, PILLOW_HALF_D, PILLOW_HALF_W } from './pillowGeometry'

const POKE_MS = 180
const POKE_KICK = 2.4
const MORPH_S = 0.4
/** A thumb sinks this many times stiffer than the slime springs back. */
const PRESS_STIFFER = 4
/** Time constant of glossy's fading impression, in seconds. */
const LINGER_S = 1.1
/** Distance between the two thumbs of a mouse press, and how far each leans in towards the other. */
const THUMB_GAP = 0.7
const THUMB_LEAN = 0.24
/** Drag sounds: at most one per gap, and only after the thumbs have moved this far. */
const DRAG_SOUND_GAP_MS = 55
const DRAG_SOUND_DIST = 0.07
const EDGE = 0.22
const UP = new THREE.Vector3(0, 1, 0)

type Look = {
  color: THREE.Color
  roughness: number
  clearcoat: number
  clearcoatRoughness: number
  crunch: number
  thumb: number
}

function lookFrom(p: SlimeParams): Look {
  return {
    color: new THREE.Color(p.color),
    roughness: p.roughness,
    clearcoat: p.clearcoat,
    clearcoatRoughness: p.clearcoatRoughness,
    crunch: p.crunch,
    thumb: p.thumb,
  }
}

const zero = (): Spring => ({ value: 0, velocity: 0 })

/** Thumbs reach in from the viewer's side (+z); `lean` tips them in towards each other. */
function setAxis(u: SlimeUniforms, i: number, lean: number) {
  u.uAxis.value[i].set(Math.sin(lean), -Math.cos(lean))
}

type Thumb = {
  /** Pointer holding this thumb down, or null when it is lifted. */
  pointer: number | null
  depth: Spring
  linger: number
  stretch: [Spring, Spring]
  stretchTarget: THREE.Vector2
  /** Where the thumb sits relative to the pointer. */
  offset: THREE.Vector2
}

type Gesture = {
  thumbs: number[]
  start: THREE.Vector3
  plane: THREE.Plane
  t: number
  moved: number
  soundAt: THREE.Vector3
  soundT: number
}

export function Slime() {
  const texture = useApp((s) => s.slimeTexture)
  const markHintSeen = useApp((s) => s.markHintSeen)
  const primaryTick = useLive((s) => s.primaryTick)
  const lowQuality = useLive((s) => s.lowQuality)
  const lastTick = useRef(primaryTick)
  const reduced = useReducedMotion()
  const invalidate = useThree((s) => s.invalidate)
  const mesh = useRef<THREE.Mesh>(null)

  const uniforms = useMemo(() => createSlimeUniforms(), [])
  const material = useMemo(() => createSlimeMaterial(uniforms, SLIME[useApp.getState().slimeTexture]), [uniforms])
  useEffect(() => () => material.dispose(), [material])
  // Low quality only trims the mesh detail.
  const geometry = useMemo(() => (lowQuality ? createPillowGeometry(144, 80) : createPillowGeometry(256, 144)), [lowQuality])
  useEffect(() => () => geometry.dispose(), [geometry])

  const thumbs = useRef<Thumb[]>(
    Array.from({ length: THUMBS }, () => ({
      pointer: null,
      depth: zero(),
      linger: 0,
      stretch: [zero(), zero()],
      stretchTarget: new THREE.Vector2(),
      offset: new THREE.Vector2(),
    })),
  )
  const gestures = useRef(new Map<number, Gesture>())
  // Scratch vectors reused by the pointer handlers, so moves do not allocate.
  const hit = useMemo(() => new THREE.Vector3(), [])
  const local = useMemo(() => new THREE.Vector3(), [])
  const drag = useMemo(() => new THREE.Vector2(), [])
  const slide = useMemo(() => new THREE.Vector2(), [])

  const morph = useRef({ t: 1, from: lookFrom(SLIME[texture]), to: lookFrom(SLIME[texture]) })
  const isFirstLook = useRef(true)

  useEffect(() => {
    if (isFirstLook.current) {
      isFirstLook.current = false
      return
    }
    const now: Look = {
      color: material.color.clone(),
      roughness: material.roughness,
      clearcoat: material.clearcoat,
      clearcoatRoughness: material.clearcoatRoughness,
      crunch: uniforms.uCrunch.value,
      thumb: uniforms.uThumb.value.y,
    }
    morph.current = { t: 0, from: now, to: lookFrom(SLIME[texture]) }
    invalidate()
  }, [texture, material, uniforms, invalidate])

  const params = () => SLIME[useApp.getState().slimeTexture]

  /** Puts thumb i under the pointer (local point), plus its offset and the slide past the stretch limit. */
  const placeThumb = (i: number, at: THREE.Vector3, slide: THREE.Vector2) => {
    const th = thumbs.current[i]
    const x = THREE.MathUtils.clamp(at.x + th.offset.x + slide.x, -PILLOW_HALF_W + EDGE, PILLOW_HALF_W - EDGE)
    const z = THREE.MathUtils.clamp(at.z + th.offset.y + slide.y, -PILLOW_HALF_D + EDGE, PILLOW_HALF_D - EDGE)
    uniforms.uPress.value[i].set(x, z)
  }

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (!mesh.current || gestures.current.has(e.pointerId)) return
    e.stopPropagation()
    let ids: number[]
    if (e.pointerType === 'touch') {
      // Each finger is one thumb, up to two.
      const free = thumbs.current.findIndex((t) => t.pointer === null)
      if (free < 0) return
      ids = [free]
    } else {
      // A mouse press is a pair of thumbs side by side; it takes over any thumbs already down.
      for (const [id, g] of gestures.current) if (g.thumbs.length > 0) gestures.current.delete(id)
      ids = [0, 1]
    }
    capturePointer(e)
    mesh.current.worldToLocal(local.copy(e.point))
    ids.forEach((i, k) => {
      const th = thumbs.current[i]
      th.pointer = e.pointerId
      th.linger = 0
      th.stretchTarget.set(0, 0)
      if (ids.length === 2) {
        const side = k === 0 ? -1 : 1
        th.offset.set((side * THUMB_GAP) / 2, 0)
        setAxis(uniforms, i, -side * THUMB_LEAN)
      } else {
        th.offset.set(0, 0)
        setAxis(uniforms, i, local.x < 0 ? THUMB_LEAN : -THUMB_LEAN)
      }
      placeThumb(i, local, drag.set(0, 0))
    })
    const now = performance.now()
    gestures.current.set(e.pointerId, {
      thumbs: ids,
      start: local.clone(),
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(UP, e.point),
      t: now,
      moved: 0,
      soundAt: e.point.clone(),
      soundT: now,
    })
    markHintSeen('slime')
    playAny(params().sounds.press)
    invalidate()
  }

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const g = gestures.current.get(e.pointerId)
    if (!g || !mesh.current || !e.ray.intersectPlane(g.plane, hit)) return
    const p = params()
    mesh.current.worldToLocal(local.copy(hit))
    drag.set(local.x - g.start.x, local.z - g.start.z)
    const len = drag.length()
    g.moved = Math.max(g.moved, len)
    // The slime stretches with the thumbs up to its limit, then the thumbs slide through it.
    const pulled = len > 1e-6 ? (p.stretchLimit * Math.tanh(len / p.stretchLimit)) / len : 1
    for (const i of g.thumbs) {
      thumbs.current[i].stretchTarget.copy(drag).multiplyScalar(pulled)
      placeThumb(i, g.start, slide.copy(drag).multiplyScalar(1 - pulled))
    }

    // Kneading sounds: the faster the drag, the more often they come.
    const nowMs = performance.now()
    const step = hit.distanceTo(g.soundAt)
    if (p.sounds.drag.length > 0 && nowMs - g.soundT > DRAG_SOUND_GAP_MS && step > DRAG_SOUND_DIST) {
      const speed = step / ((nowMs - g.soundT) / 1000)
      playAny(p.sounds.drag, THREE.MathUtils.clamp(0.4 + speed * 0.12, 0.4, 0.9))
      g.soundT = nowMs
      g.soundAt.copy(hit)
    }
    invalidate()
  }

  /** Shared by pointer up, cancel and lost capture: lifts that pointer's thumbs, and a quick tap becomes a poke. */
  const endPress = (pointerId: number) => {
    const g = gestures.current.get(pointerId)
    if (!g) return
    gestures.current.delete(pointerId)
    const p = params()
    for (const i of g.thumbs) {
      const th = thumbs.current[i]
      if (th.pointer !== pointerId) continue
      th.pointer = null
      th.stretchTarget.set(0, 0)
      th.linger = p.linger * th.depth.value
    }
    const quick = performance.now() - g.t < POKE_MS && g.moved < 0.05
    if (quick) {
      for (const i of g.thumbs) thumbs.current[i].depth.velocity += POKE_KICK
      play('poke')
    } else playAny(p.sounds.release, 0.75)
    invalidate()
  }

  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!gestures.current.has(e.pointerId)) return
    releasePointer(e)
    endPress(e.pointerId)
  }

  const onLostCapture = (e: ThreeEvent<PointerEvent>) => endPress(e.pointerId)

  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    thumbs.current.forEach((th, i) => {
      if (th.pointer !== null) return
      const side = i === 0 ? -1 : 1
      uniforms.uPress.value[i].set((side * THUMB_GAP) / 2, 0)
      setAxis(uniforms, i, -side * THUMB_LEAN)
      th.depth.velocity += POKE_KICK
    })
    play('poke')
    markHintSeen('slime')
    invalidate()
  }, [primaryTick, uniforms, invalidate, markHintSeen])

  useFrame((state, dt) => {
    const p = params()
    let moving = gestures.current.size > 0
    const fade = Math.exp(-Math.min(dt, 0.1) / LINGER_S)

    thumbs.current.forEach((th, i) => {
      const down = th.pointer !== null
      if (!down) th.linger = th.linger * fade < 1e-3 ? 0 : th.linger * fade
      const k = down ? p.stiffness * PRESS_STIFFER : p.stiffness
      const c = down ? p.damping * 2 : p.damping
      th.depth = stepSpring(th.depth, down ? p.maxDepth : th.linger, k, c, dt)
      th.stretch = [
        stepSpring(th.stretch[0], th.stretchTarget.x, p.stiffness, p.damping, dt),
        stepSpring(th.stretch[1], th.stretchTarget.y, p.stiffness, p.damping, dt),
      ]
      uniforms.uDepth.value[i] = th.depth.value
      uniforms.uStretch.value[i].set(th.stretch[0].value, 0, th.stretch[1].value)
      if (
        th.linger > 0 ||
        !isSettled(th.depth, down ? p.maxDepth : 0) ||
        !isSettled(th.stretch[0], th.stretchTarget.x) ||
        !isSettled(th.stretch[1], th.stretchTarget.y)
      )
        moving = true
    })

    const m = morph.current
    if (m.t < 1) {
      // Clamp: in demand mode the first frame after idle carries the whole idle gap.
      const step = Math.min(dt, 0.1)
      m.t = reduced ? 1 : Math.min(1, m.t + step / MORPH_S)
      const k = m.t * m.t * (3 - 2 * m.t)
      const lerp = THREE.MathUtils.lerp
      material.color.copy(m.from.color).lerp(m.to.color, k)
      material.roughness = lerp(m.from.roughness, m.to.roughness, k)
      material.clearcoat = lerp(m.from.clearcoat, m.to.clearcoat, k)
      material.clearcoatRoughness = lerp(m.from.clearcoatRoughness, m.to.clearcoatRoughness, k)
      uniforms.uCrunch.value = lerp(m.from.crunch, m.to.crunch, k)
      const thumb = lerp(m.from.thumb, m.to.thumb, k)
      uniforms.uThumb.value.set(thumb * 1.5, thumb)
      moving = true
    }

    if (moving) state.invalidate()
  })

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={material}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onLostCapture}
    />
  )
}
