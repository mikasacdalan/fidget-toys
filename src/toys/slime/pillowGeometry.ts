import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Half-width (x) and half-depth (z) of the pillow's footprint, in world units. */
export const PILLOW_HALF_W = 1.55
export const PILLOW_HALF_D = 1.1
/** Height of the puffy top above the widest point, and of the flatter base below it. */
export const PILLOW_TOP = 0.8
export const PILLOW_BASE = 0.16

// Superquadric exponents: footprint squareness, top puffiness, base flatness.
const FOOT = 0.4
const TOP = 0.8
const BASE = 0.4

const sgnPow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e

/**
 * A soft slime pillow: a rounded-rectangle slab, puffy in the middle, with slightly wavy, irregular
 * edges. Built from a sphere so it is closed and evenly lit; its base sits on y = 0.
 */
export function createPillowGeometry(widthSegments: number, heightSegments: number): THREE.BufferGeometry {
  const sphere = new THREE.SphereGeometry(1, widthSegments, heightSegments)
  const pos = sphere.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const ring = Math.hypot(v.x, v.z)
    const w = Math.atan2(v.z, v.x)
    const cw = ring > 1e-9 ? v.x / ring : 1
    const sw = ring > 1e-9 ? v.z / ring : 0
    const top = v.y >= 0
    const e = top ? TOP : BASE
    const h = Math.abs(ring) ** e
    // Wavy, uneven edges: strongest round the widest part, fading towards the top and base.
    const edge = ring ** 6
    const wave =
      1 +
      edge *
        (0.018 * Math.sin(5 * w + 0.7) + 0.011 * Math.sin(9 * w + 2.1) + 0.006 * Math.sin(14 * w + 4.0))
    const x = PILLOW_HALF_W * sgnPow(cw, FOOT) * h * wave
    const z = PILLOW_HALF_D * sgnPow(sw, FOOT) * h * wave
    let y = (top ? PILLOW_TOP : PILLOW_BASE) * sgnPow(v.y, e)
    if (top) {
      // Soft lumps on the top and a little sag at the rim, so it reads as handmade slime.
      y *= 1 + 0.03 * Math.sin(2.3 * x + 0.4) * Math.sin(2.9 * z + 1.3) + 0.045 * edge * Math.sin(7 * w + 1.9)
    }
    pos.setXYZ(i, x, y + PILLOW_BASE, z)
  }
  sphere.deleteAttribute('normal')
  sphere.deleteAttribute('uv')
  const merged = mergeVertices(sphere, 1e-5)
  sphere.dispose()
  merged.computeVertexNormals()
  return merged
}
