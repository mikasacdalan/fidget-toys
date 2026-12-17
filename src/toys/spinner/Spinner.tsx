import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { angleDelta, clampOmega, flickOmega, omegaToRpm, stepSpin, type AngleSample } from '../../lib/spinnerPhysics'
import { capturePointer, releasePointer } from '../../lib/pointer'
import { updateSpinLoop, stopSpinLoop } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'

const HEIGHT = 0.3
const LOBE_DIST = 0.85
const LOBE_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]
const TOP_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HEIGHT)
const KEY_BOOST = 15

const BODY_MATERIAL = new THREE.MeshPhysicalMaterial({ color: '#a9bccf', metalness: 0.5, roughness: 0.38, clearcoat: 0.3, clearcoatRoughness: 0.4 })
const CHROME_MATERIAL = new THREE.MeshStandardMaterial({ color: '#dfe3e7', roughness: 0.12, metalness: 1 })
const CAP_MATERIAL = new THREE.MeshPhysicalMaterial({ color: '#e9e4dc', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 })
const CENTRE_GEOMETRY = new THREE.CylinderGeometry(0.5, 0.5, HEIGHT, 48)
const LOBE_GEOMETRY = new THREE.CylinderGeometry(0.55, 0.55, HEIGHT, 48)
const WEIGHT_GEOMETRY = new THREE.CylinderGeometry(0.3, 0.3, HEIGHT + 0.02, 40)
const CAP_GEOMETRY = new THREE.CylinderGeometry(0.28, 0.28, HEIGHT + 0.06, 40)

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
        <mesh geometry={CENTRE_GEOMETRY} material={BODY_MATERIAL} />
        {LOBE_ANGLES.map((a) => (
          <group key={a} position={[Math.cos(a) * LOBE_DIST, 0, -Math.sin(a) * LOBE_DIST]}>
            <mesh geometry={LOBE_GEOMETRY} material={BODY_MATERIAL} />
            <mesh geometry={WEIGHT_GEOMETRY} material={CHROME_MATERIAL} />
          </group>
        ))}
        {LOBE_ANGLES.map((a) => (
          <RoundedBox
            key={`arm-${a}`}
            args={[LOBE_DIST, HEIGHT * 0.9, 0.5]}
            radius={0.08}
            smoothness={3}
            position={[(Math.cos(a) * LOBE_DIST) / 2, 0, (-Math.sin(a) * LOBE_DIST) / 2]}
            rotation={[0, a, 0]}
          >
            <primitive object={BODY_MATERIAL} attach="material" />
          </RoundedBox>
        ))}
        <mesh position={[0, 0.03, 0]} geometry={CAP_GEOMETRY} material={CAP_MATERIAL} />
      </group>
      <mesh position={[0, HEIGHT + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[LOBE_DIST + 0.55, 64]} />
        <meshBasicMaterial ref={trail} color="#9fb3c8" transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}
