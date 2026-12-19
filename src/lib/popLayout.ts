/*
  The pop-it's shapes, as data: each variant's outline (the rim's inner edge), its bubbles, the
  ridges between its rows and its colours. Pure, so the scene, the rug and the tests agree.
  Coordinates are [x, z] on the sheet, z towards the viewer, centred on the shape's bounding box.
*/

export const POP_VARIANTS = ['round', 'popsicle', 'watermelon'] as const
export type PopVariant = (typeof POP_VARIANTS)[number]

export const isPopVariant = (v: unknown): v is PopVariant => (POP_VARIANTS as readonly unknown[]).includes(v)

/** Centre-to-centre distance of neighbouring bubbles in a row, and between rows. */
export const SPACING = 0.56
/** Outer radius of a bubble's collar (the hole it sits in). */
export const COLLAR_R = 0.262
/** Width of the raised rim, outwards from the outline. */
export const RIM_W = 0.15
/** How far the flat sheet reaches under the rim, past the outline. */
export const SHEET_LIP = 0.04
export const RIDGE_R = 0.025

export type Pt = [number, number]
type Rgb = [number, number, number]

export type PopLayout = {
  id: PopVariant
  label: string
  /** Bubbles per row, in order (a curved rind row and a lone stick bubble count as rows too). */
  rows: number[]
  /** Bubble centres, in row order. */
  bubbles: Pt[]
  /** Each bubble's colour. */
  bubbleColor: string[]
  /** The rim's inner edge: a closed, smooth polygon. */
  outline: Pt[]
  /** Ridges on the sheet, each a polyline whose ends meet the outline (two points: straight). */
  ridges: Pt[][]
  /** Colour of the sheet, rim and ridges at (x, z), 0..255 sRGB. Soft, marbled bands. */
  plateColor: (x: number, z: number) => Rgb
  /** The silicone's sheen tint. */
  sheen: string
  /** Drawn size relative to the round one, so every shape fits the same framing. */
  scale: number
  /** Half size of the whole toy, rim included, unscaled: [x, z]. */
  half: Pt
  /** What presses into the rug, unscaled: a rounded rectangle [hx, hz, r] (see Floor in toys.ts). */
  footprint?: [number, number, number]
  /** A bite out of the outline: the circle it was taken with. */
  bite?: { x: number; z: number; r: number }
}

/* ---------- geometry helpers ---------- */

/**
 * A closed polygon with each corner rounded: verts are [x, z, radius]. The radius shrinks where
 * an edge is too short for it. Works for convex and concave corners alike.
 */
export function filletPolygon(verts: readonly [number, number, number][], maxStep = 0.12): Pt[] {
  const n = verts.length
  const out: Pt[] = []
  const push = (x: number, z: number) => {
    const last = out[out.length - 1]
    if (!last || Math.hypot(last[0] - x, last[1] - z) > 1e-6) out.push([x, z])
  }
  for (let i = 0; i < n; i++) {
    const [px, pz] = verts[(i - 1 + n) % n]
    const [vx, vz, r0] = verts[i]
    const [nx, nz] = verts[(i + 1) % n]
    const la = Math.hypot(px - vx, pz - vz)
    const lb = Math.hypot(nx - vx, nz - vz)
    const ax = (px - vx) / la
    const az = (pz - vz) / la
    const bx = (nx - vx) / lb
    const bz = (nz - vz) / lb
    const theta = Math.acos(Math.max(-1, Math.min(1, ax * bx + az * bz)))
    if (r0 <= 0 || theta < 1e-3 || theta > Math.PI - 1e-3) {
      push(vx, vz)
      continue
    }
    const tan = Math.tan(theta / 2)
    const t = Math.min(r0 / tan, la / 2, lb / 2)
    const r = t * tan
    const hl = Math.hypot(ax + bx, az + bz)
    const dc = r / Math.sin(theta / 2)
    const cx = vx + ((ax + bx) / hl) * dc
    const cz = vz + ((az + bz) / hl) * dc
    const a1 = Math.atan2(vz + az * t - cz, vx + ax * t - cx)
    let da = Math.atan2(vz + bz * t - cz, vx + bx * t - cx) - a1
    while (da > Math.PI) da -= 2 * Math.PI
    while (da < -Math.PI) da += 2 * Math.PI
    const steps = Math.max(2, Math.ceil(Math.abs(da) / maxStep))
    for (let k = 0; k <= steps; k++) {
      const a = a1 + (da * k) / steps
      push(cx + Math.cos(a) * r, cz + Math.sin(a) * r)
    }
  }
  const first = out[0]
  const last = out[out.length - 1]
  if (out.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6) out.pop()
  return out
}

export function signedArea(poly: readonly Pt[]): number {
  let a = 0
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i]
    const [x1, z1] = poly[(i + 1) % poly.length]
    a += x0 * z1 - x1 * z0
  }
  return a / 2
}

