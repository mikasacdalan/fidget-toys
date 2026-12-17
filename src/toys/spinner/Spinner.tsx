import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { angleDelta, clampOmega, flickOmega, omegaToRpm, stepSpin, type AngleSample } from '../../lib/spinnerPhysics'
import { capturePointer, releasePointer } from '../../lib/pointer'
import { updateSpinLoop, stopSpinLoop } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'

import {
  BODY_GEOMETRY,
  CAP_GEOMETRY,
  FACE_GEOMETRY,
  GROOVE_GEOMETRY,
  HEIGHT,
  LOBE_ANGLES,
  LOBE_DIST,
  LOBE_RADIUS,
} from './spinnerGeometry'

const TOP_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HEIGHT)
const KEY_BOOST = 15

// Soft-touch black rubber: matte, with a faint sheen so the rounded edges catch soft light.
const BODY_MATERIAL = new THREE.MeshPhysicalMaterial({ color: '#232325', roughness: 0.76, metalness: 0, sheen: 0.4, sheenRoughness: 0.6, sheenColor: '#a4a4ab' })
const CAP_MATERIAL = new THREE.MeshPhysicalMaterial({ color: '#232325', roughness: 0.68, metalness: 0, sheen: 0.4, sheenRoughness: 0.6, sheenColor: '#a4a4ab' })
const GROOVE_MATERIAL = new THREE.MeshStandardMaterial({ color: '#121214', roughness: 0.95, metalness: 0 })

// Radial alpha falloff (alphaMap reads greyscale) for the trail disc: strongest mid-radius, fading to fully transparent at the rim.
function makeTrailTexture() {
  if (typeof document === 'undefined') return null
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgb(140,140,140)')
  g.addColorStop(0.55, 'rgb(255,255,255)')
  g.addColorStop(0.8, 'rgb(150,150,150)')
  g.addColorStop(1, 'rgb(0,0,0)')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}
const TRAIL_TEXTURE = makeTrailTexture()

const now = () => performance.now() / 1000

export function Spinner() {
  const group = useRef<THREE.Group>(null)
  const trail = useRef<THREE.MeshBasicMaterial>(null)
  const omega = useRef(0)
  const dragging = useRef(false)
  const samples = useRef<AngleSample[]>([])
  const lastRpm = useRef(-1)
  const hit = useMemo(() => new THREE.Vector3(), [])
  const invalidate = useThree((s) => s.invalidate)
  const setRpm = useLive((s) => s.setRpm)
  const primaryTick = useLive((s) => s.primaryTick)
  const markHintSeen = useApp((s) => s.markHintSeen)
  const lastTick = useRef(primaryTick)

  const angleAt = (e: ThreeEvent<PointerEvent>) =>
    e.ray.intersectPlane(TOP_PLANE, hit) ? Math.atan2(-hit.z, hit.x) : null

  const publishRpm = (o: number) => {
    const rpm = omegaToRpm(o)
    if (rpm !== lastRpm.current) {
      lastRpm.current = rpm
      setRpm(rpm)
    }
  }

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const a = angleAt(e)
    if (a === null) return
    capturePointer(e)
    dragging.current = true
    omega.current = 0
    samples.current = [{ t: now(), angle: a }]
    markHintSeen('spinner')
    updateSpinLoop(0)
    publishRpm(0)
    invalidate()
  }

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging.current || !group.current) return
    const a = angleAt(e)
    if (a === null) return
    const last = samples.current[samples.current.length - 1]
    group.current.rotation.y += angleDelta(last.angle, a)
    const t = now()
    samples.current.push({ t, angle: a })
    samples.current = samples.current.filter((s) => t - s.t <= 0.2)
    invalidate()
  }

  const endDrag = () => {
    dragging.current = false
    omega.current = flickOmega(samples.current, now())
    invalidate()
  }

  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging.current) return
    releasePointer(e)
    endDrag()
  }

  const onLostCapture = () => {
    if (!dragging.current) return
    endDrag()
  }

  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    omega.current = clampOmega(omega.current + KEY_BOOST * (Math.sign(omega.current) || 1))
    markHintSeen('spinner')
    invalidate()
  }, [primaryTick, invalidate, markHintSeen])

  useEffect(
    () => () => {
      stopSpinLoop()
      setRpm(0)
    },
    [setRpm],
  )

  useFrame((state, dt) => {
    if (!group.current || dragging.current) return
    if (omega.current === 0) {
      if (trail.current) trail.current.opacity = 0
      return
    }
    const t = Math.min(dt, 0.1)
    omega.current = stepSpin(omega.current, t)
    group.current.rotation.y += omega.current * t
    if (trail.current) trail.current.opacity = Math.min(Math.abs(omega.current) / 40, 1) * 0.08
    publishRpm(omega.current)
    updateSpinLoop(omega.current)
    state.invalidate()
  })

  return (
    <group onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onLostCapture}>
      <group ref={group} position={[0, HEIGHT / 2, 0]}>
        <mesh geometry={BODY_GEOMETRY} material={BODY_MATERIAL} />
        {LOBE_ANGLES.map((a) => (
          <group key={a} position={[Math.cos(a) * LOBE_DIST, HEIGHT / 2, -Math.sin(a) * LOBE_DIST]}>
            <mesh geometry={FACE_GEOMETRY} material={BODY_MATERIAL} />
            <mesh position={[0, 0.0015, 0]} geometry={GROOVE_GEOMETRY} material={GROOVE_MATERIAL} raycast={() => null} />
          </group>
        ))}
        <mesh position={[0, HEIGHT / 2, 0]} geometry={CAP_GEOMETRY} material={CAP_MATERIAL} />
      </group>
      <mesh position={[0, HEIGHT + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[LOBE_DIST + LOBE_RADIUS, 64]} />
        <meshBasicMaterial ref={trail} color="#2a2a2e" alphaMap={TRAIL_TEXTURE} transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}
