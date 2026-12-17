import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { TOY_META, type Toy } from '../lib/toys'
import { COOKIE } from './cookie'
import { createFurMaterial, surfaceColors } from './surfaces'

/** Shells on a roomy screen, and on a small one (phones) where fill rate is tighter. */
const SHELLS_DESKTOP = 28
const SHELLS_SMALL = 18
const SMALL_SCREEN_PX = 700

const ndc = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const

/** World-space box on the floor that the camera can see, so the rug (and its fill) is no larger. */
function floorFootprint(camera: THREE.Camera): { cx: number; cz: number; w: number; d: number } {
  camera.updateMatrixWorld()
  const origin = new THREE.Vector3()
  const dir = new THREE.Vector3()
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const [x, y] of ndc) {
    origin.setFromMatrixPosition(camera.matrixWorld)
    dir.set(x, y, 0.5).unproject(camera).sub(origin).normalize()
    // Rays that would miss the floor (never with this camera) stop at a generous distance.
    const t = dir.y < -0.05 ? -origin.y / dir.y : 40
    const px = origin.x + dir.x * t
    const pz = origin.z + dir.z * t
    minX = Math.min(minX, px)
    maxX = Math.max(maxX, px)
    minZ = Math.min(minZ, pz)
    maxZ = Math.max(maxZ, pz)
  }
  // A small margin: the fibres lean, and the shells rise toward the camera.
  const m = 0.4
  return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, w: maxX - minX + 2 * m, d: maxZ - minZ + 2 * m }
}

export function Fur({ light, toy, time }: { light: THREE.SpotLight; toy: Toy; time: { value: number } }) {
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const shells = Math.min(size.width, size.height) < SMALL_SCREEN_PX ? SHELLS_SMALL : SHELLS_DESKTOP

  const material = useMemo(() => {
    const m = createFurMaterial({ light, cookie: COOKIE })
    m.uniforms.uTime = time
    return m
  }, [light, time])
  const mesh = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const im = new THREE.InstancedMesh(geo, material, SHELLS_DESKTOP)
    im.frustumCulled = false
    im.renderOrder = -1
    return im
  }, [material])

  useEffect(() => {
    mesh.count = shells
    material.uniforms.uCount.value = shells
    invalidate()
  }, [mesh, material, shells, invalidate])

  // Size the rug to what the camera sees, whenever the camera moves or the view changes shape.
  const seen = useMemo(() => ({ pos: new THREE.Vector3(NaN, 0, 0), aspect: NaN }), [mesh])
  useFrame(({ camera: cam }) => {
    const aspect = (cam as THREE.PerspectiveCamera).aspect
    if (seen.pos.equals(cam.position) && seen.aspect === aspect) return
    seen.pos.copy(cam.position)
    seen.aspect = aspect
    const box = floorFootprint(cam)
    mesh.position.set(box.cx, 0, box.cz)
    mesh.scale.set(box.w, 1, box.d)
  })

  useEffect(() => {
    surfaceColors(TOY_META[toy].tint, material.uniforms.uBase.value, material.uniforms.uWall.value)
    material.uniforms.uFoot.value = TOY_META[toy].footprint
    invalidate()
  }, [toy, material, invalidate])

  useEffect(
    () => () => {
      mesh.geometry.dispose()
      material.dispose()
    },
    [mesh, material],
  )

  return <primitive object={mesh} />
}