/** Unit outward normal at each vertex of a closed polygon, from its neighbours. */
export function outlineNormals(poly: readonly Pt[]): Pt[] {
  const s = Math.sign(signedArea(poly)) || 1
  const n = poly.length
  return poly.map((_, i) => {
    const [x0, z0] = poly[(i - 1 + n) % n]
    const [x1, z1] = poly[(i + 1) % n]
    const l = Math.hypot(x1 - x0, z1 - z0) || 1
    return [(s * (z1 - z0)) / l, (-s * (x1 - x0)) / l] as Pt
  })
}

/** The polygon pushed out by d along its normals (in for negative d). Fine for smooth outlines. */
export function offsetOutline(poly: readonly Pt[], d: number): Pt[] {
  const normals = outlineNormals(poly)
  return poly.map(([x, z], i) => [x + normals[i][0] * d, z + normals[i][1] * d] as Pt)
}

export function insidePolygon(poly: readonly Pt[], x: number, z: number): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]
    const [xj, zj] = poly[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** Shortest distance from (x, z) to the polygon's edges. */
export function distanceToOutline(poly: readonly Pt[], x: number, z: number): number {
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i]
    const [x1, z1] = poly[(i + 1) % poly.length]
    const dx = x1 - x0
    const dz = z1 - z0
    const l2 = dx * dx + dz * dz
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)) : 0
    best = Math.min(best, Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)))
  }
  return best
}

/**
 * Where the line z = const crosses the polygon, as the stretch inside it that holds `x`:
 * [xMin, xMax], or null if that point of the line is outside.
 */
export function scanSpan(poly: readonly Pt[], z: number, x = 0): [number, number] | null {
  const xs: number[] = []
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i]
    const [x1, z1] = poly[(i + 1) % poly.length]
    if (z0 > z === z1 > z) continue
    xs.push(x0 + ((x1 - x0) * (z - z0)) / (z1 - z0))
  }
  xs.sort((a, b) => a - b)
  for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k] <= x && x <= xs[k + 1]) return [xs[k], xs[k + 1]]
  return null
}

/* ---------- hit tests (a linear scan: a sheet has at most a few dozen bubbles) ---------- */

/** Index of the nearest bubble whose centre is within `radius` of (x, z), or -1. */
export function bubbleNear(bubbles: readonly Pt[], x: number, z: number, radius: number): number {
  if (![x, z, radius].every(Number.isFinite)) return -1
  let best = -1
  let bestD = radius * radius
  for (let i = 0; i < bubbles.length; i++) {
    const dx = bubbles[i][0] - x
    const dz = bubbles[i][1] - z
    const d = dx * dx + dz * dz
    if (d <= bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

/** Bubbles crossed by the segment (x0,z0)→(x1,z1), in order, without repeats. Samples every `step`. */
export function bubblesAlongPath(
  bubbles: readonly Pt[],
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  step: number,
  radius: number,
): number[] {
  if (![x0, z0, x1, z1, step, radius].every(Number.isFinite) || step <= 0) return []
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step))
  const out: number[] = []
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const i = bubbleNear(bubbles, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, radius)
    if (i >= 0 && !out.includes(i)) out.push(i)
  }
  return out
}

/* ---------- colour ---------- */

