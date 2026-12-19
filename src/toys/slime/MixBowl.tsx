import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { MATERIALS } from '../../lib/diySlime'
import { SLIME } from '../../lib/slimeTextures'
import { play, playAny, setLoop } from '../../audio/sounds'
import type { LoopName } from '../../audio/soundNames'
import { beadLayout } from '../../lib/foamBeads'
import { BEAD_GEOMETRY, BEAD_MATERIAL, BEAD_TONES } from './FoamBeads'
import { useBuild } from '../../state/build'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { NO_RAYCAST } from './charms'
import { beatProgress } from '../../lib/stepBeat'
import { Sparkles } from './Sparkles'

/** Where the finish's glints twinkle: over the mound of slime. */
const MOUND_GLINTS: [number, number, number][] = [[0, 0.32, 0]]

/*
  Step 2: a steel mixing bowl on the rug. Choosing a base plops it softly into the bowl, and a
  silicone spatula gives it a slow stir, heard as a quiet smear. Tap the bowl to stir again. The
  chosen base's name floats quietly above the bowl.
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

/** Mound profile: radius and height at t (0 at the rim of the mound, 1 at its top). */
const moundAt = (t: number): [number, number] => [0.92 * (1 - t), 0.06 + 0.3 * Math.sqrt(1 - Math.pow(1 - t, 2)) * (0.75 + 0.25 * t)]

/** Foam beads over the mound for the crunchy base: the same packing as in the tub, bent over the dome. */
const MOUND_BEADS = (() => {
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  return beadLayout(0.9, 0.075, 3).map((b) => {
    const d = Math.hypot(b.x, b.z)
    const t = 1 - d / 0.92
    const [, y] = moundAt(Math.max(0, t))
    return { m: m.compose(new THREE.Vector3(b.x, y - b.r * 0.15, b.z), q, new THREE.Vector3(b.r, b.r * 0.85, b.r)).clone(), tone: b.tone }
  })
})()
/** The stir sound starts as the spatula dips in. */
const STIR_SOUND_DELAY_S = 0.12

