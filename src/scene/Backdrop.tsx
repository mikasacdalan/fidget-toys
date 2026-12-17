import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { TOY_META, type Toy } from '../lib/toys'
import { useLive } from '../state/live'
import type { Surface } from '../state/store'
import { createFurMaterial, createFurUniforms, createTableMaterial, furColor, tableColor } from './surfaces'

/*
  The surface under the toys, baked. The camera is fixed and the rug and table never move, so the
  surface is drawn once into a texture that the scene shows as its background (a single flat
  quad). After that, each frame only draws the toy. It is drawn again only when the toy, the
  surface, the canvas size or pixel ratio, or the quality level changes.

  On the fur, a second small bake keeps only the fibres that stand in front of the toy's foot
  (a short cylinder stands in for the toy, and a stencil keeps the pass inside it). Those are drawn
  back over the toy, so it sinks into the pile instead of sitting on a picture of it.
*/

/** Shells for the rug: plenty on a full bake, fewer under low quality. */
const SHELLS = 32
const SHELLS_LOW = 16
/** Low quality bakes at this share of the canvas resolution. */
const LOW_SCALE = 0.5
/** Never bake more pixels than this (a big retina window): the soft rug scales up without showing it. */
const MAX_BAKE_PX = 2_400_000
/** Height of the stand-in for a toy: taller than any fibre, so only fibres in front of the toy pass. */
const FOOT_H = 0.35
/** The overlay is on its own layer, so contact shadows and the shadow map never see it. */
export const OVERLAY_LAYER = 1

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

// Pushed to the very back of the depth range and drawn only where it is *behind* what is there:
// so it lands on the toy (which wrote depth) and never on the bare background, which already
// has these fibres in it.
const OVERLAY_VERT = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w * 0.999999;
}
`
const OVERLAY_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uRes;
void main() {
  gl_FragColor = texture2D(uMap, gl_FragCoord.xy / uRes);
  #include <colorspace_fragment>
}
`

function createResources() {
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const furUniforms = createFurUniforms()
  const furMaterial = createFurMaterial(furUniforms)
  const furOverlayMaterial = createFurMaterial(furUniforms, true)
  const shells = new THREE.InstancedMesh(plane, furMaterial, SHELLS)
  shells.frustumCulled = false
  const tableMaterial = createTableMaterial()
  const table = new THREE.Mesh(plane, tableMaterial)
  table.frustumCulled = false

  // The toy's foot: writes depth and marks the stencil, never colour.
  const footGeometry = new THREE.CylinderGeometry(1, 1, FOOT_H, 96, 1, false).translate(0, FOOT_H / 2, 0)
  const footMaterial = new THREE.MeshBasicMaterial({ colorWrite: false })
  footMaterial.stencilWrite = true
  footMaterial.stencilRef = 1
  footMaterial.stencilFunc = THREE.AlwaysStencilFunc
  footMaterial.stencilZPass = THREE.ReplaceStencilOp
  const foot = new THREE.Mesh(footGeometry, footMaterial)

  const floorScene = new THREE.Scene()
  floorScene.add(shells, table, foot)

  const bg = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace })
  const over = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, stencilBuffer: true, colorSpace: THREE.SRGBColorSpace })

  // Drawn in the main scene, after the toy: the same stand-in cylinder, showing the overlay bake at
  // screen position, only over the toy. Premultiplied, since the bake blends onto a clear target.
  const overlayMaterial = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: over.texture }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: OVERLAY_VERT,
    fragmentShader: OVERLAY_FRAG,
    transparent: true,
    depthTest: true,
    depthFunc: THREE.GreaterDepth,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    toneMapped: false,
  })
  const overlay = new THREE.Mesh(footGeometry, overlayMaterial)
  overlay.renderOrder = 10
  overlay.layers.set(OVERLAY_LAYER)
  overlay.raycast = () => null

  const dispose = () => {
    plane.dispose()
    footGeometry.dispose()
    furMaterial.dispose()
    furOverlayMaterial.dispose()
    tableMaterial.dispose()
    footMaterial.dispose()
    overlayMaterial.dispose()
    shells.dispose()
    bg.dispose()
    over.dispose()
  }

  return { furUniforms, furMaterial, furOverlayMaterial, shells, table, tableMaterial, foot, floorScene, bg, over, overlay, overlayMaterial, dispose }
}

const CLEAR = new THREE.Color()
const _p = new THREE.Vector3()

/**
 * Pixel box (in a w × h target) that can hold fibres standing in front of a toy of radius `foot`:
 * the front half of a ring round it, from the floor up to the tallest fibre. Behind the toy no fibre
 * can be in front of it, so the overlay pass only needs this band, not the whole screen.
 */
