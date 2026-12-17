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
import { createSlimeMaterial, createSlimeUniforms, type SlimeUniforms } from './slimeMaterial'

const RADIUS = 1.25
const SQUASH = 0.45
const POKE_MS = 180
const POKE_KICK = 3
const MORPH_S = 0.4
const LIFT = 0.4
const CRUNCH_GAP_MS = 110
const CRUNCH_DIST = 0.08
const UP = new THREE.Vector3(0, 1, 0)

type Look = {
  color: THREE.Color
  roughness: number
  clearcoat: number
  transmission: number
  thickness: number
  crunch: number
  radius: number
}

function lookOf(m: THREE.MeshPhysicalMaterial, u: SlimeUniforms): Look {
  return {
    color: m.color.clone(),
    roughness: m.roughness,
    clearcoat: m.clearcoat,
    transmission: m.transmission,
    thickness: m.thickness,
    crunch: u.uCrunch.value,
    radius: u.uRadius.value,
  }
}

/** Low quality drops the see-through effect (the costliest part) and keeps the rest. */
function lookFrom(p: SlimeParams, lowQuality: boolean): Look {
  return {
    color: new THREE.Color(p.color),
    roughness: p.roughness,
    clearcoat: p.clearcoat,
    transmission: lowQuality ? 0 : p.transmission,
    thickness: p.thickness,
    crunch: p.crunch,
    radius: p.radius,
  }
}

const zero = (): Spring => ({ value: 0, velocity: 0 })

