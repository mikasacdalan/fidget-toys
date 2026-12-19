import * as THREE from 'three'
import { CHARM_KINDS, CHARM_META, type CharmKind } from '../../lib/diySlime'

/*
  Small resin charms, low-poly and shared by every scene: in the dispenser globes, in the cups and
  on the slime. Each lies flat in the xz plane, centred on the origin, about 0.18 across.
*/

function flat(shape: THREE.Shape, depth: number, bevel: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 })
  g.rotateX(-Math.PI / 2)
  g.center()
  g.computeVertexNormals()
  return g
}

/** A soft five-point star. Also the dispenser knob, at a bigger size. */
export function starShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape()
  for (let k = 0; k < 10; k++) {
    const a = Math.PI / 2 + (k * Math.PI) / 5
    const r = k % 2 === 0 ? outer : inner
    if (k === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  s.closePath()
  return s
}

function heartShape(size: number): THREE.Shape {
  const s = new THREE.Shape()
  const k = size
  s.moveTo(0, -0.9 * k)
  s.bezierCurveTo(-0.55 * k, -0.4 * k, -1.0 * k, 0.05 * k, -0.85 * k, 0.5 * k)
  s.bezierCurveTo(-0.7 * k, 0.95 * k, -0.15 * k, 0.95 * k, 0, 0.55 * k)
  s.bezierCurveTo(0.15 * k, 0.95 * k, 0.7 * k, 0.95 * k, 0.85 * k, 0.5 * k)
  s.bezierCurveTo(1.0 * k, 0.05 * k, 0.55 * k, -0.4 * k, 0, -0.9 * k)
  return s
}

/** A citrus slice: a thin disc with a slightly domed face. */
function fruitGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0, -0.018),
    new THREE.Vector2(0.078, -0.018),
    new THREE.Vector2(0.085, -0.008),
    new THREE.Vector2(0.085, 0.01),
    new THREE.Vector2(0.075, 0.019),
    new THREE.Vector2(0.04, 0.024),
    new THREE.Vector2(0, 0.025),
  ]
  return new THREE.LatheGeometry(pts, 14)
}

export const CHARM_GEOMETRY: Record<CharmKind, THREE.BufferGeometry> = {
  star: flat(starShape(0.085, 0.042), 0.026, 0.01),
  heart: flat(heartShape(0.08), 0.026, 0.01),
  fruit: fruitGeometry(),
  pearl: new THREE.SphereGeometry(0.052, 12, 8),
}

/** Each charm's half-width (x, z) and half-height (y) lying flat, at its base size. */
export const CHARM_SIZE: Record<CharmKind, { rx: number; ry: number }> = {
  star: { rx: 0.085, ry: 0.023 },
  heart: { rx: 0.075, ry: 0.023 },
  fruit: { rx: 0.085, ry: 0.025 },
  pearl: { rx: 0.052, ry: 0.052 },
}

export const CHARM_MATERIAL: Record<CharmKind, THREE.MeshPhysicalMaterial> = Object.fromEntries(
  CHARM_KINDS.map((k) => [
    k,
    new THREE.MeshPhysicalMaterial({
      color: CHARM_META[k].color,
      roughness: k === 'pearl' ? 0.22 : 0.38,
      clearcoat: 0.8,
      clearcoatRoughness: 0.2,
      sheen: k === 'pearl' ? 0.6 : 0,
      sheenColor: new THREE.Color('#f6e8ef'),
      // Drawn in the transparent pass (still fully opaque), so the clear jelly's see-through pass
      // does not pick them up and show a refracted double of every charm sitting on it.
      transparent: true,
    }),
  ]),
) as Record<CharmKind, THREE.MeshPhysicalMaterial>

export const NO_RAYCAST = () => null
