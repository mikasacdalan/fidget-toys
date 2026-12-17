import * as THREE from 'three'

/** Outer radius and height of the clear tub, and its wall thickness, in world units. */
export const TUB_R = 1.8
export const TUB_H = 0.95
export const TUB_WALL = 0.045
/** Height of the tub's inside floor. */
export const TUB_FLOOR = 0.06
/** The jelly fills the tub to just inside its wall. */
export const JELLY_R = TUB_R - TUB_WALL - 0.004
/** Height of the jelly where it meets the wall, and how much its top domes up in the middle. */
export const JELLY_EDGE_Y = 0.83
export const JELLY_DOME = 0.1

/** Rest height of the jelly's gently domed top surface. */
export function jellyRestAt(x: number, z: number): number {
  const r2 = (x * x + z * z) / (JELLY_R * JELLY_R)
  return JELLY_EDGE_Y + JELLY_DOME * (1 - r2)
}

/**
 * Where a ray (in the jelly's local space) first meets the jelly at rest: its domed top or its side
 * wall. Returns the distance along the ray (in units of `dir`'s length), or null for a miss. A
 * cheap, exact stand-in for raycasting the jelly mesh's tens of thousands of triangles.
 */
export function intersectJellyRest(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
): number | null {
  const R2 = JELLY_R * JELLY_R
  const k = JELLY_DOME / R2
  let best = Infinity
  // Top: y = EDGE + DOME (1 - (x² + z²) / R²), a paraboloid.
  const a = k * (dx * dx + dz * dz)
  const b = 2 * k * (ox * dx + oz * dz) + dy
  const c = k * (ox * ox + oz * oz) + oy - JELLY_EDGE_Y - JELLY_DOME
  const roots: number[] = []
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) roots.push(-c / b)
  } else {
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const sq = Math.sqrt(disc)
      roots.push((-b - sq) / (2 * a), (-b + sq) / (2 * a))
    }
  }
  for (const t of roots) {
    if (t < 0 || t >= best) continue
    const x = ox + dx * t
    const z = oz + dz * t
    if (x * x + z * z <= R2) best = t
  }
  // Side wall: x² + z² = R², from the tub floor up to the rim of the top.
  const qa = dx * dx + dz * dz
  if (qa > 1e-12) {
    const qb = 2 * (ox * dx + oz * dz)
    const qc = ox * ox + oz * oz - R2
    const disc = qb * qb - 4 * qa * qc
    if (disc >= 0) {
      const sq = Math.sqrt(disc)
      for (const t of [(-qb - sq) / (2 * qa), (-qb + sq) / (2 * qa)]) {
        if (t < 0 || t >= best) continue
        const y = oy + dy * t
        if (y >= TUB_FLOOR && y <= JELLY_EDGE_Y) best = t
      }
    }
  }
  return best === Infinity ? null : best
}

/**
 * A clear, round, shallow plastic tub: thin walls, a softly rolled rim and a faint screw-thread
 * band below it. Lathed, so it is closed and smooth; its base sits on y = 0.
 */
export function createTubGeometry(segments: number): THREE.LatheGeometry {
  const ri = TUB_R - TUB_WALL
  const pts: THREE.Vector2[] = []
  const add = (r: number, y: number) => pts.push(new THREE.Vector2(r, y))
  const arc = (cx: number, cy: number, rad: number, from: number, to: number, steps: number) => {
    for (let s = 0; s <= steps; s++) {
      const a = from + ((to - from) * s) / steps
      add(cx + rad * Math.cos(a), cy + rad * Math.sin(a))
    }
  }
  // Outside first, so the lathe's faces point outwards: underneath, the outer wall, the rim, then
  // down the inner wall and across the inside floor.
  add(0, 0)
  arc(TUB_R - 0.06, 0.06, 0.06, -Math.PI / 2, 0, 5)
  add(TUB_R, 0.66)
  // Screw-thread band for the lid.
  arc(TUB_R, 0.7, 0.025, -Math.PI / 2, Math.PI / 2, 6)
  add(TUB_R, 0.78)
  add(TUB_R, TUB_H - 0.05)
  // Softly rolled rim, a touch proud of the wall.
  const rimR = TUB_WALL / 2 + 0.012
  arc(TUB_R - TUB_WALL / 2 + 0.008, TUB_H - rimR, rimR, -Math.PI / 2 + 0.3, Math.PI, 12)
  add(ri, TUB_H - 0.08)
  arc(ri - 0.05, TUB_FLOOR + 0.05, 0.05, 0, -Math.PI / 2, 5)
  add(0, TUB_FLOOR)
  return new THREE.LatheGeometry(pts, segments)
}

