import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { MATERIALS } from '../../lib/diySlime'
import { SLIME } from '../../lib/slimeTextures'
import { playAny } from '../../audio/sounds'
import { useBuild } from '../../state/build'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { NO_RAYCAST } from './charms'

/*
  Step 2: a steel mixing bowl on the rug. Choosing a base scoops it into the bowl, and a silicone
  spatula gives it a short stir. Tap the bowl to stir again.
*/

const BOWL_R = 1.25
const BOWL_H = 0.62
const MIX_S = 1.1
/** Where the spatula rests: leaning on the rim, blade in the bowl, handle out over the side. */
const REST_POS: [number, number, number] = [0.95, 0.72, 0.1]
const REST_ROT: [number, number, number] = [0, -0.25, 0.6]
const COLOR_S = 0.4

const BOWL_GEOMETRY = (() => {
  const pts: THREE.Vector2[] = []
  // Foot ring, the curved outside up to a rolled rim, then the inside back down to the middle.
  pts.push(new THREE.Vector2(0, 0.02), new THREE.Vector2(0.5, 0.02), new THREE.Vector2(0.52, 0))
  for (let k = 0; k <= 14; k++) {
    const t = k / 14
    pts.push(new THREE.Vector2(0.55 + (BOWL_R - 0.55) * Math.sin((t * Math.PI) / 2), BOWL_H * (1 - Math.cos((t * Math.PI) / 2))))
  }
  for (let k = 0; k <= 8; k++) {
    const a = (k / 8) * Math.PI
    pts.push(new THREE.Vector2(BOWL_R - 0.025 + Math.cos(a) * 0.03, BOWL_H + Math.sin(a) * 0.03))
  }
  for (let k = 0; k <= 14; k++) {
    const t = 1 - k / 14
    pts.push(new THREE.Vector2(0.52 + (BOWL_R - 0.06 - 0.52) * Math.sin((t * Math.PI) / 2), 0.05 + (BOWL_H - 0.05) * (1 - Math.cos((t * Math.PI) / 2))))
  }
  pts.push(new THREE.Vector2(0, 0.05))
  return new THREE.LatheGeometry(pts, 72)
})()

/** The scoop of slime: a soft, low mound that fills the bottom of the bowl. */
const MOUND_GEOMETRY = (() => {
  const pts: THREE.Vector2[] = []
  for (let k = 0; k <= 16; k++) {
    const t = k / 16
    const r = 0.92 * (1 - t)
    pts.push(new THREE.Vector2(r, 0.06 + 0.3 * Math.sqrt(1 - Math.pow(1 - t, 2)) * (0.75 + 0.25 * t)))
  }
  return new THREE.LatheGeometry(pts, 56)
})()

// Brushed steel, kept soft: fully metallic steel mirrors the dark of the studio and reads black.
const STEEL = new THREE.MeshStandardMaterial({ color: '#e4e4e0', metalness: 0.55, roughness: 0.32, envMapIntensity: 1.3 })
const SPATULA = new THREE.MeshPhysicalMaterial({ color: '#bfc7b6', roughness: 0.55, sheen: 0.3, sheenColor: '#eef2ea' })

