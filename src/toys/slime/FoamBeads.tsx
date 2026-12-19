import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { shownAt, type JellyField } from '../../lib/jellyField'
import { beadLayout } from '../../lib/foamBeads'
import { rideOn } from '../../lib/diySlime'
import { NO_RAYCAST } from './charms'

/*
  Crunchy slime: tiny foam beads packed over the top, half sunk in, riding the heightfield, so a
  press dimples the beaded surface and a drag parts it. One instanced mesh; laid out again only
  when the surface changes.
*/

const BEAD_SPACING = 0.078
export const BEAD_GEOMETRY = new THREE.SphereGeometry(1, 8, 6)
/** Soft, slightly waxy foam: matte with a faint sheen, in two pale tones of the base. */
export const BEAD_MATERIAL = new THREE.MeshPhysicalMaterial({ roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#ffffff'), clearcoat: 0.2, clearcoatRoughness: 0.5 })
export const BEAD_TONES = ['#fbf4f2', '#f6dfe4', '#f2e9ea'].map((c) => new THREE.Color(c))

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()

export function FoamBeads({ field, fieldVersion, radius }: { field: JellyField; fieldVersion: MutableRefObject<number>; radius: number }) {
  const invalidate = useThree((s) => s.invalidate)
  const beads = useMemo(() => beadLayout(radius, BEAD_SPACING), [radius])
  const mesh = useRef<THREE.InstancedMesh>(null)
  const laidOut = useRef(-1)

  useEffect(() => {
    const m = mesh.current
    if (!m) return
    beads.forEach((b, i) => m.setColorAt(i, BEAD_TONES[Math.floor(b.tone * BEAD_TONES.length) % BEAD_TONES.length]))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    laidOut.current = -1
    invalidate()
  }, [beads, invalidate])

  useFrame(() => {
    const m = mesh.current
    if (!m || laidOut.current === fieldVersion.current) return
    laidOut.current = fieldVersion.current
    const height = (x: number, z: number) => shownAt(field, x, z)
    beads.forEach((b, i) => {
      const r = rideOn(height, b.x, b.z, 0.04)
      // Half sunk into the jelly; squashed a touch along the surface's normal.
      _q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, _p.set(r.nx, r.ny, r.nz))
      _m.compose(_p.set(b.x + r.nx * b.r * 0.2, r.y + r.ny * b.r * 0.2, b.z + r.nz * b.r * 0.2), _q, _s.set(b.r, b.r * 0.85, b.r))
      m.setMatrixAt(i, _m)
    })
    m.count = beads.length
    m.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={mesh} args={[BEAD_GEOMETRY, BEAD_MATERIAL, beads.length]} raycast={NO_RAYCAST} frustumCulled={false} />
}