/**
 * The jelly: a disc for its top surface (a square grid squeezed onto the disc, so the vertices are
 * spread evenly with no pole), and a side wall down to the tub floor. The shader lifts each vertex
 * to the heightfield: `aT` is how far up from the floor to the surface a vertex sits (1 on the top),
 * and `aTop` marks the top surface, whose normals come from the heightfield.
 */
export function createJellyGeometry(segments: number, wallRows = 6): THREE.BufferGeometry {
  const S = segments
  const positions: number[] = []
  const normals: number[] = []
  const aT: number[] = []
  const aTop: number[] = []
  const index: number[] = []
  const grid = (i: number, j: number) => j * (S + 1) + i

  for (let j = 0; j <= S; j++) {
    for (let i = 0; i <= S; i++) {
      const u = (2 * i) / S - 1
      const v = (2 * j) / S - 1
      const x = JELLY_R * u * Math.sqrt(1 - (v * v) / 2)
      const z = JELLY_R * v * Math.sqrt(1 - (u * u) / 2)
      positions.push(x, jellyRestAt(x, z), z)
      normals.push(0, 1, 0)
      aT.push(1)
      aTop.push(1)
    }
  }
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const a = grid(i, j)
      const b = grid(i, j + 1)
      const c = grid(i + 1, j)
      const d = grid(i + 1, j + 1)
      index.push(a, b, c, b, d, c)
    }
  }

  // The rim of the disc, once round.
  const loop: number[] = []
  for (let i = 0; i < S; i++) loop.push(grid(i, 0))
  for (let j = 0; j < S; j++) loop.push(grid(S, j))
  for (let i = S; i > 0; i--) loop.push(grid(i, S))
  for (let j = S; j > 0; j--) loop.push(grid(0, j))

  const wallStart = positions.length / 3
  for (let row = 0; row <= wallRows; row++) {
    const t = row / wallRows
    for (const g of loop) {
      const x = positions[g * 3]
      const z = positions[g * 3 + 2]
      const r = Math.hypot(x, z)
      positions.push(x, TUB_FLOOR + (jellyRestAt(x, z) - TUB_FLOOR) * t, z)
      // Tipped up a little, so the sides catch the overhead light rather than reading as a dark band.
      normals.push((0.9 * x) / r, 0.44, (0.9 * z) / r)
      aT.push(t)
      aTop.push(0)
    }
  }
  const L = loop.length
  const p = (k: number) => new THREE.Vector3(positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2])
  for (let row = 0; row < wallRows; row++) {
    for (let k = 0; k < L; k++) {
      const a = wallStart + row * L + k
      const b = wallStart + row * L + ((k + 1) % L)
      const c = a + L
      const d = b + L
      // Face outwards whichever way the loop runs.
      const pa = p(a)
      const n = new THREE.Vector3().subVectors(p(b), pa).cross(new THREE.Vector3().subVectors(p(c), pa))
      if (n.x * pa.x + n.z * pa.z >= 0) index.push(a, b, c, b, d, c)
      else index.push(a, c, b, b, c, d)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1))
  g.setAttribute('aTop', new THREE.Float32BufferAttribute(aTop, 1))
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}

/**
 * The tub's moulded inside floor, with faint concentric rings. It is drawn opaque so the clear
 * jelly's transmission pass sees it: the rings bend through the folds, which is what makes the
 * jelly read as see-through.
 */
export function createTubFloorGeometry(segments: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = []
  // From the rim inwards, so the lathe's faces point up.
  for (let r = JELLY_R; r > 0; r -= 0.015) {
    pts.push(new THREE.Vector2(r, TUB_FLOOR + 0.004 + 0.004 * Math.sin(r * 26) * Math.min(1, r * 2)))
  }
  pts.push(new THREE.Vector2(0, TUB_FLOOR + 0.004))
  return new THREE.LatheGeometry(pts, segments)
}
