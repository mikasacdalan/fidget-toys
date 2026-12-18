import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { CHARM_KINDS, dispenseCount, rng, type CharmKind } from '../../lib/diySlime'
import { shelfLayout } from '../../lib/shelf'
import { play, playAny } from '../../audio/sounds'
import { useBuild } from '../../state/build'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { CHARM_GEOMETRY, CHARM_MATERIAL, NO_RAYCAST, starShape } from './charms'

/*
  Step 1: a short shelf of gumball-style charm dispensers on the rug, one charm type each. Tap a
  dispenser: its star knob turns a notch and three charms drop out of the chute into the little
  clear cup in front of it.
*/

const TRAY_TOP = 0.09
const BASE_R = 0.3
const BASE_H = 0.5
const BASE_Z = -0.14
const GLOBE_R = 0.4
const GLOBE_Y = TRAY_TOP + BASE_H + GLOBE_R - 0.05
const CUP_R = 0.15
const CUP_H = 0.2
const CUP_Z = 0.33
const KNOB_Y = TRAY_TOP + 0.32
const CHUTE_Y = TRAY_TOP + 0.13
const IN_GLOBE = 34
/** A knob turn takes this long; a dropped charm falls for this long. */
const TURN_S = 0.32
const FALL_S = 0.38
const FALL_STAGGER_S = 0.08


const BASE_GEOMETRY = (() => {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)]
  for (let k = 0; k <= 6; k++) {
    const a = -Math.PI / 2 + (k / 6) * (Math.PI / 2)
    pts.push(new THREE.Vector2(BASE_R - 0.04 + Math.cos(a) * 0.04, 0.04 + Math.sin(a) * 0.04))
  }
  pts.push(new THREE.Vector2(BASE_R * 0.92, BASE_H - 0.08))
  for (let k = 0; k <= 6; k++) {
    const a = (k / 6) * (Math.PI / 2)
    pts.push(new THREE.Vector2(BASE_R * 0.92 - 0.06 + Math.cos(a) * 0.06, BASE_H - 0.06 + Math.sin(a) * 0.06))
  }
  pts.push(new THREE.Vector2(0, BASE_H))
  return new THREE.LatheGeometry(pts, 40)
})()
const GLOBE_GEOMETRY = new THREE.SphereGeometry(GLOBE_R, 40, 24)
const LID_GEOMETRY = new THREE.CylinderGeometry(0.13, 0.15, 0.09, 28)
const KNOB_GEOMETRY = (() => {
  const g = new THREE.ExtrudeGeometry(starShape(0.15, 0.085), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 3, curveSegments: 4 })
  g.center()
  return g
})()
const CUP_GEOMETRY = (() => {
  // Open clear cup: outer wall up, a rolled lip, inner wall down to the floor.
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(CUP_R * 0.82, 0),
    new THREE.Vector2(CUP_R, CUP_H),
    new THREE.Vector2(CUP_R - 0.008, CUP_H + 0.008),
    new THREE.Vector2(CUP_R - 0.016, CUP_H),
    new THREE.Vector2(CUP_R * 0.82 - 0.012, 0.012),
    new THREE.Vector2(0, 0.012),
  ]
  return new THREE.LatheGeometry(pts, 32)
})()

const PLASTIC = new THREE.MeshPhysicalMaterial({ color: '#f1eee8', roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.4 })
const GLASS = new THREE.MeshPhysicalMaterial({ color: '#f3f9f9', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.4 })
const CUP_MATERIAL = new THREE.MeshPhysicalMaterial({ color: '#f3f9f9', roughness: 0.12, clearcoat: 0.8, transparent: true, opacity: 0.28, depthWrite: false })
const CHUTE_MATERIAL = new THREE.MeshStandardMaterial({ color: '#d8d2c9', roughness: 0.7 })
const TRAY_MATERIAL = new THREE.MeshStandardMaterial({ color: '#e2d7c5', roughness: 0.75 })

