import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { surfaceAt, type JellyField } from '../../lib/jellyField'
import {
  BLOBS_PER_DRIZZLE,
  charmsLeft,
  drizzleBlobs,
  FLAKES_PER_SPRINKLE,
  glitterFlakes,
  MAX_DRIZZLES,
  MAX_SPRINKLES,
  rideOn,
} from '../../lib/diySlime'
import { SLIME } from '../../lib/slimeTextures'
import { play, playAny } from '../../audio/sounds'
import { useBuild } from '../../state/build'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { CHARM_GEOMETRY, CHARM_MATERIAL, NO_RAYCAST } from './charms'

/*
  Glitter, syrup drizzle and charms on the slime. They all ride the jelly's heightfield: whenever
  it changes (a press, a drag, the slow relax), their heights and tilts are worked out again from
  the field, once per frame at most. At rest nothing runs.
*/

/** Charms on the slime are a little bigger than in the dispensers, and sit partly sunk in. */
const CHARM_SCALE = 1.35
const CHARM_SINK = 0.012
const FALL_S = 0.42
const FALL_FROM = 1.3
const DRIZZLE_S = 0.55
const SHAKE_S = 0.6
const SPRINKLE_DELAY_MS = 160

/*
  Every topping material is in the transparent pass while staying fully opaque: the clear jelly's
  see-through (transmission) pass only draws opaque objects, so they are not refracted into a
  ghostly double beside themselves.
*/
/** Muted glitter: champagne, silver and a faint rose, all metallic so the flakes catch the light. */
const GLITTER_TONES = ['#e6d3a6', '#ecebe6', '#ecd2d8'].map((c) => new THREE.Color(c))
const FLAKE_GEOMETRY = new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2)
// Half metallic with a faint glow of its own: fully metallic flakes mirror the dark of the studio
// and read as grey specks on the pale bases.
const FLAKE_MATERIAL = new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.2, envMapIntensity: 1.8, emissive: '#4a453c', side: THREE.DoubleSide, transparent: true })
const BLOB_GEOMETRY = new THREE.SphereGeometry(1, 12, 8)
const BLOB_MATERIAL = new THREE.MeshPhysicalMaterial({ color: '#c78a90', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true })
const TUBE_GLASS = new THREE.MeshPhysicalMaterial({ color: '#f3f9f9', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.3, depthWrite: false })
const TUBE_FILL = new THREE.MeshStandardMaterial({ color: '#d9c79f', metalness: 0.7, roughness: 0.35, transparent: true })
const TUBE_CAP = new THREE.MeshStandardMaterial({ color: '#f1eee8', roughness: 0.5, transparent: true })

/** Short-lived animation state shared by the tap handler and the renderer. */
const fx = {
  charmBorn: new Map<number, number>(),
  drizzleBorn: new Map<number, number>(),
  shake: null as null | { x: number; z: number; born: number },
}
const nowS = () => performance.now() / 1000

/** What a tap on the slime does during the toppings step, for the current tool. */
export function useToppingTap() {
  const invalidate = useThree((s) => s.invalidate)
  const reduced = useReducedMotion()
  return (x: number, z: number) => {
    const { build, tool, send } = useBuild.getState()
    const sounds = SLIME[build.material ?? 'glossy'].sounds
    if (tool === 'charms') {
      if (charmsLeft(build).length === 0) return
      fx.charmBorn.set(build.placed.length, reduced ? -Infinity : nowS())
      send({ type: 'dropCharm', x, z })
      window.setTimeout(() => playAny(sounds.press, 0.45), reduced ? 0 : FALL_S * 900)
    } else if (tool === 'glitter') {
      if (build.sprinkles.length >= MAX_SPRINKLES) return
      if (!reduced) fx.shake = { x, z, born: nowS() }
      play('glitter-shake', 0.6)
      const seed = Math.floor(Math.random() * 1e9)
      window.setTimeout(() => send({ type: 'sprinkle', x, z, seed }), reduced ? 0 : SPRINKLE_DELAY_MS)
    } else {
      if (build.drizzles.length >= MAX_DRIZZLES) return
      fx.drizzleBorn.set(build.drizzles.length, reduced ? -Infinity : nowS())
      send({ type: 'drizzle', x, z, seed: Math.floor(Math.random() * 1e9) })
      playAny(sounds.release, 0.6)
    }
    invalidate()
  }
}

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _n = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _e = new THREE.Euler()
const UP = new THREE.Vector3(0, 1, 0)

