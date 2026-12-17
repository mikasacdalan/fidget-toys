/**
 * A persistent heightfield for the jelly's top surface: an n × n grid of surface heights over the
 * square [-half, half]², of which only the cells inside the round tub take part. Fingers carve into
 * it, pushing the jelly they displace into soft folds round them, and the shape stays until a very
 * slow relaxation smooths it back to rest.
 */
export type JellyField = {
  n: number
  half: number
  /** Cell size in world units. */
  cell: number
  floor: number
  /** Surface height of each cell at rest (row-major: index = j * n + i, i along x, j along z). */
  rest: Float32Array
  /** Current surface height of each cell. Cells outside the tub always stay at rest. */
  h: Float32Array
  /** 1 for cells inside the tub. */
  inside: Uint8Array
  /** Scratch buffer for relaxing. */
  scratch: Float32Array
}

export type JellyFieldOptions = {
  n: number
  half: number
  /** Radius of the tub, in world units. */
  radius: number
  /** Lowest the surface can go: the tub floor. */
  floor: number
  /** Rest surface height at a point. */
  restAt: (x: number, z: number) => number
}

export function createJellyField(o: JellyFieldOptions): JellyField {
  const { n, half } = o
  const cell = (2 * half) / n
  const rest = new Float32Array(n * n)
  const inside = new Uint8Array(n * n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -half + (i + 0.5) * cell
      const z = -half + (j + 0.5) * cell
      rest[j * n + i] = o.restAt(x, z)
      inside[j * n + i] = Math.hypot(x, z) <= o.radius ? 1 : 0
    }
  }
  return { n, half, cell, floor: o.floor, rest, h: rest.slice(), inside, scratch: new Float32Array(n * n) }
}

/** Surface height at a point, bilinear between cell centres (as the shader samples it). */
export function surfaceAt(f: JellyField, x: number, z: number): number {
  const { n } = f
  const gx = (x + f.half) / f.cell - 0.5
  const gz = (z + f.half) / f.cell - 0.5
  const i = Math.floor(gx)
  const j = Math.floor(gz)
  const tx = gx - i
  const tz = gz - j
  const at = (a: number, b: number) => {
    const ii = Math.min(n - 1, Math.max(0, a))
    const jj = Math.min(n - 1, Math.max(0, b))
    return f.h[jj * n + ii]
  }
  const top = at(i, j) * (1 - tx) + at(i + 1, j) * tx
  const bottom = at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx
  return top * (1 - tz) + bottom * tz
}

/** Total height of the jelly above the floor, summed over the cells inside the tub (in cell units). */
export function volume(f: JellyField): number {
  let v = 0
  for (let k = 0; k < f.h.length; k++) if (f.inside[k]) v += f.h[k] - f.floor
  return v
}

/** Largest distance of any cell from its rest height. */
export function deviation(f: JellyField): number {
  let m = 0
  for (let k = 0; k < f.h.length; k++) m = Math.max(m, Math.abs(f.h[k] - f.rest[k]))
  return m
}

export type Finger = {
  x: number
  z: number
  /** Fingertip radius. */
  r: number
  /** Height of the lowest point of the fingertip. */
  tipY: number
  /**
   * Height the dent's walls rise to at the fingertip's edge (default: a fingertip above the tip).
   * The walls curve smoothly from the tip up to here and meet it level, so dents have no sharp lip.
   */
  topY?: number
  /** Direction the finger is moving in (need not be unit length; zero when still). */
  dirX?: number
  dirZ?: number
  /** How much more of the pushed-out jelly goes ahead of a moving finger than to the sides. */
  ahead?: number
}

/** Where the fold piles up, and how wide it is, as multiples of the fingertip radius. */
const FOLD_AT = 1.3
const FOLD_WIDTH = 0.32
const FOLD_REACH = 2.1

/**
 * Presses a soft, round fingertip into the jelly: everything above it is pushed out and piled
 * into a soft fold round it, more of it ahead of a moving finger. Volume is kept. Returns how much
 * jelly was pushed aside (in the same units as volume()).
 */
