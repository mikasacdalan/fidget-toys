import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { TOY_META, type Floor, type Toy } from '../lib/toys'
import { useLive } from '../state/live'
import { createFurMaterial, createFurUniforms, furColor } from './surfaces'

/*
  The rug under the toys, baked. The camera is fixed and the rug never moves, so it is drawn once
  into a texture that the scene shows as its background (a single flat quad). After that, each
  frame only draws the toy. It is drawn again only when the toy (or the slime's step, which
  changes what stands on the rug), the canvas size or pixel ratio, or the quality level changes.

  The toys rest on top of the pile: nothing is drawn back over them. The bake presses the pile
  flat under the toy's foot and darkens it softly where the base meets it (contact occlusion).
*/

/** Shells for the rug: plenty on a full bake, fewer under low quality. */
const SHELLS = 32
const SHELLS_LOW = 16
/** Low quality bakes at this share of the canvas resolution. */
const LOW_SCALE = 0.5
/** Never bake more pixels than this (a big retina window): the soft rug scales up without showing it. */
const MAX_BAKE_PX = 2_400_000

const ndc = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const

/** World-space box on the floor that the camera sees, plus a margin for leaning fibres. */
function floorFootprint(camera: THREE.Camera, margin: number): { cx: number; cz: number; w: number; d: number } {
  camera.updateMatrixWorld()
  const origin = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)
  const dir = new THREE.Vector3()
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const [x, y] of ndc) {
    dir.set(x, y, 0.5).unproject(camera).sub(origin).normalize()
    const t = dir.y < -0.05 ? -origin.y / dir.y : 40
    minX = Math.min(minX, origin.x + dir.x * t)
    maxX = Math.max(maxX, origin.x + dir.x * t)
    minZ = Math.min(minZ, origin.z + dir.z * t)
    maxZ = Math.max(maxZ, origin.z + dir.z * t)
  }
  return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, w: maxX - minX + 2 * margin, d: maxZ - minZ + 2 * margin }
}

function createResources() {
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const furUniforms = createFurUniforms()
  const furMaterial = createFurMaterial(furUniforms)
  const shells = new THREE.InstancedMesh(plane, furMaterial, SHELLS)
  shells.frustumCulled = false
  const floorScene = new THREE.Scene()
  floorScene.add(shells)
  const bg = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace })
  const dispose = () => {
    plane.dispose()
    furMaterial.dispose()
    shells.dispose()
    bg.dispose()
  }
  return { furUniforms, shells, floorScene, bg, dispose }
}

const CLEAR = new THREE.Color()

export function Backdrop({ toy, floor }: { toy: Toy; floor: Floor }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const invalidate = useThree((s) => s.invalidate)
  const lowQuality = useLive((s) => s.lowQuality)
  const res = useMemo(createResources, [])
  const dirty = useRef(true)

  useEffect(
    () => () => {
      if (scene.background === res.bg.texture) scene.background = null
      res.dispose()
    },
    [scene, res],
  )

  // Bake on the next frame (after the camera rig has placed the camera for this size).
  useEffect(() => {
    dirty.current = true
    invalidate()
  }, [toy, floor.hx, floor.hz, floor.r, floor.contact, size.width, size.height, dpr, lowQuality, invalidate])

  useFrame(() => {
    if (!dirty.current) return
    dirty.current = false
    const buf = gl.getDrawingBufferSize(new THREE.Vector2())
    const scale = Math.min(lowQuality ? LOW_SCALE : 1, Math.sqrt(MAX_BAKE_PX / (buf.x * buf.y)))
    res.bg.setSize(Math.max(1, Math.round(buf.x * scale)), Math.max(1, Math.round(buf.y * scale)))

    const meta = TOY_META[toy]
    const box = floorFootprint(camera, 0.8)
    res.shells.position.set(box.cx, 0, box.cz)
    res.shells.scale.set(box.w, 1, box.d)
    const count = lowQuality ? SHELLS_LOW : SHELLS
    res.shells.count = count
    res.furUniforms.uCount.value = count
    res.furUniforms.uFootHalf.value.set(floor.hx, floor.hz)
    res.furUniforms.uFootR.value = floor.r
    res.furUniforms.uAO.value = floor.contact
    furColor(meta.tint, res.furUniforms.uBase.value)

    const prevTarget = gl.getRenderTarget()
    const prevClear = gl.getClearColor(CLEAR.clone())
    const prevAlpha = gl.getClearAlpha()
    const prevAutoClear = gl.autoClear
    gl.autoClear = true
    gl.setRenderTarget(res.bg)
    gl.setClearColor(furColor(meta.tint, CLEAR).multiplyScalar(0.4), 1)
    gl.render(res.floorScene, camera)
    gl.setRenderTarget(prevTarget)
    gl.setClearColor(prevClear, prevAlpha)
    gl.autoClear = prevAutoClear
    scene.background = res.bg.texture
  })

  return null
}
