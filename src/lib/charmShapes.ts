/*
  Soft, puffy charm shapes, as real resin and polymer-clay slime charms are: an outline in the
  ground plane is inflated into a pillow, domed on top and a little flatter underneath, meeting in
  a rounded rim (no bevel lines). Pure data, turned into geometry by toys/slime/charms.ts.
*/

export type Outline = [number, number][]

/** A puffy five-point star: rounded points and soft inner corners, `n` points round. */
export function starOutline(outer: number, inner: number, n = 80): Outline {
  const out: Outline = []
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2
    // A smooth bump per point: wide, round tips and soft valleys.
    const bump = Math.pow((1 + Math.cos(5 * (a - Math.PI / 2))) / 2, 1.1)
    const r = inner + (outer - inner) * bump
    out.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  return out
}

/** A plump heart, point towards -y, `n` points round (by angle about its middle). */
export function heartOutline(size: number, n = 80): Outline {
  const out: Outline = []
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2
    // The classic heart curve, scaled to about `size` from the middle to the lobes.
    const x = 16 * Math.pow(Math.sin(t), 3)
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    out.push([(x / 16) * size, ((y + 2.5) / 16) * size])
  }
  return out
}

export function circleOutline(r: number, n = 64): Outline {
  const out: Outline = []
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2
    out.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  return out
}

export type Pillow = {
  /** xyz per vertex: the outline's x along x, its y along -z, height along y. */
  positions: Float32Array
  index: Uint32Array
  /** Per vertex: how far out from the middle (0 middle, 1 rim) and the angle round it. */
  ring: Float32Array
  angle: Float32Array
  /** 1 for the top face (and the rim), 0 for the underside. */
  top: Uint8Array
}

/** Twice the signed area of an outline: positive when it runs counter-clockwise. */
export function signedArea(o: Outline): number {
  let a = 0
  for (let k = 0; k < o.length; k++) {
    const [x0, y0] = o[k]
    const [x1, y1] = o[(k + 1) % o.length]
    a += x0 * y1 - x1 * y0
  }
  return a
}

/** Height of the pillow at a share `t` of the way out from the middle: domed, rounding over to the rim. */
export function pillowHeight(t: number, h: number, round = 2.4): number {
  return h * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, t), round)), 1 / round)
}

/**
 * Inflates a star-shaped outline (every point seen straight from the origin) into a pillow `top`
 * high on top and `bottom` deep underneath, with `rings` rings from the middle to the rim.
 * The rim is shared by both faces, so smoothed normals round over it with no seam.
 */
export function pillow(outline: Outline, top: number, bottom: number, rings = 7): Pillow {
  // The faces are wound for a clockwise outline (in x, y); a counter-clockwise one is turned round.
  if (signedArea(outline) > 0) outline = outline.slice().reverse()
  const n = outline.length
  // Vertices: top middle, top rings 1..rings-1, rim, bottom rings rings-1..1, bottom middle.
  const count = 2 + n * (2 * rings - 1)
  const positions = new Float32Array(count * 3)
  const ring = new Float32Array(count)
  const angle = new Float32Array(count)
  const topFace = new Uint8Array(count)
  let v = 0
  const put = (x: number, y: number, h: number, t: number, a: number, isTop: boolean) => {
    positions[v * 3] = x
    positions[v * 3 + 1] = h
    positions[v * 3 + 2] = -y
    ring[v] = t
    angle[v] = a
    topFace[v] = isTop ? 1 : 0
    return v++
  }
  // Rings are spaced closer towards the rim, where the surface curves most.
  const share = (r: number) => Math.sin(((r / rings) * Math.PI) / 2)
  const topMid = put(0, 0, top, 0, 0, true)
  const rowStart: number[] = []
  for (let r = 1; r <= rings; r++) {
    rowStart.push(v)
    const t = share(r)
    for (const [x, y] of outline) put(x * t, y * t, pillowHeight(t, top), t, Math.atan2(y, x), true)
  }
  for (let r = rings - 1; r >= 1; r--) {
    rowStart.push(v)
    const t = share(r)
    for (const [x, y] of outline) put(x * t, y * t, -pillowHeight(t, bottom), t, Math.atan2(y, x), false)
  }
  const botMid = put(0, 0, -bottom, 0, 0, false)
  const tris: number[] = []
  // Fans at both middles (wound to face up on top, down underneath), quads between rows.
  const first = rowStart[0]
  const last = rowStart[rowStart.length - 1]
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n
    tris.push(topMid, first + k2, first + k)
    tris.push(botMid, last + k, last + k2)
  }
  for (let row = 0; row + 1 < rowStart.length; row++) {
    const a = rowStart[row]
    const b = rowStart[row + 1]
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n
      tris.push(a + k, a + k2, b + k)
      tris.push(a + k2, b + k2, b + k)
    }
  }
  return { positions, index: Uint32Array.from(tris), ring, angle, top: topFace }
}