export function Slime() {
  const texture = useApp((s) => s.slimeTexture)
  const markHintSeen = useApp((s) => s.markHintSeen)
  const primaryTick = useLive((s) => s.primaryTick)
  const lastTick = useRef(primaryTick)
  const reduced = useReducedMotion()
  const invalidate = useThree((s) => s.invalidate)
  const mesh = useRef<THREE.Mesh>(null)

  const uniforms = useMemo(() => {
    const u = createSlimeUniforms()
    u.uScale.value.set(1, SQUASH, 1)
    return u
  }, [])
  const material = useMemo(() => createSlimeMaterial(uniforms, SLIME[useApp.getState().slimeTexture]), [uniforms])
  useEffect(() => () => material.dispose(), [material])

  const depth = useRef<Spring>(zero())
  const stretch = useRef<[Spring, Spring, Spring]>([zero(), zero(), zero()])
  const stretchTarget = useRef(new THREE.Vector3())
  const pressing = useRef(false)
  const dragStart = useRef(new THREE.Vector3())
  const dragPlane = useRef(new THREE.Plane())
  const down = useRef({ t: 0, moved: 0 })
  const lastCrunch = useRef({ t: 0, pos: new THREE.Vector3() })
  // Scratch vectors reused by the pointer handlers, so moves do not allocate.
  const hit = useMemo(() => new THREE.Vector3(), [])
  const delta = useMemo(() => new THREE.Vector3(), [])

  const lowQuality = useLive((s) => s.lowQuality)
  const morph = useRef({ t: 1, from: lookOf(material, uniforms), to: lookFrom(SLIME[texture], lowQuality) })
  const isFirstLook = useRef(true)

  useEffect(() => {
    if (isFirstLook.current && !lowQuality) {
      isFirstLook.current = false
      return
    }
    isFirstLook.current = false
    morph.current = { t: 0, from: lookOf(material, uniforms), to: lookFrom(SLIME[texture], lowQuality) }
    invalidate()
  }, [texture, lowQuality, material, uniforms, invalidate])

  const params = () => SLIME[useApp.getState().slimeTexture]

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (!mesh.current) return
    e.stopPropagation()
    capturePointer(e)
    pressing.current = true
    mesh.current.worldToLocal(uniforms.uPress.value.copy(e.point))
    dragStart.current.copy(e.point)
    dragPlane.current.setFromNormalAndCoplanarPoint(UP, e.point)
    const now = performance.now()
    down.current.t = now
    down.current.moved = 0
    lastCrunch.current.t = now
    lastCrunch.current.pos.copy(e.point)
    stretchTarget.current.set(0, 0, 0)
    markHintSeen('slime')
    playAny(params().sounds.press)
    invalidate()
  }

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!pressing.current || !e.ray.intersectPlane(dragPlane.current, hit)) return
    const p = params()
    const d = delta.copy(hit).sub(dragStart.current)
    d.y = 0
    const len = d.length()
    down.current.moved = Math.max(down.current.moved, len)
    if (len > p.stretchLimit) d.multiplyScalar(p.stretchLimit / len)
    d.y = d.length() * LIFT
    stretchTarget.current.set(d.x, d.y / SQUASH, d.z)

    const nowMs = performance.now()
    if (
      p.sounds.drag.length > 0 &&
      nowMs - lastCrunch.current.t > CRUNCH_GAP_MS &&
      hit.distanceTo(lastCrunch.current.pos) > CRUNCH_DIST
    ) {
      playAny(p.sounds.drag, 0.8)
      lastCrunch.current.t = nowMs
      lastCrunch.current.pos.copy(hit)
    }
    invalidate()
  }

  /** Shared by pointer up, cancel and lost capture: springs back, and a quick tap becomes a poke. */
  const endPress = () => {
    pressing.current = false
    stretchTarget.current.set(0, 0, 0)
    const quick = performance.now() - down.current.t < POKE_MS && down.current.moved < 0.05
    if (quick) {
      depth.current.velocity += POKE_KICK
      play('poke')
    } else playAny(params().sounds.release)
    invalidate()
  }

  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!pressing.current) return
    releasePointer(e)
    endPress()
  }

  const onLostCapture = () => {
    if (!pressing.current) return
    endPress()
  }

  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    uniforms.uPress.value.set(0, RADIUS, 0)
    depth.current.velocity += POKE_KICK
    play('poke')
    markHintSeen('slime')
    invalidate()
  }, [primaryTick, uniforms, invalidate, markHintSeen])

  useFrame((state, dt) => {
    const p = params()

    depth.current = stepSpring(depth.current, pressing.current ? p.maxDepth : 0, p.stiffness, p.damping, dt)
    const target = stretchTarget.current
    const [sx, sy, sz] = stretch.current
    stretch.current = [
      stepSpring(sx, target.x, p.stiffness, p.damping, dt),
      stepSpring(sy, target.y, p.stiffness, p.damping, dt),
      stepSpring(sz, target.z, p.stiffness, p.damping, dt),
    ]
    uniforms.uDepth.value = depth.current.value
    uniforms.uStretch.value.set(stretch.current[0].value, stretch.current[1].value, stretch.current[2].value)

    const m = morph.current
    if (m.t < 1) {
      // Clamp: in demand mode the first frame after idle carries the whole idle gap.
      const step = Math.min(dt, 0.1)
      m.t = reduced ? 1 : Math.min(1, m.t + step / MORPH_S)
      const k = m.t * m.t * (3 - 2 * m.t)
      material.color.copy(m.from.color).lerp(m.to.color, k)
      material.roughness = THREE.MathUtils.lerp(m.from.roughness, m.to.roughness, k)
      material.clearcoat = THREE.MathUtils.lerp(m.from.clearcoat, m.to.clearcoat, k)
      material.transmission = THREE.MathUtils.lerp(m.from.transmission, m.to.transmission, k)
      material.thickness = THREE.MathUtils.lerp(m.from.thickness, m.to.thickness, k)
      material.attenuationColor.copy(material.color)
      uniforms.uCrunch.value = THREE.MathUtils.lerp(m.from.crunch, m.to.crunch, k)
      uniforms.uRadius.value = THREE.MathUtils.lerp(m.from.radius, m.to.radius, k)
    }

    const moving =
      pressing.current ||
      m.t < 1 ||
      !isSettled(depth.current, 0) ||
      stretch.current.some((s) => !isSettled(s, 0))
    if (moving) state.invalidate()
  })

  return (
    <mesh
      ref={mesh}
      position={[0, RADIUS * SQUASH, 0]}
      scale={[1, SQUASH, 1]}
      material={material}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onLostCapture}
    >
      <sphereGeometry args={[RADIUS, 128, 64]} />
    </mesh>
  )
}
