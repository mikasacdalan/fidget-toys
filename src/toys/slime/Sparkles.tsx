import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { beatProgress, type Beat } from '../../lib/stepBeat'
import { rng, type Step } from '../../lib/diySlime'
import { useBuild } from '../../state/build'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { NO_RAYCAST } from './charms'

/** A soft four-point glint, facing the camera. */
const GLINT = (() => {
  const s = new THREE.Shape()
  const n = 8
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2
    const r = k % 2 === 0 ? 1 : 0.22
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (k === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  return new THREE.ShapeGeometry(s)
})()
const GLINT_MATERIAL = new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })

/**
 * A few quiet glints twinkling over a step's result during its finish beat: each fades up and
 * away at its own moment, turning a little. Nothing runs (or draws) outside the beat, and none
 * show with reduced motion.
 */
export function Sparkles({ step, spots, spread, height = 0.15, count = 14, size = 0.035 }: { step: Step; spots: readonly [number, number, number][]; spread: number; height?: number; count?: number; size?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const reduced = useReducedMotion()
  const glints = useMemo(() => {
    const rand = rng(spots.length * 131 + count)
    return Array.from({ length: count }, (_, i) => {
      const [cx, cy, cz] = spots[i % spots.length]
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(rand()) * spread
      return { x: cx + Math.cos(a) * r, y: cy + rand() * height, z: cz + Math.sin(a) * r, at: rand() * 0.55, life: 0.3 + rand() * 0.2, size: size * (0.6 + rand() * 0.8), spin: rand() * Math.PI }
    })
  }, [spots, spread, height, count, size])
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const qz = useMemo(() => new THREE.Quaternion(), [])
  const p = useMemo(() => new THREE.Vector3(), [])
  const s = useMemo(() => new THREE.Vector3(), [])
  const z = useMemo(() => new THREE.Vector3(0, 0, 1), [])
  useFrame((state) => {
    const m = mesh.current
    if (!m) return
    const beat: Beat = useBuild.getState().beat
    const on = !reduced && beat !== null && beat.from === step
    m.visible = on
    if (!on) return
    const t = beatProgress(beat, Date.now())
    // Glints face the camera (undoing the parents' turn).
    m.parent?.getWorldQuaternion(q).invert()
    q.multiply(state.camera.quaternion)
    let n = 0
    for (const g of glints) {
      const k = (t - g.at) / g.life
      if (k <= 0 || k >= 1) continue
      const bump = Math.sin(Math.PI * k)
      qz.setFromAxisAngle(z, g.spin + k * 1.2)
      m4.compose(p.set(g.x, g.y + k * 0.05, g.z), q.clone().multiply(qz), s.setScalar(g.size * bump))
      m.setMatrixAt(n++, m4)
    }
    m.count = n
    m.instanceMatrix.needsUpdate = true
    state.invalidate()
  })
  return <instancedMesh ref={mesh} args={[GLINT, GLINT_MATERIAL, count]} raycast={NO_RAYCAST} frustumCulled={false} renderOrder={5} visible={false} />
}