/** Muted orange slice colours: rind, pale pith and segment lines, juicy flesh. */
export const ORANGE = { rind: [0.86, 0.5, 0.26], pith: [0.97, 0.9, 0.78], flesh: [0.95, 0.63, 0.36] } as const

/**
 * Vertex colours for a citrus slice: a rind ring round the edge, a pale pith ring inside it, and
 * the flesh cut into `segments` wedges by pale lines from the middle. The underside is rind.
 */
export function citrusColors(p: Pillow, segments = 8): Float32Array {
  const c = new Float32Array(p.ring.length * 3)
  for (let i = 0; i < p.ring.length; i++) {
    const t = p.ring[i]
    let col: readonly number[]
    if (t > 0.95 || !p.top[i]) col = ORANGE.rind
    else if (t > 0.88) col = ORANGE.pith
    else {
      // Distance to the nearest segment line, as a share of a segment.
      const s = (p.angle[i] / (Math.PI * 2)) * segments
      const d = Math.abs(s - Math.round(s))
      const line = t < 0.16 || d < 0.15 ? 1 : 0
      col = line ? ORANGE.pith : ORANGE.flesh
    }
    c[i * 3] = col[0]
    c[i * 3 + 1] = col[1]
    c[i * 3 + 2] = col[2]
  }
  return c
}

/**
 * Soft candy colours, mixed within a dispenser, like a jar of glossy gummy stars: each charm has
 * one of its kind's tones and keeps it from the globe to the cup to the slime.
 * Fruit slices keep their own colours (one tone). Pony beads come in pinks and a few pastels.
 */
export const CHARM_TONES = {
  star: ['#efaabd', '#c6aee6', '#a7dcc5', '#efd38a', '#f3b996', '#aacaec'],
  heart: ['#e597ab', '#f1b8c6', '#cfb2e6', '#f2bb9e', '#d8859c'],
  fruit: ['#ffffff'],
  bead: ['#f2b3c4', '#e897ad', '#f6cdd6', '#cdb6e8', '#b0dfca', '#b3d2ef', '#f1dc9c'],
} as const

/**
 * The tone of the `n`-th charm of a kind to be dispensed (n counts from 0). A fixed shuffle of the
 * kind's tones, so neighbours in the cup differ and the same charm always comes out the same.
 */
export function charmToneIndex(kind: keyof typeof CHARM_TONES, n: number): number {
  const len = CHARM_TONES[kind].length
  if (len === 1) return 0
  // Steps round the tones by a stride coprime to their count: every tone in turn, never twice running.
  const stride = len === 6 ? 5 : len === 7 ? 3 : 2
  return (n * stride) % len
}

/**
 * The cross-section of a pony bead, for a lathe round the y axis: a short, rounded barrel with a
 * hole through it, `ri` to `ro` from the axis and `h` high either side of the middle. Goes round
 * the section once (closed: last point repeats the first), with rounded, not boxy, corners.
 */
export function beadProfile(ri: number, ro: number, h: number, n = 28, round = 2.8): [number, number][] {
  const rc = (ri + ro) / 2
  const a = (ro - ri) / 2
  const out: [number, number][] = []
  for (let k = 0; k <= n; k++) {
    // From the inside, under the bottom, up the outside, over the top and back down the hole.
    const t = Math.PI - (k / n) * Math.PI * 2
    const c = Math.cos(t)
    const s = Math.sin(t)
    out.push([rc + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / round), -h * Math.sign(s) * Math.pow(Math.abs(s), 2 / round)])
  }
  return out
}

/**
 * Normals for soft charms: the smooth normal, bent upwards where it faces sideways or down (the rim
 * and the underside), as light scattered through soft resin would light them. A thin rim then never
 * turns into a dark, speckled outline round the charm. `top` is 1 on the top face and the rim, `t`
 * how far out (0..1).
 */
export function softenNormals(normals: Float32Array, ring: Float32Array, top: Uint8Array) {
  for (let i = 0; i < ring.length; i++) {
    const lift = top[i] ? Math.max(0, (ring[i] - 0.7) / 0.3) * 0.9 : 1.2
    if (lift <= 0) continue
    const x = normals[i * 3]
    const y = normals[i * 3 + 1] + lift
    const z = normals[i * 3 + 2]
    const l = Math.hypot(x, y, z) || 1
    normals[i * 3] = x / l
    normals[i * 3 + 1] = y / l
    normals[i * 3 + 2] = z / l
  }
}

/**
 * Where the k-th charm of a globe's heap falls in its kind's tone sequence: offset from the cup's
 * order, and by a step coprime to every palette size, so every heap is a full mix of its tones.
 */
export const heapTone = (k: number) => k * 11 + 3