function frontBand(camera: THREE.Camera, foot: number, top: number, w: number, h: number): THREE.Vector4 {
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (let k = 0; k <= 24; k++) {
    const a = (Math.PI * k) / 24
    for (const y of [0, top]) {
      _p.set(Math.cos(a) * foot, y, Math.sin(a) * foot).project(camera)
      x0 = Math.min(x0, _p.x)
      x1 = Math.max(x1, _p.x)
      y0 = Math.min(y0, _p.y)
      y1 = Math.max(y1, _p.y)
    }
  }
  const px = (v: number, size: number) => Math.min(size, Math.max(0, Math.round(((v + 1) / 2) * size)))
  const m = 4
  const left = Math.max(0, px(x0, w) - m)
  const bottom = Math.max(0, px(y0, h) - m)
  return new THREE.Vector4(left, bottom, Math.min(w, px(x1, w) + m) - left, Math.min(h, px(y1, h) + m) - bottom)
}

export function Backdrop({ toy, surface }: { toy: Toy; surface: Surface }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const invalidate = useThree((s) => s.invalidate)
  const lowQuality = useLive((s) => s.lowQuality)
  const flipping = useLive((s) => s.popitFlipping)
  const res = useMemo(createResources, [])
  const dirty = useRef(true)

  useEffect(() => {
    camera.layers.enable(OVERLAY_LAYER)
  }, [camera])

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
  }, [toy, surface, size.width, size.height, dpr, lowQuality, invalidate])

  useFrame(() => {
    if (!dirty.current) return
    dirty.current = false
    const buf = gl.getDrawingBufferSize(new THREE.Vector2())
    const scale = Math.min(lowQuality ? LOW_SCALE : 1, Math.sqrt(MAX_BAKE_PX / (buf.x * buf.y)))
    const w = Math.max(1, Math.round(buf.x * scale))
    const h = Math.max(1, Math.round(buf.y * scale))
    res.bg.setSize(w, h)
    res.over.setSize(w, h)
    res.overlayMaterial.uniforms.uRes.value.copy(buf)

    const tint = TOY_META[toy].tint
    const fur = surface === 'fur'
    const box = floorFootprint(camera, fur ? 0.8 : 0.1)
    for (const m of [res.shells, res.table]) {
      m.position.set(box.cx, 0, box.cz)
      m.scale.set(box.w, 1, box.d)
    }
    res.shells.visible = fur
    res.table.visible = !fur
    res.foot.visible = false
    const count = lowQuality ? SHELLS_LOW : SHELLS
    res.shells.count = count
    res.furUniforms.uCount.value = count
    res.furUniforms.uFoot.value = TOY_META[toy].footprint
    furColor(tint, res.furUniforms.uBase.value)
    tableColor(tint, res.tableMaterial.uniforms.uBase.value)

    const prevTarget = gl.getRenderTarget()
    const prevClear = gl.getClearColor(CLEAR.clone())
    const prevAlpha = gl.getClearAlpha()
    const prevAutoClear = gl.autoClear
    gl.autoClear = true

    // The surface itself.
    res.shells.material = res.furMaterial
    gl.setRenderTarget(res.bg)
    gl.setClearColor(furColor(tint, CLEAR).multiplyScalar(0.4), 1)
    gl.render(res.floorScene, camera)

    // Fibres in front of the toy, on a clear target: cleared whole, then drawn only in the band
    // in front of the toy where such fibres can be.
    if (fur) {
      const f = TOY_META[toy].footprint
      res.foot.visible = true
      res.foot.scale.set(f, 1, f)
      res.overlay.scale.set(f, 1, f)
      res.shells.material = res.furOverlayMaterial
      gl.setRenderTarget(res.over)
      gl.setClearColor(CLEAR.set(0, 0, 0), 0)
      gl.clear()
      res.over.scissor.copy(frontBand(camera, f, res.furUniforms.uLen.value * 1.3, w, h))
      res.over.scissorTest = true
      gl.setRenderTarget(res.over)
      gl.autoClear = false
      gl.render(res.floorScene, camera)
      gl.autoClear = true
      res.over.scissorTest = false
      res.foot.visible = false
      res.shells.material = res.furMaterial
    }

    gl.setRenderTarget(prevTarget)
    gl.setClearColor(prevClear, prevAlpha)
    gl.autoClear = prevAutoClear
    scene.background = res.bg.texture
  })

  return <primitive object={res.overlay} visible={surface === 'fur' && !(toy === 'popit' && flipping)} />
}