/** The scoop of slime: a soft, low mound that fills the bottom of the bowl. */
const MOUND_GEOMETRY = (() => {
  const pts: THREE.Vector2[] = []
  for (let k = 0; k <= 16; k++) {
    const [r, y] = moundAt(k / 16)
    pts.push(new THREE.Vector2(r, y))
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
  const bowl = useRef<THREE.Group>(null)
  const mix = useRef({ t: 1, grow: material ? 1 : 0 })
  const color = useRef({ t: 1, from: new THREE.Color(), to: new THREE.Color() })

  const slimeMaterial = useMemo(() => {
    const p = SLIME[material ?? 'clear']
    return new THREE.MeshPhysicalMaterial({
      color: p.color,
      roughness: p.roughness,
      clearcoat: p.clearcoat,
      clearcoatRoughness: p.clearcoatRoughness,
      sheen: p.sheen,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color('#fff6ea'),
      // No see-through in the bowl: the steel reads better through a jelly that is just glossy.
      transmission: 0,
      transparent: false,
    })
  }, [])
  useEffect(() => () => slimeMaterial.dispose(), [slimeMaterial])

  const beads = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const m = beads.current
    if (!m) return
    MOUND_BEADS.forEach((b, i) => {
      m.setMatrixAt(i, b.m)
      m.setColorAt(i, BEAD_TONES[Math.floor(b.tone * BEAD_TONES.length) % BEAD_TONES.length])
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    invalidate()
  }, [invalidate])

  /** The stir loop playing now (one per base), so a change of base or leaving can stop it. */
  const stirLoop = useRef<LoopName | null>(null)
  const stopStir = () => {
    if (stirLoop.current) setLoop(stirLoop.current, 0)
    stirLoop.current = null
  }
  useEffect(() => stopStir, [])
  /** A slow stir: the spatula's sweep, heard as the base's own stir sound for as long as it moves. */
  const stir = () => {
    const m = mix.current
    // Already stirring: carry on rather than restarting.
    if (m.t > 0 && m.t < 0.6) return
    m.t = reduced ? 1 : 0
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
    slimeMaterial.sheen = p.sheen
    lastMaterial.current = material
    // A soft plop of the base landing in the bowl, then the stir.
    play('base-plop', 0.45)
    stopStir()
    mix.current.t = 1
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
    if (!useBuild.getState().build.material) return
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
    // The stir sound follows the spatula: in as it dips, loudest mid-sweep, out as it comes to rest.
    if (material) {
      const loop = SLIME[material].sounds.stir
      const sweep = m.t < 1 ? Math.sin(Math.PI * m.t) : 0
      const sound = Math.max(0, (m.t - STIR_SOUND_DELAY_S / MIX_S) / (1 - STIR_SOUND_DELAY_S / MIX_S))
      const vol = m.t < 1 ? 0.5 * Math.min(1, sound * 4) * (0.35 + 0.65 * sweep) : 0
      if (stirLoop.current !== loop) stopStir()
      stirLoop.current = vol > 0 ? loop : null
      setLoop(loop, vol, 0.85 + 0.2 * sweep)
      // Small wet pops and squelches (or bead crackles) now and then under the spatula.
      const pops = SLIME[material].sounds.pops
      if (vol > 0 && pops.length > 0 && Math.random() < step * 2.2 * sweep) playAny(pops, 0.18, (Math.random() - 0.5) * 0.5, 0.9 + Math.random() * 0.2)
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
    // The material step's finish: the spatula gives one last slow fold and lifts out, a glossy
    // highlight sweeps over the slime, and the bowl tips a little, as if about to pour.
    const beat = useBuild.getState().beat
    const root = bowl.current
    if (beat?.from === 'material' && !reduced) {
      const p = beatProgress(beat, Date.now())
      const fold = Math.sin(Math.min(1, p / 0.5) * Math.PI)
      const lift = Math.max(0, (p - 0.35) / 0.65)
      const up = lift * lift * (3 - 2 * lift)
      if (spatula.current) {
        const sp = spatula.current
        sp.position.set(REST_POS[0] - 0.35 * fold, REST_POS[1] - 0.12 * fold + 0.9 * up, REST_POS[2] + 0.1 * fold)
        sp.rotation.set(0, REST_ROT[1] + 0.5 * fold, REST_ROT[2] - 0.3 * fold + 0.4 * up)
      }
      if (mound.current) mound.current.scale.y *= 1 - 0.08 * fold
      slimeMaterial.envMapIntensity = 1 + 1.6 * Math.sin(Math.PI * p)
      slimeMaterial.clearcoatRoughness = 0.05
      if (root) root.rotation.z = -0.22 * up
      state.invalidate()
    } else {
      if (root && root.rotation.z !== 0) {
        // Moved on: stays tipped while the scene eases out; back on this step, upright.
        root.rotation.z = useBuild.getState().build.step === 'material' || reduced ? 0 : -0.22
      }
      if (slimeMaterial.envMapIntensity !== 1) slimeMaterial.envMapIntensity = 1
      if (material) slimeMaterial.clearcoatRoughness = SLIME[material].clearcoatRoughness
    }
    if (moving) state.invalidate()
  })

  return (
    <group ref={bowl} onPointerDown={onDown} scale={1.15}>
      <mesh geometry={BOWL_GEOMETRY} material={STEEL} castShadow />
      <mesh ref={mound} geometry={MOUND_GEOMETRY} material={slimeMaterial} raycast={NO_RAYCAST} visible={!!material}>
        <instancedMesh ref={beads} args={[BEAD_GEOMETRY, BEAD_MATERIAL, MOUND_BEADS.length]} raycast={NO_RAYCAST} visible={material === 'crunchy'} />
      </mesh>
      <group ref={spatula} position={REST_POS} rotation={REST_ROT}>
        {/* Blade down in the bowl, handle up over the rim. */}
        <RoundedBox args={[0.5, 0.04, 0.4]} radius={0.018} smoothness={2} position={[-0.5, 0, 0]} material={SPATULA} raycast={NO_RAYCAST} castShadow />
        <mesh position={[0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={SPATULA} raycast={NO_RAYCAST} castShadow>
          <cylinderGeometry args={[0.035, 0.04, 1.0, 12]} />
        </mesh>
      </group>
      <Sparkles step="material" spots={MOUND_GLINTS} spread={0.7} height={0.25} count={12} size={0.04} />
    </group>
  )
}
