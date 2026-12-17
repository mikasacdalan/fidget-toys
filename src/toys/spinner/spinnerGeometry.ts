import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Total body thickness. The body is centred on y = 0, so its top face sits at HEIGHT / 2. */
export const HEIGHT = 0.3
export const LOBE_DIST = 0.85
export const LOBE_RADIUS = 0.55
export const LOBE_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]
export const FACE_RADIUS = 0.4
/** Height of the top of the centre cap above the body's top face. */
export const CAP_HEIGHT = 0.13

const CENTRE_RADIUS = 0.5
const FILLET = 0.36
const SAMPLES = 320
const BEVEL = 0.066 // 44% of the half-thickness

function smin(a: number, b: number, k: number) {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - (h * h * k) / 4
}

/** Signed distance to the body outline, in the outline's own plane (y here is -z in the world). */
export function bodySdf(x: number, y: number) {
  let d = Math.hypot(x, y) - CENTRE_RADIUS
  for (const a of LOBE_ANGLES) {
    d = smin(d, Math.hypot(x - Math.cos(a) * LOBE_DIST, y - Math.sin(a) * LOBE_DIST) - LOBE_RADIUS, FILLET)
  }
  return d
}

/** Radius of the outline along a ray from the centre (the union is star-shaped). */
function outlineRadius(theta: number) {
  const cx = Math.cos(theta)
  const cy = Math.sin(theta)
  let lo = 0
  let hi = LOBE_DIST + LOBE_RADIUS + 0.5
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (bodySdf(cx * mid, cy * mid) < 0) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

function makeBody() {
  const shape = new THREE.Shape()
  for (let i = 0; i < SAMPLES; i++) {
    const t = (i / SAMPLES) * Math.PI * 2
    const r = outlineRadius(t)
    if (i === 0) shape.moveTo(Math.cos(t) * r, Math.sin(t) * r)
    else shape.lineTo(Math.cos(t) * r, Math.sin(t) * r)
  }
  shape.closePath()
  const depth = HEIGHT - BEVEL * 2
  const extruded = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 1,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelOffset: -BEVEL,
    bevelSegments: 12,
  })
  extruded.deleteAttribute('normal')
  extruded.deleteAttribute('uv')
  const geo = mergeVertices(extruded, 1e-5)
  extruded.dispose()
  geo.rotateX(-Math.PI / 2) // shape (x, y) -> world (x, -z), extrusion along +y
  geo.translate(0, -depth / 2, 0)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

/** Quarter-circle arc points from angle a0 to a1 around (cx, cy). */
function arc(cx: number, cy: number, r: number, a0: number, a1: number, steps = 8) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps
    pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r))
  }
  return pts
}

/** Two-tier cap: a wide low rounded ring with a smaller rounded button on top. Base sits at y = 0. */
function makeCap() {
  const r1 = 0.44
  const h1 = 0.045
  const c1 = 0.022
  const r2 = 0.33
  const h2 = CAP_HEIGHT
  const c2 = 0.045
  const f = 0.012 // small fillet where the button meets the ring
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(r1 + 0.01, -0.03),
    new THREE.Vector2(r1, -0.01),
    ...arc(r1 - c1, h1 - c1, c1, 0, Math.PI / 2),
    ...arc(r2 + f, h1 + f, f, -Math.PI / 2, -Math.PI, 4),
    ...arc(r2 - c2, h2 - c2, c2, 0, Math.PI / 2, 10),
    new THREE.Vector2(0, h2),
  ]
  return new THREE.LatheGeometry(pts, 96)
}

/** Lobe face: a flat disc that sits a hair proud of the body surface, with a softly rounded edge into the groove. */
function makeFace() {
  const r = FACE_RADIUS
  const c = 0.014
  const top = 0.003
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(r + 0.004, -0.03),
    ...arc(r - c, top - c, c, 0, Math.PI / 2, 6),
    new THREE.Vector2(0, top),
  ]
  return new THREE.LatheGeometry(pts, 96)
}

export const BODY_GEOMETRY = makeBody()
export const CAP_GEOMETRY = makeCap()
export const FACE_GEOMETRY = makeFace()
/** Groove ring around each face, laid flat just above the body's top face. */
export const GROOVE_GEOMETRY = new THREE.RingGeometry(FACE_RADIUS - 0.002, FACE_RADIUS + 0.016, 96).rotateX(-Math.PI / 2)