/** Charms loosely heaped in the lower part of a globe, lowest first. */
function globeFill(seed: number): THREE.Matrix4[] {
  const rand = rng(seed)
  const out: { y: number; m: THREE.Matrix4 }[] = []
  const e = new THREE.Euler()
  const q = new THREE.Quaternion()
  const one = new THREE.Vector3(1, 1, 1)
  while (out.length < IN_GLOBE) {
    const x = (rand() * 2 - 1) * (GLOBE_R - 0.08)
    const y = (rand() * 2 - 1) * (GLOBE_R - 0.08)
    const z = (rand() * 2 - 1) * (GLOBE_R - 0.08)
    if (y > 0.12 || Math.hypot(x, y, z) > GLOBE_R - 0.08) continue
    q.setFromEuler(e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28))
    out.push({ y, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, one) })
  }
  return out.sort((a, b) => a.y - b.y).map((o) => o.m)
}

type Drop = { born: number; to: THREE.Vector3; rot: number }

function Dispenser({ kind, index, inCup, spot }: { kind: CharmKind; index: number; inCup: number; spot: [number, number] }) {
  const invalidate = useThree((s) => s.invalidate)
  const reduced = useReducedMotion()
  const send = useBuild((s) => s.send)
  const knob = useRef<THREE.Mesh>(null)
  const turn = useRef({ from: 0, to: 0, t: 1 })
  const fill = useRef<THREE.InstancedMesh>(null)
  const matrices = useMemo(() => globeFill(index * 97 + 13), [index])
  const drops = useRef<Drop[]>([])
  const cupCharms = useRef<(THREE.Mesh | null)[]>([])
  const seen = useRef(inCup)
  const restAt = useMemo(() => {
    const rand = rng(index * 31 + 5)
    return Array.from({ length: 12 }, (_, k) => {
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(rand()) * (CUP_R * 0.55)
      return { to: new THREE.Vector3(Math.cos(a) * r, 0.04 + Math.floor(k / 4) * 0.035, CUP_Z + Math.sin(a) * r), rot: rand() * 6.28 }
    })
  }, [index])

  useEffect(() => {
    const m = fill.current
    if (!m) return
    matrices.forEach((mat, i) => m.setMatrixAt(i, mat))
    m.instanceMatrix.needsUpdate = true
  }, [matrices])

  // The globe empties a little as charms come out (the top of the heap sinks).
  useEffect(() => {
    if (fill.current) fill.current.count = Math.max(IN_GLOBE - inCup * 2, 8)
    // New charms in the cup: each falls from the chute, one after another.
    const now = performance.now() / 1000
    for (let k = seen.current; k < inCup; k++) {
      drops.current[k] = { born: reduced ? -Infinity : now + (k - seen.current) * FALL_STAGGER_S, ...restAt[k] }
    }
    // Start over empties the cups.
    if (inCup < seen.current) drops.current.length = inCup
    seen.current = inCup
    invalidate()
  }, [inCup, restAt, reduced, invalidate])

  const dispense = () => {
    const t = turn.current
    turn.current = { from: knob.current?.rotation.z ?? t.to, to: t.to - (Math.PI * 2) / 5, t: reduced ? 1 : 0 }
    if (reduced && knob.current) knob.current.rotation.z = turn.current.to
    play('knob-click', 0.7)
    const n = dispenseCount(useBuild.getState().build)
    send({ type: 'dispense', kind })
    if (n > 0) window.setTimeout(() => playAny(['charm-clatter-1', 'charm-clatter-2'], 0.6), reduced ? 0 : 150)
    invalidate()
  }
  useDispenseKey(index, dispense)

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    dispense()
  }

  useFrame((state, dt) => {
    let moving = false
    const t = turn.current
    if (t.t < 1 && knob.current) {
      t.t = Math.min(1, t.t + Math.min(dt, 0.1) / TURN_S)
      const k = 1 - Math.pow(1 - t.t, 3)
      knob.current.rotation.z = t.from + (t.to - t.from) * k
      moving = true
    }
    const now = performance.now() / 1000
    drops.current.forEach((d, k) => {
      const m = cupCharms.current[k]
      if (!m || !d) return
      const s = (now - d.born) / FALL_S
      if (s < 0) {
        m.visible = false
        moving = true
        return
      }
      m.visible = true
      if (s >= 1) {
        m.position.copy(d.to)
        m.rotation.set(0, d.rot, 0)
        return
      }
      // Out of the chute, over the lip and down into the cup, with a small settle at the end.
      const e = s * s
      m.position.set(d.to.x * s, CHUTE_Y + (d.to.y - CHUTE_Y) * e + Math.sin(Math.PI * s) * 0.12, BASE_Z + BASE_R + (d.to.z - BASE_Z - BASE_R) * s)
      m.rotation.set(s * 4, d.rot + s * 2, s * 3)
      moving = true
    })
    if (moving) state.invalidate()
  })

  return (
    <group position={[spot[0], TRAY_TOP, spot[1]]}>
      {/* One plain hit target for the whole dispenser and its cup. */}
      <mesh position={[0, 0.7, 0.05]} visible={false} onPointerDown={onDown}>
        <cylinderGeometry args={[0.5, 0.5, 1.45, 12]} />
      </mesh>
      <group position={[0, 0, BASE_Z]}>
        <mesh geometry={BASE_GEOMETRY} material={PLASTIC} raycast={NO_RAYCAST} castShadow />
        <group position={[0, GLOBE_Y - TRAY_TOP, 0]}>
          <instancedMesh ref={fill} args={[CHARM_GEOMETRY[kind], CHARM_MATERIAL[kind], IN_GLOBE]} raycast={NO_RAYCAST} />
          <mesh geometry={GLOBE_GEOMETRY} material={GLASS} raycast={NO_RAYCAST} renderOrder={2} />
          <mesh geometry={LID_GEOMETRY} material={PLASTIC} position={[0, GLOBE_R + 0.015, 0]} raycast={NO_RAYCAST} />
        </group>
        <mesh ref={knob} geometry={KNOB_GEOMETRY} material={PLASTIC} position={[0, KNOB_Y - TRAY_TOP, BASE_R * 0.92 + 0.03]} raycast={NO_RAYCAST} castShadow />
        <RoundedBox args={[0.17, 0.08, 0.06]} radius={0.02} position={[0, CHUTE_Y - TRAY_TOP, BASE_R * 0.93]} material={CHUTE_MATERIAL} raycast={NO_RAYCAST} />
      </group>
      <mesh geometry={CUP_GEOMETRY} material={CUP_MATERIAL} position={[0, 0, CUP_Z]} raycast={NO_RAYCAST} renderOrder={2} />
      {restAt.slice(0, inCup).map((r, k) => (
        <mesh
          key={k}
          ref={(m) => {
            cupCharms.current[k] = m
          }}
          geometry={CHARM_GEOMETRY[kind]}
          material={CHARM_MATERIAL[kind]}
          position={r.to}
          rotation={[0, r.rot, 0]}
          raycast={NO_RAYCAST}
        />
      ))}
    </group>
  )
}

