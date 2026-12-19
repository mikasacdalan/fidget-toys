import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { CHARM_KINDS, cupFull, MAX_CHARMS, rng, type CharmKind } from '../../lib/diySlime'
import { aimAt, body, settle, stepWorld, wakeAll, type Body, type Cup, type Globe, type World } from '../../lib/charmFall'
import { dropHeard, holdOver, holdStep, startHold, type Hold } from '../../lib/dispenseHold'
import { shelfLayout } from '../../lib/shelf'
import { play, playAny } from '../../audio/sounds'
import { useBuild } from '../../state/build'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { CHARM_GEOMETRY, CHARM_MATERIAL, CHARM_SIZE, charmTone, NO_RAYCAST, starShape } from './charms'
import { heapTone } from '../../lib/charmShapes'
import { beatProgress } from '../../lib/stepBeat'
import { Sparkles } from './Sparkles'

/*
  Step 1: a short shelf of gumball-style charm dispensers on the rug, one charm type each. The
  charms lie in a heap at the bottom of each glass globe. Tap a dispenser: its star knob turns a
  notch, the lowest charms leave the heap through the bottom (the rest sink down into the gap),
  and they drop out of the chute under the knob into the clear cup in front, where they fall,
  bounce a little and settle on each other. The cups hold twelve in all.
*/

const TRAY_TOP = 0.09
const BASE_R = 0.3
export const BASE_H = 0.5
const BASE_Z = -0.2
export const GLOBE_R = 0.4
export const GLOBE_Y = BASE_H + GLOBE_R - 0.05
const CUP_FLOOR_R = 0.2
const CUP_TOP_R = 0.25
const CUP_H = 0.22
const CUP_Z = 0.36

/** A soft round contact shadow: dark in the middle, fading smoothly to nothing at the rim. */
const SOFT_SHADOW = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
function softShadowTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (let k = 0; k <= 8; k++) {
    const t = k / 8
    // A smooth falloff, so there is no visible edge.
    g.addColorStop(t, `rgba(70,52,40,${(Math.pow(1 - t, 2.2) * (3 - 2 * (1 - t)) * 0.5).toFixed(3)})`)
  }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}
const SOFT_SHADOW_MATERIAL = new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })
const KNOB_Y = 0.45
/** The chute's mouth: on the front of the base under the knob, just above the cup's lip. */
const CHUTE_Y = 0.26
const CHUTE_Z = BASE_Z + BASE_R * 0.93 + 0.05
/** Charms in each globe at the start: more than the cups can ever take from it. */
const IN_GLOBE_MAX = 44
/** Enough of each kind to fill the globe to about its middle, as a real gumball machine looks. */
export const inGlobe = (kind: CharmKind) => (kind === 'bead' ? 44 : 34)
/** Charms here are drawn this much bigger than their base size, so they read clearly. */
const SCALE = 1.25
/** A knob turn takes this long; the dropped charms leave the chute this far apart. */
const TURN_S = 0.22
const DROP_DELAY_S = 0.02
const DROP_STAGGER_S = 0.05
/** Charm-drop sounds, recorded: beads poured onto slime. */
const DROP_SOUNDS = ['charm-drop-1', 'charm-drop-2', 'charm-drop-3'] as const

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
  const g = new THREE.ExtrudeGeometry(starShape(0.13, 0.075), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 3, curveSegments: 4 })
  g.center()
  return g
})()
const CUP_GEOMETRY = (() => {
  // Open clear cup: outer wall up, a rolled lip, inner wall down to the floor.
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(CUP_FLOOR_R, 0),
    new THREE.Vector2(CUP_TOP_R, CUP_H),
    new THREE.Vector2(CUP_TOP_R - 0.008, CUP_H + 0.008),
    new THREE.Vector2(CUP_TOP_R - 0.016, CUP_H),
    new THREE.Vector2(CUP_FLOOR_R - 0.012, 0.012),
    new THREE.Vector2(0, 0.012),
  ]
  return new THREE.LatheGeometry(pts, 40)
})()

