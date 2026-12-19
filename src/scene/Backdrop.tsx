import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { TOY_META, type Floor, type Toy } from '../lib/toys'
import { useLive } from '../state/live'
import { useScene } from '../state/scene'
import { look } from '../lib/transition'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { createFurMaterial, createFurUniforms, furColor } from './surfaces'

/*
  The rug under the toys, baked. The camera is fixed and the rug never moves, so it is drawn once
  into a texture that a screen-filling quad draws behind everything (a single flat quad). After that, each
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

/** Layer the backdrop quads sit on: the main camera sees it, the contact shadow's camera does not. */
export const BACKDROP_LAYER = 1

/** Draws a mix of two bakes over the whole screen, with an opacity: the rug behind the toy, and
 * (on top, only during a transition) the rug again, to fade the toy in or out. */
function createQuad(order: number, transparent: boolean, plane: THREE.PlaneGeometry) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uA: { value: null }, uB: { value: null }, uMix: { value: 1 }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy * 2.0, 1.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uA;
      uniform sampler2D uB;
      uniform float uMix;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec4 c = mix(texture2D(uA, vUv), texture2D(uB, vUv), uMix);
        gl_FragColor = vec4(c.rgb, uOpacity);
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
    transparent,
    toneMapped: false,
  })
  const mesh = new THREE.Mesh(plane, material)
  mesh.frustumCulled = false
  mesh.renderOrder = order
  mesh.layers.set(BACKDROP_LAYER)
  mesh.raycast = () => {}
  return { mesh, material }
}

function createResources() {
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const furUniforms = createFurUniforms()
  const furMaterial = createFurMaterial(furUniforms)
  const shells = new THREE.InstancedMesh(plane, furMaterial, SHELLS)
  shells.frustumCulled = false
  const floorScene = new THREE.Scene()
  floorScene.add(shells)
  const makeTarget = () => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace })
  // The clean rug and the rug with the shown toy's footprint.
  const targets = [makeTarget(), makeTarget()]
  const quadPlane = new THREE.PlaneGeometry(1, 1)
  const back = createQuad(-1e6, false, quadPlane)
  const front = createQuad(1e6, true, quadPlane)
  front.mesh.visible = false
  const dispose = () => {
    plane.dispose()
    quadPlane.dispose()
    furMaterial.dispose()
    shells.dispose()
    targets.forEach((t) => t.dispose())
    back.material.dispose()
    front.material.dispose()
  }
  return { furUniforms, shells, floorScene, targets, back, front, dispose }
}

const CLEAR = new THREE.Color()

/**
 * Two bakes of the rug at the current view: a clean one with nothing standing on it, and one with the
 * shown toy's footprint (the pile pressed flat and darkened round its base). The quads draw a mix of
 * the two by how present the toy is, so while a toy fades or slides away its footprint fades with it
 * and no dark patch is ever left on the rug without a toy on it. A new scene is baked at the hidden
 * midpoint of a change, when only the clean rug shows, so it never pops.
 */
export function Backdrop({ toy, floor }: { toy: Toy; floor: Floor }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const invalidate = useThree((s) => s.invalidate)
  const lowQuality = useLive((s) => s.lowQuality)
  const reduced = useReducedMotion()
  const res = useMemo(createResources, [])
  const dirty = useRef(true)
  /** The view the clean rug was last baked at: it only needs baking again when that changes. */
  const cleanView = useRef('')

  useEffect(() => {
    camera.layers.enable(BACKDROP_LAYER)
    return () => res.dispose()
  }, [camera, res])

  // Bake on the next frame (after the camera rig has placed the camera for this size).
  useEffect(() => {
    dirty.current = true
    invalidate()
  }, [toy, floor.hx, floor.hz, floor.r, floor.contact, size.width, size.height, dpr, lowQuality, invalidate])

  useFrame(() => {
    const { back, front, targets } = res
    const [clean, scene] = targets
    if (dirty.current) {
      dirty.current = false
      const buf = gl.getDrawingBufferSize(new THREE.Vector2())
      const scale = Math.min(lowQuality ? LOW_SCALE : 1, Math.sqrt(MAX_BAKE_PX / (buf.x * buf.y)))
      const w = Math.max(1, Math.round(buf.x * scale))
      const h = Math.max(1, Math.round(buf.y * scale))
      const view = `${w}x${h}|${count(lowQuality)}`

      const box = floorFootprint(camera, 0.8)
      res.shells.position.set(box.cx, 0, box.cz)
      res.shells.scale.set(box.w, 1, box.d)
      const n = count(lowQuality)
      res.shells.count = n
      res.furUniforms.uCount.value = n
      furColor(RUG_TINT, res.furUniforms.uBase.value)

      const bake = (target: THREE.WebGLRenderTarget, f: Floor) => {
        target.setSize(w, h)
        res.furUniforms.uFootHalf.value.set(f.hx, f.hz)
        res.furUniforms.uFootR.value = f.r
        res.furUniforms.uAO.value = f.contact
        const prevTarget = gl.getRenderTarget()
        const prevClear = gl.getClearColor(CLEAR.clone())
        const prevAlpha = gl.getClearAlpha()
        const prevAutoClear = gl.autoClear
        gl.autoClear = true
        gl.setRenderTarget(target)
        gl.setClearColor(furColor(RUG_TINT, CLEAR).multiplyScalar(0.4), 1)
        gl.render(res.floorScene, camera)
        gl.setRenderTarget(prevTarget)
        gl.setClearColor(prevClear, prevAlpha)
        gl.autoClear = prevAutoClear
      }
      if (cleanView.current !== view) {
        cleanView.current = view
        bake(clean, NOTHING)
      }
      bake(scene, floor)
      for (const q of [back, front]) {
        q.material.uniforms.uA.value = clean.texture
        q.material.uniforms.uB.value = scene.texture
      }
    }
    // How present the toy is: its footprint on the rug fades with it, and the rug drawn again over the
    // toy fades the toy itself out and in.
    const alpha = look(useScene.getState().tr, reduced).alpha
    back.material.uniforms.uMix.value = alpha
    front.material.uniforms.uMix.value = alpha
    front.material.uniforms.uOpacity.value = 1 - alpha
    front.mesh.visible = alpha < 0.999
  })

  return (
    <>
      <primitive object={res.back.mesh} />
      <primitive object={res.front.mesh} />
    </>
  )
}

const count = (low: boolean) => (low ? SHELLS_LOW : SHELLS)

/** Nothing standing on the rug: a footprint far off the floor, with no contact shading. */
const NOTHING: Floor = { hx: 0, hz: 0, r: -1000, contact: 0 }

/** One fur colour for every toy, so the clean rug is the same bake whichever toy stands on it. */
const RUG_TINT = TOY_META.popit.tint