/** Space turns the dispensers' knobs in turn. */
let keyTurn = 0
function useDispenseKey(index: number, dispense: () => void) {
  const primaryTick = useLive((s) => s.primaryTick)
  const last = useRef(primaryTick)
  useEffect(() => {
    if (primaryTick === last.current) return
    last.current = primaryTick
    if (keyTurn % CHARM_KINDS.length === index) {
      // Defer the count so every dispenser has seen this tick before the next one is chosen.
      queueMicrotask(() => {
        keyTurn++
      })
      dispense()
    }
  }, [primaryTick])
}

export function Dispensers() {
  const cup = useBuild((s) => s.build.cup)
  const size = useThree((s) => s.size)
  const layout = shelfLayout(size.width / size.height)
  // A little bigger than life, so the shelf fills the view like the other toys.
  return (
    <group scale={layout.scale}>
      <RoundedBox args={[layout.trayW, TRAY_TOP, layout.trayD]} radius={0.035} smoothness={3} position={[0, TRAY_TOP / 2, 0]} material={TRAY_MATERIAL} raycast={NO_RAYCAST} castShadow receiveShadow />
      {CHARM_KINDS.map((kind, i) => (
        <Dispenser key={kind} kind={kind} index={i} spot={layout.spots[i]} inCup={cup.filter((c) => c === kind).length} />
      ))}
    </group>
  )
}