// Warm, muted clay bodies on an oat tray: clearly apart from the white fur, still quiet.
const BODY = new THREE.MeshPhysicalMaterial({ color: '#cfa995', roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 })
const KNOB = new THREE.MeshPhysicalMaterial({ color: '#f2e8dc', roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.4 })
// Glass: nearly clear, with the studio's softboxes reflected in it (no refraction) so it reads as glass.
const GLASS = new THREE.MeshPhysicalMaterial({ color: '#f3f9f9', roughness: 0.03, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 2.4 })
const CUP_MATERIAL = new THREE.MeshPhysicalMaterial({ color: '#f3f9f9', roughness: 0.12, clearcoat: 0.8, transparent: true, opacity: 0.28, depthWrite: false })
const CHUTE_MATERIAL = new THREE.MeshStandardMaterial({ color: '#b98f7c', roughness: 0.6 })
const MOUTH_MATERIAL = new THREE.MeshStandardMaterial({ color: '#5e4a40', roughness: 0.9 })
const TRAY_MATERIAL = new THREE.MeshStandardMaterial({ color: '#c8ad8e', roughness: 0.7 })

/** Half-sizes of a charm (scaled) as the solver sees it: a little thicker than drawn, for tilt. */
function halfSize(kind: CharmKind): [number, number] {
  const s = CHARM_SIZE[kind]
  return [s.rx * SCALE, s.ry * SCALE + (kind === 'bead' ? 0.006 : 0.012)]
}

/** A charm's look as it rests: its own turn about the vertical and a slight tilt. */
type Pose = { yaw: number; tiltX: number; tiltZ: number; tumble: number }

function newPose(rand: () => number, kind: CharmKind): Pose {
  // Beads lie every which way, some showing their hole, some their side.
  const tilt = kind === 'bead' ? 1.6 : 0.22
  return { yaw: rand() * Math.PI * 2, tiltX: (rand() - 0.5) * tilt, tiltZ: (rand() - 0.5) * tilt, tumble: 0 }
}

export const GLOBE_BOX: Globe = { kind: 'globe', x: 0, y: GLOBE_Y, z: BASE_Z, r: GLOBE_R - 0.012, floorY: BASE_H }
export const CUP_BOX: Cup = { kind: 'cup', x: 0, z: CUP_Z, floorY: 0.012, topY: CUP_H, rFloor: CUP_FLOOR_R - 0.014, rTop: CUP_TOP_R - 0.02 }

/** Settled heaps, by dispenser: settling is the costly part of showing the shelf, so it runs once. */
const heaps = new Map<string, { bodies: Body[]; poses: Pose[] }>()

/** A globe's heap, dropped in loosely and settled to rest at the bottom. Same every time per dispenser. */
export function settledHeap(kind: CharmKind, seed: number): { bodies: Body[]; poses: Pose[] } {
  const key = `${kind}:${seed}`
  const hit = heaps.get(key)
  if (hit) return hit
  const rand = rng(seed)
  const [rx, ry] = halfSize(kind)
  const world: World = { box: GLOBE_BOX, bodies: [] }
  const poses: Pose[] = []
  const count = inGlobe(kind)
  for (let k = 0; k < count; k++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * 0.18
    world.bodies.push(body([Math.cos(a) * r, GLOBE_Y - 0.15 + (k / count) * 0.4, BASE_Z + Math.sin(a) * r], rx, ry))
    poses.push(newPose(rand, kind))
  }
  settle(world, 8)
  const heap = { bodies: world.bodies, poses }
  heaps.set(key, heap)
  return heap
}