function hexRgb(hex: string): Rgb {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/**
 * Colour bands stacked along a coordinate, each meeting the next at a soft, marbled edge.
 * `edges[k]` is where colour k gives way to colour k+1.
 */
function bands(colors: readonly string[], edges: readonly number[], soft: number) {
  const rgb = colors.map(hexRgb)
  return (t: number): Rgb => {
    let c = rgb[0]
    for (let k = 0; k < edges.length; k++) c = mixRgb(c, rgb[k + 1], smooth(edges[k] - soft, edges[k] + soft, t))
    return c
  }
}

/** Which band t falls in (hard edges), for the bubbles. */
const bandIndex = (edges: readonly number[], t: number) => edges.filter((e) => t > e).length

/* ---------- the variants ---------- */

/** Moves a raw layout so its bounding box (rim included) is centred on the origin. */
function centred(
  raw: Omit<PopLayout, 'half'>,
): PopLayout {
  const outer = offsetOutline(raw.outline, RIM_W)
  const xs = outer.map((p) => p[0])
  const zs = outer.map((p) => p[1])
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2
  const move = (p: Pt): Pt => [p[0] - cx, p[1] - cz]
  return {
    ...raw,
    bubbles: raw.bubbles.map(move),
    outline: raw.outline.map(move),
    ridges: raw.ridges.map((r) => r.map(move)),
    plateColor: (x, z) => raw.plateColor(x + cx, z + cz),
    bite: raw.bite && { ...raw.bite, x: raw.bite.x - cx, z: raw.bite.z - cz },
    half: [(Math.max(...xs) - Math.min(...xs)) / 2, (Math.max(...zs) - Math.min(...zs)) / 2],
  }
}

/** Straight ridges across the outline at each z, edge to edge. */
function straightRidges(outline: readonly Pt[], zs: readonly number[]): Pt[][] {
  const out: Pt[][] = []
  for (const z of zs) {
    const span = scanSpan(outline, z)
    if (span) out.push([[span[0], z], [span[1], z]])
  }
  return out
}

/** The classic round sheet: rows of 3, 5, 6, 6, 5, 3 in a circle, in dusty pink. */
function round(): PopLayout {
  const rows = [3, 5, 6, 6, 5, 3]
  const R_IN = 1.8
  const bubbles: Pt[] = []
  rows.forEach((n, r) => {
    for (let c = 0; c < n; c++) bubbles.push([(c - (n - 1) / 2) * SPACING, (r - (rows.length - 1) / 2) * SPACING])
  })
  const outline: Pt[] = []
  for (let k = 0; k < 128; k++) {
    const a = (k / 128) * Math.PI * 2
    outline.push([Math.cos(a) * R_IN, Math.sin(a) * R_IN])
  }
  const color = '#d590b2'
  const rgb = hexRgb(color)
  return centred({
    id: 'round',
    label: 'Round',
    rows,
    bubbles,
    bubbleColor: bubbles.map(() => color),
    outline,
    ridges: straightRidges(
      outline,
      rows.slice(1).map((_, k) => (k + 1 - rows.length / 2) * SPACING),
    ),
    plateColor: () => rgb,
    sheen: '#ffe4ef',
    scale: 1,
  })
}

/**
 * An ice lolly: a rounded top with a bite out of the top-left corner, rows of 2, 4 and five 5s,
 * and one bubble on the stick. Butter, rose and lavender bands with a butter stick, each band
 * starting and ending on a ridge.
 */
function popsicle(): PopLayout {
  const S = SPACING
  const rows = [2, 4, 5, 5, 5, 5, 5, 1]
  const row = (n: number, z: number): Pt[] => Array.from({ length: n }, (_, c) => [(c - (n - 1) / 2) * S, z] as Pt)
  // Every row is centred: the bite is kept small enough that the short top rows need no nudge.
  const bubbles: Pt[] = [...row(2, 0), ...row(4, S)]
  for (let r = 2; r <= 6; r++) bubbles.push(...row(5, r * S))
  const stickZ = 6 * S + 0.74
  bubbles.push([0, stickZ])

  // Equal margins to the rim on both sides of the 5-wide body rows.
  const W = 2 * S + COLLAR_R + 0.1
  const top = -COLLAR_R - 0.1
  const bodyBottom = 6 * S + COLLAR_R + 0.1
  const stickW = COLLAR_R + 0.14
  const stickBottom = stickZ + COLLAR_R + 0.12
  // The bite: a clean arc of a circle round the top-left corner. It meets the left wall above the
  // first ridge, so every ridge runs wall to wall.
  const bite = { x: -W - 0.12, z: top - 0.26, r: 0.8 }
  const aLeft = Math.atan2(Math.sqrt(bite.r ** 2 - (-W - bite.x) ** 2), -W - bite.x)
  const aTop = Math.atan2(top - bite.z, Math.sqrt(bite.r ** 2 - (top - bite.z) ** 2))
  const biteArc: [number, number, number][] = []
  for (let k = 1; k < 14; k++) {
    const a = aLeft + ((aTop - aLeft) * k) / 14
    biteArc.push([bite.x + Math.cos(a) * bite.r, bite.z + Math.sin(a) * bite.r, 0])
  }
  // Clockwise on screen from the bite's top lip.
  const outline = filletPolygon([
    [bite.x + Math.cos(aTop) * bite.r, top, 0.06],
    // The rounded shoulder ends above the 4-row, so that row has the same margin both sides.
    [W, top, 0.9],
    [W, bodyBottom, 0.3],
    [stickW, bodyBottom, 0.25],
    [stickW, stickBottom, 0.38],
    [-stickW, stickBottom, 0.38],
    [-stickW, bodyBottom, 0.25],
    [-W, bodyBottom, 0.3],
    [-W, bite.z + Math.sin(aLeft) * bite.r, 0.06],
    ...biteArc,
  ])

  // Butter for the 2 and 4 rows, rose for three rows, lavender for two, a butter stick. The bands
  // change on the ridge lines (and the stick where it leaves the body), with a blend no wider
  // than the ridge, so it hides under it.
  const ridgeZ = [0, 1, 2, 3, 4, 5].map((k) => (k + 0.5) * S)
  const edges = [ridgeZ[1], ridgeZ[4], bodyBottom]
  const colors = ['#e2d08c', '#e2a0a8', '#a9b0d4', '#e2d08c']
  const shade = bands(colors, edges, RIDGE_R * 0.8)
  return centred({
    id: 'popsicle',
    label: 'Popsicle',
    rows,
    bubbles,
    bubbleColor: bubbles.map(([, z]) => colors[bandIndex(edges, z)]),
    outline,
    ridges: straightRidges(outline, ridgeZ),
    plateColor: (_x, z) => shade(z),
    sheen: '#fbf3ee',
    scale: 0.8,
    footprint: [1.63, 2.6, 0.5],
    bite,
  })
}

/**
 * A watermelon slice: a sector pointing up, rose flesh in rows of 2, 4, 5, 6 and 4, and a curved
 * mint rind holding 8 bubbles along its arc, behind a curved ridge.
 */
function watermelon(): PopLayout {
  const S = SPACING
  const half = (36 * Math.PI) / 180
  const slope = Math.tan(half)
  const flesh = [2, 4, 5, 6]
  // Each row as high up the slice as its sides allow, the rows S apart.
  const clear = (COLLAR_R + 0.06) / Math.cos(half)
  const base = Math.max(...flesh.map((n, k) => ((n - 1) * S) / 2 / slope + clear / slope + (flesh.length - 1 - k) * S))
  const rowZ = flesh.map((_, k) => base - (flesh.length - 1 - k) * S)
  const bubbles: Pt[] = []
  flesh.forEach((n, k) => {
    for (let c = 0; c < n; c++) bubbles.push([(c - (n - 1) / 2) * S, rowZ[k]])
  })
  const lastZ = base + S
  for (let c = 0; c < 4; c++) bubbles.push([(c - 1.5) * S, lastZ])
  // The rind ridge starts where the last straight ridge meets the sides.
  const rindIn = (base + S / 2) / Math.cos(half)
  const rindR = rindIn + RIDGE_R + 0.03 + COLLAR_R
  const step = 2 * Math.asin(S / 2 / rindR)
  for (let j = 0; j < 8; j++) {
    const a = (j - 3.5) * step
    bubbles.push([Math.sin(a) * rindR, Math.cos(a) * rindR])
  }
  const outer = rindR + COLLAR_R + 0.1
  const arc: [number, number, number][] = []
  const ARC = 20
  for (let k = 1; k < ARC; k++) {
    const a = half - (2 * half * k) / ARC
    arc.push([Math.sin(a) * outer, Math.cos(a) * outer, 0])
  }
  const outline = filletPolygon([
    [0, 0, 0.3],
    [Math.sin(half) * outer, Math.cos(half) * outer, 0.25],
    ...arc,
    [-Math.sin(half) * outer, Math.cos(half) * outer, 0.25],
  ])
  const rindRidge: Pt[] = []
  for (let k = 0; k <= 32; k++) {
    const a = half - (2 * half * k) / 32
    rindRidge.push([Math.sin(a) * rindIn, Math.cos(a) * rindIn])
  }
  const fleshColor = '#de979b'
  const rindColor = '#a3cbbb'
  const fleshRgb = hexRgb(fleshColor)
  const rindRgb = hexRgb(rindColor)
  return centred({
    id: 'watermelon',
    label: 'Watermelon',
    rows: [...flesh, 4, 8],
    bubbles,
    bubbleColor: bubbles.map(([x, z]) => (Math.hypot(x, z) > rindIn ? rindColor : fleshColor)),
    outline,
    ridges: [...straightRidges(outline, [rowZ[0] - S / 2, ...rowZ.map((z) => z + S / 2)]), rindRidge],
    // Flesh and rind meet on the curved ridge, blended no wider than the ridge itself.
    plateColor: (x, z) => mixRgb(fleshRgb, rindRgb, smooth(rindIn - RIDGE_R * 0.8, rindIn + RIDGE_R * 0.8, Math.hypot(x, z))),
    sheen: '#fbf0ee',
    scale: 0.72,
    // A slice only meets the rug's pressed oval round its middle; its tip and corners overhang.
    footprint: [1.3, 0.9, 0.9],
  })
}

export const POP_LAYOUTS: Record<PopVariant, PopLayout> = {
  round: round(),
  popsicle: popsicle(),
  watermelon: watermelon(),
}

/** What the sheet presses into the rug, scaled: a rounded rectangle (a circle for the round one). */
export function popFloor(layout: PopLayout): { hx: number; hz: number; r: number; contact: number } {
  const s = layout.scale
  if (!layout.footprint) return { hx: 0, hz: 0, r: layout.half[0] * s, contact: 0.6 }
  const [hx, hz, r] = layout.footprint
  return { hx: (hx - r) * s, hz: (hz - r) * s, r: r * s, contact: 0.6 }
}