export function stampFinger(f: JellyField, finger: Finger): number {
  const { n, cell, h, inside } = f
  const { x, z, r } = finger
  const tipY = Math.max(finger.tipY, f.floor)
  const rise = Math.max(0, (finger.topY ?? tipY + r) - tipY)
  const reach = r * FOLD_REACH
  const i0 = Math.max(0, Math.floor((x - reach + f.half) / cell))
  const i1 = Math.min(n - 1, Math.ceil((x + reach + f.half) / cell))
  const j0 = Math.max(0, Math.floor((z - reach + f.half) / cell))
  const j1 = Math.min(n - 1, Math.ceil((z + reach + f.half) / cell))
  const dl = Math.hypot(finger.dirX ?? 0, finger.dirZ ?? 0)
  const dx = dl > 1e-9 ? (finger.dirX ?? 0) / dl : 0
  const dz = dl > 1e-9 ? (finger.dirZ ?? 0) / dl : 0
  const ahead = dl > 1e-9 ? (finger.ahead ?? 0) : 0

  let removed = 0
  let weights = 0
  for (let j = j0; j <= j1; j++) {
    const cz = -f.half + (j + 0.5) * cell - z
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      if (!inside[k]) continue
      const cx = -f.half + (i + 0.5) * cell - x
      const d = Math.hypot(cx, cz)
      if (d < r) {
        // Round at the bottom, level with the top at the edge: 2s² - s⁴.
        const s2 = (d * d) / (r * r)
        const fingerY = tipY + rise * (2 * s2 - s2 * s2)
        if (h[k] > fingerY) {
          removed += h[k] - fingerY
          h[k] = fingerY
        }
      } else if (d < reach) {
        const t = (d / r - FOLD_AT) / FOLD_WIDTH
        weights += Math.exp(-t * t) * (1 + ahead * Math.max(0, (cx * dx + cz * dz) / d))
      }
    }
  }
  if (removed <= 0 || weights <= 0) return removed

  const share = removed / weights
  for (let j = j0; j <= j1; j++) {
    const cz = -f.half + (j + 0.5) * cell - z
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      if (!inside[k]) continue
      const cx = -f.half + (i + 0.5) * cell - x
      const d = Math.hypot(cx, cz)
      if (d < r || d >= reach) continue
      const t = (d / r - FOLD_AT) / FOLD_WIDTH
      h[k] += share * Math.exp(-t * t) * (1 + ahead * Math.max(0, (cx * dx + cz * dz) / d))
    }
  }
  for (let pass = 0; pass < CREASE_PASSES; pass++) softenCrease(f, x, z, r, i0, i1, j0, j1)
  return removed
}

/** How strongly the crease round a dent is softened each stamp (stable below 0.25). */
const CREASE_SOFTEN = 0.22
const CREASE_PASSES = 2

/**
 * Softens the sharp lip and steep walls round a fresh dent, so it reads as smooth, wet jelly rather
 * than a cut. Jelly flows between neighbouring cells (no flow through the tub wall), so volume is kept.
 */
function softenCrease(f: JellyField, x: number, z: number, r: number, i0: number, i1: number, j0: number, j1: number) {
  const { n, cell, h, inside } = f
  const weight = (i: number, j: number) => {
    const d = Math.hypot(-f.half + (i + 0.5) * cell - x, -f.half + (j + 0.5) * cell - z) / r
    const t = (d - 1) / 0.45
    return Math.exp(-t * t)
  }
  const flow = (a: number, b: number, wa: number, wb: number) => {
    if (!inside[b]) return
    const w = (CREASE_SOFTEN * (wa + wb)) / 2
    if (w < 1e-3) return
    const q = w * (h[a] - f.rest[a] - (h[b] - f.rest[b]))
    h[a] -= q
    h[b] += q
  }
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      if (!inside[k]) continue
      const wk = weight(i, j)
      if (i < i1) flow(k, k + 1, wk, weight(i + 1, j))
      if (j < j1) flow(k, k + n, wk, weight(i, j + 1))
    }
  }
}

/** Below this the jelly counts as back at rest. */
const SETTLED = 0.002

/**
 * One slow relaxation step: smooths the deviation from rest (spreading it, keeping its volume) by
 * `smooth` (0..0.25 per neighbour average, stable below 1) and lets a `decay` share of it fade.
 * Returns the largest deviation left; once that is tiny it snaps back to rest exactly and returns 0.
 */
export function relaxStep(f: JellyField, smooth: number, decay: number): number {
  const { n, h, rest, inside, scratch } = f
  let max = 0
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      if (!inside[k]) {
        scratch[k] = 0
        continue
      }
      const d = h[k] - rest[k]
      let sum = 0
      // No flow through the tub wall: a missing neighbour counts as this cell.
      sum += i > 0 && inside[k - 1] ? h[k - 1] - rest[k - 1] : d
      sum += i < n - 1 && inside[k + 1] ? h[k + 1] - rest[k + 1] : d
      sum += j > 0 && inside[k - n] ? h[k - n] - rest[k - n] : d
      sum += j < n - 1 && inside[k + n] ? h[k + n] - rest[k + n] : d
      const next = (d + smooth * (sum / 4 - d)) * (1 - decay)
      scratch[k] = next
      max = Math.max(max, Math.abs(next))
    }
  }
  if (max < SETTLED) {
    h.set(rest)
    return 0
  }
  for (let k = 0; k < h.length; k++) if (inside[k]) h[k] = rest[k] + scratch[k]
  return max
}