/** A fresh copy of a dispenser's settled heap, to dispense from. */
function fillGlobe(kind: CharmKind, seed: number): { world: World; poses: Pose[] } {
  const heap = settledHeap(kind, seed)
  const bodies = heap.bodies.map((b) => ({ ...b, p: [...b.p] as Body['p'], v: [...b.v] as Body['v'] }))
  return { world: { box: GLOBE_BOX, bodies }, poses: heap.poses.map((q) => ({ ...q })) }
}

/** Settles every dispenser's heap ahead of time (when the page is idle), so the shelf shows at once. */
export function warmDispensers(): void {
  CHARM_KINDS.forEach((kind, i) => settledHeap(kind, i * 97 + 13))
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3(SCALE, SCALE, SCALE)

/**
 * Lays out the charms still there, each in its own tone: `toneOf(k)` gives body k's place in its
 * kind's sequence of tones (see charmTone), so a charm keeps its colour from the cup to the slime.
 */
function writeInstances(mesh: THREE.InstancedMesh, kind: CharmKind, bodies: Body[], poses: Pose[], toneOf: (k: number) => number) {
  let i = 0
  bodies.forEach((b, k) => {
    if (b.gone) return
    const pose = poses[k]
    _q.setFromEuler(_e.set(pose.tiltX + pose.tumble * 1.7, pose.yaw + pose.tumble, pose.tiltZ + pose.tumble * 1.3))
    _m.compose(_p.set(b.p[0], b.p[1], b.p[2]), _q, _s)
    mesh.setColorAt(i, charmTone(kind, toneOf(k)))
    mesh.setMatrixAt(i++, _m)
  })
  mesh.count = i
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
}
const cupTone = (k: number) => k

/** When a charm landing was last heard (s), across all the dispensers. */
let lastDropHeard = -Infinity

/** A charm on its way out: leaves the chute at `at` (seconds, performance clock). */
type Pending = { at: number }

function Dispenser({ kind, index, inCup, spot, hold }: { kind: CharmKind; index: number; inCup: number; spot: [number, number]; hold: HoldApi }) {
  const invalidate = useThree((s) => s.invalidate)
  const reduced = useReducedMotion()
  const send = useBuild((s) => s.send)
  const knob = useRef<THREE.Mesh>(null)
  const cupBounce = useRef<THREE.Group>(null)
  const turn = useRef({ from: 0, to: 0, t: 1 })
  const globeMesh = useRef<THREE.InstancedMesh>(null)
  const cupMesh = useRef<THREE.InstancedMesh>(null)
  const sim = useRef<null | { globe: World; globePoses: Pose[]; cup: World; cupPoses: Pose[]; pending: Pending[]; rand: () => number; heard: WeakSet<Body> }>(null)
  const seen = useRef(0)

  /** A fresh, full globe and an empty cup. */
  const reset = () => {
    const g = fillGlobe(kind, index * 97 + 13)
    sim.current = { globe: g.world, globePoses: g.poses, cup: { box: CUP_BOX, bodies: [] }, cupPoses: [], pending: [], rand: rng(index * 31 + 5), heard: new WeakSet() }
    seen.current = 0
  }
  if (!sim.current) reset()

  /** Takes the lowest charm out of the heap (out through the bottom) and sends it down the chute. */
  const takeOne = (startAt: number) => {
    const s = sim.current!
    const left = s.globe.bodies.filter((b) => !b.gone)
    if (left.length > 0) left.reduce((lo, b) => (b.p[1] < lo.p[1] ? b : lo)).gone = true
    s.pending.push({ at: startAt })
  }

  /** Puts a charm into the cup's world: at the chute's mouth, aimed at a spot inside the cup. */
  const launch = () => {
    const s = sim.current!
    const [rx, ry] = halfSize(kind)
    const from: [number, number, number] = [(s.rand() - 0.5) * 0.03, CHUTE_Y, CHUTE_Z]
    const a = s.rand() * Math.PI * 2
    const r = Math.sqrt(s.rand()) * 0.09
    const to: [number, number, number] = [Math.cos(a) * r, CUP_H * 0.45, CUP_Z + Math.sin(a) * r]
    s.cup.bodies.push(body(from, rx, ry, aimAt(from, to, 0.25)))
    const pose = newPose(s.rand, kind)
    pose.tumble = 2 + s.rand() * 2
    s.cupPoses.push(pose)
  }

  // New charms in the cup: each leaves the heap now and drops from the chute one after another.
  // Start over (an emptier cup) refills the globe.
  useEffect(() => {
    if (inCup < seen.current) reset()
    const now = performance.now() / 1000
    const s = sim.current!
    for (let k = seen.current; k < inCup; k++) takeOne(now + DROP_DELAY_S + (k - seen.current) * DROP_STAGGER_S)
    seen.current = inCup
    wakeAll(s.globe)
    if (reduced) {
      for (let k = 0; k < s.pending.length; k++) launch()
      s.pending = []
      for (const p of s.cupPoses) p.tumble = 0
      settle(s.globe)
      settle(s.cup)
    }
    invalidate()
  }, [inCup, reduced, invalidate])

  const dispense = () => {
    const t = turn.current
    turn.current = { from: knob.current?.rotation.z ?? t.to, to: t.to - (Math.PI * 2) / 5, t: reduced ? 1 : 0 }
    if (reduced && knob.current) knob.current.rotation.z = turn.current.to
    play('knob-click', 0.7)
    send({ type: 'dispense', kind })
    invalidate()
  }
  useDispenseKey(index, dispense)
  hold.turners[index] = dispense

  // Press to start dispensing; held, it keeps going, from whichever dispenser the pointer is over.
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    hold.down(e.pointerId, index)
  }
  const onOver = (e: ThreeEvent<PointerEvent>) => hold.over(e.pointerId, index)
  const onOut = (e: ThreeEvent<PointerEvent>) => hold.out(e.pointerId, index)

  useFrame((state, dt) => {
    let moving = false
    const s = sim.current!
    const t = turn.current
    if (t.t < 1 && knob.current) {
      t.t = Math.min(1, t.t + Math.min(dt, 0.1) / TURN_S)
      const k = 1 - Math.pow(1 - t.t, 3)
      knob.current.rotation.z = t.from + (t.to - t.from) * k
      moving = true
    }
    const now = performance.now() / 1000
    // One a frame at most, so even a slow frame rate drops them one after another.
    if (s.pending.length > 0 && s.pending[0].at <= now) {
      s.pending.shift()
      launch()
    }
    if (s.pending.length > 0) moving = true
    const step = Math.min(dt, 0.1)
    if (stepWorld(s.globe, step)) moving = true
    if (stepWorld(s.cup, step)) moving = true
    s.cup.bodies.forEach((b, k) => {
      // Each charm is heard as it lands in the cup.
      if (b.entered && !s.heard.has(b) && b.p[1] < CUP_H * 0.7) {
        s.heard.add(b)
        // A stream of charms is heard at a limited rate, so it never gets loud.
        if (dropHeard(lastDropHeard, now, Math.random())) {
          lastDropHeard = now
          playAny(DROP_SOUNDS, 0.4 + Math.random() * 0.1, (spot[0] / 2.4) * 0.6, 0.93 + Math.random() * 0.14)
        }
      }
      const pose = s.cupPoses[k]
      if (pose.tumble === 0) return
      // Turning over in the air, then easing back to lie flat once it is in the cup.
      pose.tumble = b.entered ? Math.max(0, pose.tumble - step * 7) : pose.tumble + step * 5
      if (b.asleep) pose.tumble = 0
      moving = true
    })
    if (globeMesh.current) writeInstances(globeMesh.current, kind, s.globe.bodies, s.globePoses, heapTone)
    if (cupMesh.current) writeInstances(cupMesh.current, kind, s.cup.bodies, s.cupPoses, cupTone)
    // The charms step's finish: each cup gives a small, springy bounce, then the charms in it lift
    // out in a soft arc up and away, as if collected (the next step takes them on).
    const beat = useBuild.getState().beat
    const cb = cupBounce.current
    if (cb) {
      if (beat?.from === 'charms' && !reduced) {
        const p = beatProgress(beat, Date.now())
        const b = Math.sin(Math.min(1, p / 0.45) * Math.PI * 2) * (1 - Math.min(1, p / 0.45)) * 0.07
        cb.scale.set(1 + b * 0.5, 1 - b, 1 + b * 0.5)
        const lift = Math.max(0, (p - 0.4) / 0.6)
        const e = lift * lift * (3 - 2 * lift)
        cb.children[1]?.position.set(e * 0.25, e * 0.75, -e * 0.25)
        cb.children[1]?.scale.setScalar(1 - e * 0.55)
        state.invalidate()
      } else {
        // Moved on (the scene easing out): the charms stay gathered up; back on this step, in the cup.
        const gone = useBuild.getState().build.step !== 'charms' && !reduced
        cb.scale.set(1, 1, 1)
        cb.children[1]?.position.set(gone ? 0.25 : 0, gone ? 0.75 : 0, gone ? -0.25 : 0)
        cb.children[1]?.scale.setScalar(gone ? 0.45 : 1)
      }
    }
    if (moving) state.invalidate()
  })

  return (
    <group position={[spot[0], TRAY_TOP, spot[1]]}>
      {/* One plain hit target for the whole dispenser and its cup. */}
      <mesh position={[0, 0.7, 0.05]} visible={false} onPointerDown={onDown} onPointerOver={onOver} onPointerOut={onOut}>
        <cylinderGeometry args={[0.5, 0.5, 1.45, 12]} />
      </mesh>
      {/* Soft baked contact shadows on the board, like diffuse daylight, instead of the key light's hard ones. */}
      <mesh geometry={SOFT_SHADOW} material={SOFT_SHADOW_MATERIAL} position={[0.04, 0.002, BASE_Z + 0.05]} scale={[BASE_R * 2.7, 1, BASE_R * 2.7]} raycast={NO_RAYCAST} renderOrder={1} />
      <mesh geometry={SOFT_SHADOW} material={SOFT_SHADOW_MATERIAL} position={[0.03, 0.002, CUP_Z + 0.04]} scale={[CUP_TOP_R * 2.6, 1, CUP_TOP_R * 2.6]} raycast={NO_RAYCAST} renderOrder={1} />
      <mesh geometry={BASE_GEOMETRY} material={BODY} position={[0, 0, BASE_Z]} raycast={NO_RAYCAST} />
      <instancedMesh ref={globeMesh} args={[CHARM_GEOMETRY[kind], CHARM_MATERIAL[kind], IN_GLOBE_MAX]} raycast={NO_RAYCAST} frustumCulled={false} />
      <mesh geometry={GLOBE_GEOMETRY} material={GLASS} position={[0, GLOBE_Y, BASE_Z]} raycast={NO_RAYCAST} renderOrder={2} />
      <mesh geometry={LID_GEOMETRY} material={BODY} position={[0, GLOBE_Y + GLOBE_R + 0.015, BASE_Z]} raycast={NO_RAYCAST} />
      <mesh ref={knob} geometry={KNOB_GEOMETRY} material={KNOB} position={[0, KNOB_Y, BASE_Z + BASE_R * 0.92 + 0.03]} raycast={NO_RAYCAST} />
      {/* The chute: a short spout under the knob, with a dark mouth the charms come out of. */}
      <RoundedBox args={[0.2, 0.09, 0.1]} radius={0.03} position={[0, CHUTE_Y, CHUTE_Z - 0.04]} material={CHUTE_MATERIAL} raycast={NO_RAYCAST} />
      <mesh position={[0, CHUTE_Y, CHUTE_Z + 0.012]} material={MOUTH_MATERIAL} raycast={NO_RAYCAST}>
        <planeGeometry args={[0.13, 0.045]} />
      </mesh>
      {/* The cup and the charms in it, bouncing about the cup's foot during the step's finish. */}
      <group position={[0, 0, CUP_Z]}>
        <group ref={cupBounce}>
          <mesh geometry={CUP_GEOMETRY} material={CUP_MATERIAL} raycast={NO_RAYCAST} renderOrder={2} />
          <group>
            <instancedMesh ref={cupMesh} args={[CHARM_GEOMETRY[kind], CHARM_MATERIAL[kind], MAX_CHARMS]} raycast={NO_RAYCAST} frustumCulled={false} position={[0, 0, -CUP_Z]} />
          </group>
        </group>
      </group>
    </group>
  )
}