export function Toppings({ field, fieldVersion }: { field: JellyField; fieldVersion: MutableRefObject<number> }) {
  const build = useBuild((s) => s.build)
  const invalidate = useThree((s) => s.invalidate)
  const flakes = useMemo(() => glitterFlakes(build.sprinkles), [build.sprinkles])
  const blobs = useMemo(() => drizzleBlobs(build.drizzles), [build.drizzles])
  const flakeMesh = useRef<THREE.InstancedMesh>(null)
  const blobMesh = useRef<THREE.InstancedMesh>(null)
  const charmMeshes = useRef<(THREE.Mesh | null)[]>([])
  const tube = useRef<THREE.Group>(null)
  const laidOut = useRef(-1)
  const height = useMemo(() => (x: number, z: number) => surfaceAt(field, x, z), [field])

  // Flake colours only change when glitter is added.
  useEffect(() => {
    const m = flakeMesh.current
    if (!m) return
    flakes.forEach((f, i) => m.setColorAt(i, GLITTER_TONES[Math.floor(f.tone * GLITTER_TONES.length) % GLITTER_TONES.length]))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [flakes])

  // After every render (new toppings, or new meshes after a hot reload), lay everything out again
  // on the next frame.
  useEffect(() => {
    laidOut.current = -1
    invalidate()
  })

  // Start over (or leaving the tub) forgets pending animations.
  useEffect(
    () => () => {
      fx.charmBorn.clear()
      fx.drizzleBorn.clear()
      fx.shake = null
    },
    [],
  )

  useFrame((state) => {
    const now = nowS()
    let animating = false

    // The glitter tube, tipped over the slime and shaken for a moment.
    if (tube.current) {
      const sh = fx.shake
      const s = sh ? (now - sh.born) / SHAKE_S : 1
      tube.current.visible = s < 1
      if (sh && s < 1) {
        const lift = Math.sin(Math.PI * Math.min(s * 1.6, 1))
        tube.current.position.set(sh.x + 0.25, height(sh.x, sh.z) + 0.55 + 0.2 * lift, sh.z)
        tube.current.rotation.set(0, 0, 2.3 + 0.25 * Math.sin(s * Math.PI * 8) * (1 - s))
        animating = true
      } else fx.shake = null
    }

    for (const t of fx.charmBorn.values()) if (now - t < FALL_S) animating = true
    for (const t of fx.drizzleBorn.values()) if (now - t < DRIZZLE_S) animating = true
    if (!animating && laidOut.current === fieldVersion.current) {
      return
    }
    laidOut.current = fieldVersion.current

    const fm = flakeMesh.current
    if (fm) {
      flakes.forEach((f, i) => {
        const r = rideOn(height, f.x, f.z)
        // Each flake lies on the surface with a small tilt of its own, so they glint one by one.
        _q.setFromUnitVectors(UP, _n.set(r.nx, r.ny, r.nz))
        _q2.setFromEuler(_e.set(Math.sin(f.rot * 3) * 0.35, f.rot, Math.cos(f.rot * 5) * 0.35))
        _m.compose(_p.set(f.x, r.y + 0.004, f.z), _q.multiply(_q2), _s.setScalar(f.size))
        fm.setMatrixAt(i, _m)
      })
      fm.count = flakes.length
      fm.instanceMatrix.needsUpdate = true
    }

    const bm = blobMesh.current
    if (bm) {
      blobs.forEach((b, i) => {
        const d = Math.floor(i / BLOBS_PER_DRIZZLE)
        const k = (i % BLOBS_PER_DRIZZLE) / BLOBS_PER_DRIZZLE
        const born = fx.drizzleBorn.get(d) ?? -Infinity
        const shown = THREE.MathUtils.clamp(((now - born) / DRIZZLE_S - k) * 6, 0, 1)
        const r = rideOn(height, b.x, b.z)
        _q.setFromUnitVectors(UP, _n.set(r.nx, r.ny, r.nz))
        _m.compose(_p.set(b.x, r.y + b.r * 0.12, b.z), _q, _s.set(b.r * shown, b.r * 0.32 * shown + 1e-4, b.r * shown))
        bm.setMatrixAt(i, _m)
      })
      bm.count = blobs.length
      bm.instanceMatrix.needsUpdate = true
    }

    build.placed.forEach((c, i) => {
      const m = charmMeshes.current[i]
      if (!m) return
      const r = rideOn(height, c.x, c.z, 0.06)
      const born = fx.charmBorn.get(i) ?? -Infinity
      const s = Math.min(1, (now - born) / FALL_S)
      _q.setFromUnitVectors(UP, _n.set(r.nx, r.ny, r.nz))
      _q2.setFromAxisAngle(UP, c.rot + (1 - s) * 2)
      m.quaternion.copy(_q).multiply(_q2)
      // Falling in from above, speeding up, then resting partly sunk in the surface.
      m.position.set(c.x, r.y + CHARM_SINK + (1 - s * s) * FALL_FROM, c.z)
    })

    if (animating) state.invalidate()
  })

  return (
    <group>
      <instancedMesh ref={flakeMesh} args={[FLAKE_GEOMETRY, FLAKE_MATERIAL, MAX_SPRINKLES * FLAKES_PER_SPRINKLE]} raycast={NO_RAYCAST} frustumCulled={false} count={flakes.length} />
      <instancedMesh ref={blobMesh} args={[BLOB_GEOMETRY, BLOB_MATERIAL, MAX_DRIZZLES * BLOBS_PER_DRIZZLE]} raycast={NO_RAYCAST} frustumCulled={false} count={blobs.length} />
      {build.placed.map((c, i) => (
        <mesh
          key={i}
          ref={(m) => {
            charmMeshes.current[i] = m
          }}
          geometry={CHARM_GEOMETRY[c.kind]}
          material={CHARM_MATERIAL[c.kind]}
          scale={CHARM_SCALE}
          raycast={NO_RAYCAST}
          castShadow
        />
      ))}
      <group ref={tube} visible={false}>
        {/* A tall clear tube of glitter, its cap pointing down over the slime. */}
        <mesh material={TUBE_FILL} position={[0, -0.05, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.07, 0.07, 0.45, 16]} />
        </mesh>
        <mesh material={TUBE_GLASS} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.085, 0.085, 0.62, 20]} />
        </mesh>
        <mesh material={TUBE_CAP} position={[0, 0.34, 0]} raycast={NO_RAYCAST}>
          <cylinderGeometry args={[0.09, 0.09, 0.07, 20]} />
        </mesh>
      </group>
    </group>
  )
}