export function MixBowl() {
  const material = useBuild((s) => s.build.material)
  const send = useBuild((s) => s.send)
  const invalidate = useThree((s) => s.invalidate)
  const reduced = useReducedMotion()
  const mound = useRef<THREE.Mesh>(null)
  const spatula = useRef<THREE.Group>(null)
  const mix = useRef({ t: 1, grow: material ? 1 : 0 })
  const color = useRef({ t: 1, from: new THREE.Color(), to: new THREE.Color() })

  const slimeMaterial = useMemo(() => {
    const p = SLIME[material ?? 'glossy']
    return new THREE.MeshPhysicalMaterial({
      color: p.color,
      roughness: p.roughness,
      clearcoat: p.clearcoat,
      clearcoatRoughness: p.clearcoatRoughness,
      // No see-through in the bowl: the steel reads better through a jelly that is just glossy.
      transmission: 0,
      transparent: false,
    })
  }, [])
  useEffect(() => () => slimeMaterial.dispose(), [slimeMaterial])

  const stir = () => {
    mix.current.t = reduced ? 1 : 0
    invalidate()
  }

  // A new base: blend to its look and stir it in.
  const lastMaterial = useRef(material)
  useEffect(() => {
    if (!material || material === lastMaterial.current) return
    const p = SLIME[material]
    const c = color.current
    c.from.copy(slimeMaterial.color)
    c.to.set(p.color)
    c.t = lastMaterial.current && !reduced ? 0 : 1
    if (c.t === 1) slimeMaterial.color.copy(c.to)
    slimeMaterial.roughness = p.roughness
    slimeMaterial.clearcoat = p.clearcoat
    slimeMaterial.clearcoatRoughness = p.clearcoatRoughness
    lastMaterial.current = material
    playAny(p.sounds.press)
    stir()
  }, [material])

  // Space chooses the next base.
  const primaryTick = useLive((s) => s.primaryTick)
  const lastTick = useRef(primaryTick)
  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    const cur = useBuild.getState().build.material
    send({ type: 'chooseMaterial', material: MATERIALS[(cur ? MATERIALS.indexOf(cur) + 1 : 0) % MATERIALS.length] })
  }, [primaryTick])

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const m = useBuild.getState().build.material
    if (!m) return
    playAny(SLIME[m].sounds.press)
    stir()
  }

  useFrame((state, dt) => {
    const step = Math.min(dt, 0.1)
    let moving = false
    const m = mix.current
    const target = material ? 1 : 0
    if (m.grow !== target) {
      m.grow = reduced ? target : Math.min(target, m.grow + step / 0.35)
      moving = true
    }
    const c = color.current
    if (c.t < 1) {
      c.t = Math.min(1, c.t + step / COLOR_S)
      slimeMaterial.color.copy(c.from).lerp(c.to, c.t * c.t * (3 - 2 * c.t))
      moving = true
    }
    if (m.t < 1) {
      m.t = Math.min(1, m.t + step / MIX_S)
      moving = true
    }
    // Stirring: the mound turns and wobbles, the spatula sweeps round twice, then rests on the rim.
    const s = m.t
    const ease = Math.sin(Math.PI * s)
    if (mound.current) {
      const g = m.grow * (2 - m.grow)
      const wob = ease * 0.08 * Math.sin(s * Math.PI * 6)
      mound.current.scale.set(g * (1 + wob), Math.max(g, 0.001) * (1 - wob * 1.5), g * (1 + wob))
      mound.current.rotation.y = s * Math.PI * 1.5
      mound.current.visible = m.grow > 0.001
    }
    if (spatula.current) {
      const a = -0.6 + s * Math.PI * 4
      const r = 0.45 + 0.55 * (1 - ease)
      const sp = spatula.current
      // Resting, it leans on the right of the rim; stirring, it circles low in the bowl, its handle
      // still pointing out over the side it is on.
      sp.position.set(REST_POS[0] * (1 - ease) + Math.cos(a) * r * ease, REST_POS[1] - 0.2 * ease, REST_POS[2] * (1 - ease) - Math.sin(a) * r * ease)
      sp.rotation.set(0, a * ease + REST_ROT[1] * (1 - ease), REST_ROT[2] - 0.15 * ease)
    }
    if (moving) state.invalidate()
  })

  return (
    <group onPointerDown={onDown} scale={1.15}>
      <mesh geometry={BOWL_GEOMETRY} material={STEEL} castShadow />
      <mesh ref={mound} geometry={MOUND_GEOMETRY} material={slimeMaterial} raycast={NO_RAYCAST} visible={!!material} />
      <group ref={spatula} position={REST_POS} rotation={REST_ROT}>
        {/* Blade down in the bowl, handle up over the rim. */}
        <RoundedBox args={[0.5, 0.04, 0.4]} radius={0.018} smoothness={2} position={[-0.5, 0, 0]} material={SPATULA} raycast={NO_RAYCAST} castShadow />
        <mesh position={[0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={SPATULA} raycast={NO_RAYCAST} castShadow>
          <cylinderGeometry args={[0.035, 0.04, 1.0, 12]} />
        </mesh>
      </group>
    </group>
  )
}