type HoldApi = {
  /** Each dispenser's knob turn, by index. */
  turners: (() => void)[]
  down: (pointerId: number, index: number) => void
  over: (pointerId: number, index: number) => void
  out: (pointerId: number, index: number) => void
}

/**
 * Press and hold: the knob under the pointer turns at once and then every HOLD_EVERY_S while the
 * pointer stays down, from whichever dispenser it is over (see dispenseHold). Lifting the pointer,
 * anywhere, stops it; so do full cups. Works the same with a mouse, a trackpad or a finger: the
 * canvas keeps getting the moves (touch-action none), so moving onto another dispenser is seen.
 */
function useDispenseHold(): HoldApi {
  const invalidate = useThree((s) => s.invalidate)
  const state = useRef<{ id: number; hold: Hold } | null>(null)
  const api = useMemo<HoldApi>(
    () => ({
      turners: [],
      down: (id, index) => {
        if (state.current) return
        state.current = { id, hold: startHold(index, performance.now() / 1000) }
        invalidate()
      },
      over: (id, index) => {
        if (state.current?.id === id) holdOver(state.current.hold, index, performance.now() / 1000)
      },
      out: (id, index) => {
        const st = state.current
        if (st?.id === id && st.hold.target === index) holdOver(st.hold, null, performance.now() / 1000)
      },
    }),
    [invalidate],
  )
  useEffect(() => {
    const up = (e: PointerEvent) => {
      if (state.current?.id === e.pointerId) state.current = null
    }
    const stop = () => {
      state.current = null
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('blur', stop)
      state.current = null
    }
  }, [])
  useFrame((three) => {
    const st = state.current
    if (!st) return
    const b = useBuild.getState().build
    const can = b.step === 'charms' && !cupFull(b)
    if (!can) {
      // Full: let go, and the build moves on by itself.
      state.current = null
      return
    }
    const k = holdStep(st.hold, performance.now() / 1000, can)
    if (k !== null) api.turners[k]?.()
    three.invalidate()
  })
  return api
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
  const counts = useMemo(() => CHARM_KINDS.map((k) => cup.filter((c) => c === k).length), [cup])
  const hold = useDispenseHold()
  // Glints over the cups for the step's finish.
  const glintSpots = useMemo(() => layout.spots.map(([x, z]) => [x, TRAY_TOP + CUP_H * 0.35, z + CUP_Z] as [number, number, number]), [layout])
  // A little bigger than life, so the shelf fills the view like the other toys.
  return (
    <group scale={layout.scale}>
      <RoundedBox args={[layout.trayW, TRAY_TOP, layout.trayD]} radius={0.035} smoothness={3} position={[0, TRAY_TOP / 2, 0]} material={TRAY_MATERIAL} raycast={NO_RAYCAST} castShadow />
      {CHARM_KINDS.map((kind, i) => (
        <Dispenser key={kind} kind={kind} index={i} spot={layout.spots[i]} inCup={counts[i]} hold={hold} />
      ))}
      <Sparkles step="charms" spots={glintSpots} spread={CUP_TOP_R * 0.9} height={CUP_H * 0.9} count={20} />
    </group>
  )
}
