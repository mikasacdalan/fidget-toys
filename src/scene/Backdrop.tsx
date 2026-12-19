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
  // Two bakes, so a new one can fade in over the last one.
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
/** Seconds a new bake takes to fade in over the last one. */
const CROSSFADE = 0.3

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
  /** What the last bake was of, to tell a new scene (crossfade) from a new size (no fade). */
  const baked = useRef<{ scene: string; view: string } | null>(null)
  const current = useRef(0)
  const fade = useRef(1)

  useEffect(() => {
    camera.layers.enable(BACKDROP_LAYER)
    return () => res.dispose()
  }, [camera, res])

  // Bake on the next frame (after the camera rig has placed the camera for this size).
  useEffect(() => {
    dirty.current = true
    invalidate()
  }, [toy, floor.hx, floor.hz, floor.r, floor.contact, size.width, size.height, dpr, lowQuality, invalidate])

  useFrame((state, dt) => {
    const { back, front, targets } = res
    if (dirty.current) {
      dirty.current = false
      const buf = gl.getDrawingBufferSize(new THREE.Vector2())
      const scale = Math.min(lowQuality ? LOW_SCALE : 1, Math.sqrt(MAX_BAKE_PX / (buf.x * buf.y)))
      const w = Math.max(1, Math.round(buf.x * scale))
      const h = Math.max(1, Math.round(buf.y * scale))
      const sig = { scene: `${toy}|${floor.hx}|${floor.hz}|${floor.r}|${floor.contact}`, view: `${w}x${h}|${count(lowQuality)}` }
      // A new scene at the same size fades in over the old bake; anything else just replaces it.
      const crossfade = !!baked.current && baked.current.view === sig.view && baked.current.scene !== sig.scene
      baked.current = sig
      const from = current.current
      const into = crossfade ? 1 - from : from
      const target = targets[into]
      target.setSize(w, h)

      const meta = TOY_META[toy]
      const box = floorFootprint(camera, 0.8)
      res.shells.position.set(box.cx, 0, box.cz)
      res.shells.scale.set(box.w, 1, box.d)
      const n = count(lowQuality)
      res.shells.count = n
      res.furUniforms.uCount.value = n
      res.furUniforms.uFootHalf.value.set(floor.hx, floor.hz)
      res.furUniforms.uFootR.value = floor.r
      res.furUniforms.uAO.value = floor.contact
      furColor(meta.tint, res.furUniforms.uBase.value)

      const prevTarget = gl.getRenderTarget()
      const prevClear = gl.getClearColor(CLEAR.clone())
      const prevAlpha = gl.getClearAlpha()
      const prevAutoClear = gl.autoClear
      gl.autoClear = true
      gl.setRenderTarget(target)
      gl.setClearColor(furColor(meta.tint, CLEAR).multiplyScalar(0.4), 1)
      gl.render(res.floorScene, camera)
      gl.setRenderTarget(prevTarget)
      gl.setClearColor(prevClear, prevAlpha)
      gl.autoClear = prevAutoClear

      current.current = into
      fade.current = crossfade && !reduced ? 0 : 1
      for (const q of [back, front]) {
        q.material.uniforms.uA.value = targets[from].texture
        q.material.uniforms.uB.value = target.texture
      }
    }
    if (fade.current < 1) {
      fade.current = Math.min(1, fade.current + dt / CROSSFADE)
      state.invalidate()
    }
    const k = fade.current * fade.current * (3 - 2 * fade.current)
    back.material.uniforms.uMix.value = k
    front.material.uniforms.uMix.value = k
    // The rug drawn again over the toy fades it out and in during a scene change.
    const alpha = look(useScene.getState().tr, reduced).alpha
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
