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
  /**
   * How much each cell may move from rest: 1 well inside, easing to 0 at the tub wall, so the jelly
   * always meets the wall at its rest height and the rim never sees a fold.
   */
  fade: Float32Array
  /** Highest each cell may pile up to (eases down to its rest height at the wall). */
  cap: Float32Array
  /** Steepest a fold may be, as rise over run between neighbouring cells (Infinity: no limit). */
  maxSlope: number
  /** How much each stamp smooths the folds (0..0.25). */
  smooth: number
  /** Steepest a dent's wall may stay (rise over run); steeper walls slump in (Infinity: no limit). */
  dentSlope: number
  /**
   * The surface as drawn: `h` with its deviation from rest softly blurred, so dents and troughs
   * read as rounded wet jelly with no cell-sized creases, cliffs or terraces. Brought up to date by
   * syncShown(); toppings ride this one too, so they sit on what is seen.
   */
  shown: Float32Array
  /** Goes up on every change to h (stamps and relaxing); shown is current when shownVersion equals it. */
  version: number
  shownVersion: number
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
  /** Steepest a fold may be (rise over run). Steeper folds slump, sand-pile style. Default: no limit. */
  maxSlope?: number
  /** Highest the jelly may pile up to at a point. Default: no cap. */
  capAt?: (x: number, z: number) => number
  /** Width of the band inside the tub wall over which folds and dents fade out. Default: none. */
  wallMargin?: number
  /** Steepest a dent's wall may stay; steeper walls slump in. Default: no limit. */
  dentSlope?: number
  /** How much each stamp smooths the folds into soft, rounded ones (0..0.25). Default: none. */
  smooth?: number
}

/** Cells next to the tub wall that always stay at rest, so the rim only ever sees the rest surface. */
const WALL_PINNED = 1.5

export function createJellyField(o: JellyFieldOptions): JellyField {
  const { n, half } = o
  const cell = (2 * half) / n
  const rest = new Float32Array(n * n)
  const inside = new Uint8Array(n * n)
  const fade = new Float32Array(n * n)
  const cap = new Float32Array(n * n)
  const margin = o.wallMargin ?? 0
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      const x = -half + (i + 0.5) * cell
      const z = -half + (j + 0.5) * cell
      const toWall = o.radius - Math.hypot(x, z)
      rest[k] = o.restAt(x, z)
      inside[k] = toWall >= 0 ? 1 : 0
      if (!inside[k]) continue
      // The outermost cells (those the rim's vertices sample) stay at rest; then folds ease in.
      const t = margin > 0 ? Math.min(1, Math.max(0, toWall - WALL_PINNED * cell) / margin) : 1
      fade[k] = t * t * (3 - 2 * t)
      const top = o.capAt ? Math.max(rest[k], o.capAt(x, z)) : Infinity
      cap[k] = top === Infinity ? Infinity : rest[k] + (top - rest[k]) * fade[k]
    }
  }
  return {
    n,
    half,
    cell,
    floor: o.floor,
    rest,
    h: rest.slice(),
    inside,
    scratch: new Float32Array(n * n),
    fade,
    cap,
    maxSlope: o.maxSlope ?? Infinity,
    smooth: o.smooth ?? 0,
    dentSlope: o.dentSlope ?? Infinity,
    shown: rest.slice(),
    version: 0,
    shownVersion: 0,
  }
}

/** Binomial weights of the display blur (about 1.4 cells sigma per pass). */
const BLUR = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16]
const BLUR_PASSES = 2
let blurA = new Float32Array(0)
let blurB = new Float32Array(0)

/**
 * Brings f.shown up to date with f.h: the deviation from rest, blurred twice along x then z (inside
 * the tub only, weights renormalised at the wall), faded out at the wall, back on the rest shape.
 * Cheap enough to run once per frame while the jelly moves; does nothing if h has not changed.
 */
export function syncShown(f: JellyField): Float32Array {
  if (f.shownVersion === f.version) return f.shown
  const { n, h, rest, inside, fade, shown } = f
  const size = n * n
  if (blurA.length < size) {
    blurA = new Float32Array(size)
    blurB = new Float32Array(size)
  }
  const a = blurA
  const b = blurB
  for (let k = 0; k < size; k++) a[k] = inside[k] ? h[k] - rest[k] : 0
  const pass = (src: Float32Array, dst: Float32Array, stride: number, alongX: boolean) => {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i
        if (!inside[k]) {
          dst[k] = 0
          continue
        }
        const c = alongX ? i : j
        let sum = 0
        let w = 0
        for (let t = -2; t <= 2; t++) {
          const cc = c + t
          if (cc < 0 || cc >= n) continue
          const m = k + t * stride
          if (!inside[m]) continue
          const bw = BLUR[t + 2]
          sum += src[m] * bw
          w += bw
        }
        dst[k] = w > 0 ? sum / w : 0
      }
    }
  }
  for (let p = 0; p < BLUR_PASSES; p++) {
    pass(a, b, 1, true)
    pass(b, a, n, false)
  }
  for (let k = 0; k < size; k++) shown[k] = inside[k] ? rest[k] + a[k] * fade[k] : rest[k]
  f.shownVersion = f.version
  return shown
}

/** The drawn surface's height at a point (see syncShown). */
export function shownAt(f: JellyField, x: number, z: number): number {
  return surfaceAt(f, x, z, syncShown(f))
}

/** Surface height at a point, bilinear between cell centres (as the shader samples it). */
export function surfaceAt(f: JellyField, x: number, z: number, heights: Float32Array = f.h): number {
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
    return heights[jj * n + ii]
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
  f.version++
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
        // Near the tub wall the dent fades out, so the jelly meets the wall at rest.
        const fingerY = tipY + rise * (2 * s2 - s2 * s2)
        const target = f.rest[k] + (Math.min(fingerY, h[k]) - f.rest[k]) * f.fade[k]
        if (h[k] > target) {
          removed += h[k] - target
          h[k] = target
        }
      } else if (d < reach) {
        const t = (d / r - FOLD_AT) / FOLD_WIDTH
        weights += f.fade[k] * Math.exp(-t * t) * (1 + ahead * Math.max(0, (cx * dx + cz * dz) / d))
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
      h[k] += share * f.fade[k] * Math.exp(-t * t) * (1 + ahead * Math.max(0, (cx * dx + cz * dz) / d))
    }
  }
  const w = creaseWeights(f, x, z, r, i0, i1, j0, j1)
  for (let pass = 0; pass < CREASE_PASSES; pass++) softenCrease(f, w, i0, i1, j0, j1)
  settle(f, x, z, r, i0, i1, j0, j1)
  if (f.dentSlope !== Infinity) {
    const p = SETTLE_PAD
    slumpDents(f, x, z, r, Math.max(0, i0 - p), Math.min(n - 1, i1 + p), Math.max(0, j0 - p), Math.min(n - 1, j1 + p))
  }
  return removed
}

/**
 * Dent walls slump in: wherever the jelly beside a dent stands more than the dent slope above it,
 * some flows down into it (it may drop below rest: the dent widens and gets shallower, as soft jelly
 * does), so a drag leaves a rounded trough, not a cliff. Never into the fingertip still pressing
 * (that would only be pushed out again), nor through the tub wall. Volume is kept.
 */
function slumpDents(f: JellyField, x: number, z: number, r: number, i0: number, i1: number, j0: number, j1: number) {
  const { n, h, rest, cap, inside, fade, cell } = f
  const step = f.dentSlope * cell
  const r2 = r * r * 1.1
  const underFinger = (k: number) => {
    const i = k % n
    const j = (k - i) / n
    const dx = -f.half + (i + 0.5) * cell - x
    const dz = -f.half + (j + 0.5) * cell - z
    return dx * dx + dz * dz < r2
  }
  const flow = (a: number, b: number) => {
    if (!inside[b]) return 0
    let hi = a
    let lo = b
    if (h[b] > h[a]) {
      hi = b
      lo = a
    }
    // Only dent walls: the lower side is below rest. (Folds above rest have their own slumping.)
    if (h[lo] >= rest[lo] - 1e-6) return 0
    const over = h[hi] - h[lo] - step
    if (over <= TALUS_TOL || underFinger(lo)) return 0
    const q = Math.min(over / 2, cap[lo] - h[lo]) * Math.min(fade[hi], fade[lo])
    if (q <= 0) return 0
    h[hi] -= q
    h[lo] += q
    return over
  }
  for (let sweep = 0; sweep < DENT_SWEEPS; sweep++) {
    let worst = 0
    const back = sweep % 2 === 1
    for (let jj = j0; jj <= j1; jj++) {
      const j = back ? j1 - (jj - j0) : jj
      for (let ii = i0; ii <= i1; ii++) {
        const i = back ? i1 - (ii - i0) : ii
        const k = j * n + i
        if (!inside[k]) continue
        if (i < i1) worst = Math.max(worst, flow(k, k + 1))
        if (j < j1) worst = Math.max(worst, flow(k, k + n))
      }
    }
    if (worst <= TALUS_TOL) break
  }
}

/** Cells round a stamp's own area that settling may reach. */
const SETTLE_PAD = 8
/** Most slumping sweeps per stamp; it usually settles in far fewer. */
const TALUS_SWEEPS = 40
const TALUS_TOL = 1e-5
/** Dent walls get a few sweeps per stamp: enough to round them over a drag, cheap per stamp. */
const DENT_SWEEPS = 6
const SMOOTH_PASSES = 2

/**
 * Lets the jelly pushed out by a stamp settle like something heavy and viscous: anything piled past
 * its cap is spread to lower jelly nearby, the folds are smoothed, and any fold steeper than the
 * slope limit slumps downhill (sand-pile style) until it is not. Only pushed-out jelly moves (dents
 * keep their fingertip shape), nothing moves into the cells against the wall, and volume is kept.
 */
function settle(f: JellyField, x: number, z: number, r: number, i0: number, i1: number, j0: number, j1: number) {
  if (f.smooth > 0) for (let p = 0; p < SMOOTH_PASSES; p++) smoothFolds(f, i0, i1, j0, j1)
  spreadOverCap(f, x, z, r, i0, i1, j0, j1)
  // Last, as it never lifts a cell past its cap: nothing is left steeper than the limit. It reaches a
  // little past the stamp, so a slumping fold can spread out beyond it.
  const { n } = f
  const p = SETTLE_PAD
  if (f.maxSlope !== Infinity) slump(f, Math.max(0, i0 - p), Math.min(n - 1, i1 + p), Math.max(0, j0 - p), Math.min(n - 1, j1 + p))
}

/** Takes anything above the cap and spreads it over nearby folds and level jelly, in proportion to their headroom. */
function spreadOverCap(f: JellyField, x: number, z: number, r: number, i0: number, i1: number, j0: number, j1: number) {
  const { n, cell, h, rest, cap, inside } = f
  let excess = 0
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      if (inside[k] && h[k] > cap[k]) {
        excess += h[k] - cap[k]
        h[k] = cap[k]
      }
    }
  }
  if (excess <= 0) return
  // Not into the dent under the finger, nor into other dents: only onto jelly at or above rest.
  const room = (k: number, i: number, j: number) => {
    if (!inside[k] || h[k] < rest[k] - 1e-6) return 0
    if (Math.hypot(-f.half + (i + 0.5) * cell - x, -f.half + (j + 0.5) * cell - z) < r * 1.1) return 0
    return Math.max(0, cap[k] - h[k])
  }
  let total = 0
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) total += room(j * n + i, i, j)
  if (total <= 0) return
  const k0 = Math.min(1, excess / total)
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      h[k] += room(k, i, j) * k0
    }
  }
}

/** Diffuses the folds (height above rest) between neighbouring cells that are both at or above rest. */
function smoothFolds(f: JellyField, i0: number, i1: number, j0: number, j1: number) {
  const { n, h, rest, inside, fade } = f
  const flow = (a: number, b: number) => {
    if (!inside[b]) return
    const da = h[a] - rest[a]
    const db = h[b] - rest[b]
    if (da < 0 || db < 0) return
    const q = f.smooth * Math.min(fade[a], fade[b]) * (da - db)
    h[a] -= q
    h[b] += q
  }
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      if (!inside[k]) continue
      if (i < i1) flow(k, k + 1)
      if (j < j1) flow(k, k + n)
    }
  }
}

/**
 * Sand-pile slumping: wherever pushed-out jelly stands more than the slope limit above a neighbour,
 * half the difference flows down to it (never taking the higher cell below rest, nor the lower one
 * past its cap). Sweeps until nothing is steeper than the limit.
 */
function slump(f: JellyField, i0: number, i1: number, j0: number, j1: number) {
  const { n, h, rest, cap, inside } = f
  const step = f.maxSlope * f.cell
  let worst = 0
  // Bounding box of the cells that moved this sweep: only pairs touching them can have become too
  // steep, so the next sweep looks only there (plus one cell round). Usually a small patch.
  let mi0 = n
  let mi1 = -1
  let mj0 = n
  let mj1 = -1
  const touch = (k: number) => {
    const i = k % n
    const j = (k - i) / n
    if (i < mi0) mi0 = i
    if (i > mi1) mi1 = i
    if (j < mj0) mj0 = j
    if (j > mj1) mj1 = j
  }
  const flow = (a: number, b: number) => {
    if (!inside[b]) return
    let hi = a
    let lo = b
    if (h[b] > h[a]) {
      hi = b
      lo = a
    }
    const over = h[hi] - h[lo] - step
    if (over <= TALUS_TOL) return
    const q = Math.min(over / 2, h[hi] - rest[hi], cap[lo] - h[lo])
    if (q <= 0) return
    worst = Math.max(worst, over)
    h[hi] -= q
    h[lo] += q
    touch(hi)
    touch(lo)
  }
  let si0 = i0
  let si1 = i1
  let sj0 = j0
  let sj1 = j1
  for (let sweep = 0; sweep < TALUS_SWEEPS; sweep++) {
    worst = 0
    mi0 = mj0 = n
    mi1 = mj1 = -1
    // Alternate the sweep direction so material is not dragged one way.
    const back = sweep % 2 === 1
    for (let jj = sj0; jj <= sj1; jj++) {
      const j = back ? sj1 - (jj - sj0) : jj
      for (let ii = si0; ii <= si1; ii++) {
        const i = back ? si1 - (ii - si0) : ii
        const k = j * n + i
        if (!inside[k]) continue
        if (i < i1) flow(k, k + 1)
        if (j < j1) flow(k, k + n)
      }
    }
    if (worst <= TALUS_TOL) break
    si0 = Math.max(i0, mi0 - 1)
    si1 = Math.min(i1, mi1 + 1)
    sj0 = Math.max(j0, mj0 - 1)
    sj1 = Math.min(j1, mj1 + 1)
  }
}

/** How strongly the crease round a dent is softened each stamp (stable below 0.25). */
const CREASE_SOFTEN = 0.22
const CREASE_PASSES = 2

/**
 * Softens the sharp lip and steep walls round a fresh dent, so it reads as smooth, wet jelly rather
 * than a cut. Jelly flows between neighbouring cells (no flow through the tub wall), so volume is kept.
 */
let creaseScratch = new Float32Array(0)

/** How strongly each cell of a stamp's box is softened: a soft ring at the fingertip's edge. Worked out once per stamp. */
function creaseWeights(f: JellyField, x: number, z: number, r: number, i0: number, i1: number, j0: number, j1: number): Float32Array {
  const W = i1 - i0 + 1
  const size = W * (j1 - j0 + 1)
  if (creaseScratch.length < size) creaseScratch = new Float32Array(size)
  const w = creaseScratch
  for (let j = j0; j <= j1; j++) {
    const cz = -f.half + (j + 0.5) * f.cell - z
    for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(-f.half + (i + 0.5) * f.cell - x, cz) / r
      const t = (d - 1) / 0.45
      w[(j - j0) * W + (i - i0)] = Math.exp(-t * t)
    }
  }
  return w
}

/**
 * Softens the sharp lip and steep walls round a fresh dent, so it reads as smooth, wet jelly rather
 * than a cut. Jelly flows between neighbouring cells (no flow through the tub wall), so volume is kept.
 */
function softenCrease(f: JellyField, weights: Float32Array, i0: number, i1: number, j0: number, j1: number) {
  const { n, h, inside } = f
  const W = i1 - i0 + 1
  const flow = (a: number, b: number, wa: number, wb: number) => {
    if (!inside[b]) return
    const w = ((CREASE_SOFTEN * (wa + wb)) / 2) * Math.min(f.fade[a], f.fade[b])
    if (w < 1e-3) return
    const q = w * (h[a] - f.rest[a] - (h[b] - f.rest[b]))
    h[a] -= q
    h[b] += q
  }
  for (let j = j0; j <= j1; j++) {
    const row = (j - j0) * W - i0
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      if (!inside[k]) continue
      const wk = weights[row + i]
      if (i < i1) flow(k, k + 1, wk, weights[row + i + 1])
      if (j < j1) flow(k, k + n, wk, weights[row + W + i])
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
      // Against the tub wall the jelly always sits at rest.
      const next = (d + smooth * (sum / 4 - d)) * (1 - decay) * f.fade[k]
      scratch[k] = next
      max = Math.max(max, Math.abs(next))
    }
  }
  f.version++
  if (max < SETTLED) {
    h.set(rest)
    return 0
  }
  for (let k = 0; k < h.length; k++) if (inside[k]) h[k] = rest[k] + scratch[k]
  return max
}

/**
 * Lets the jelly round (x, z), within `reach`, settle as after a stamp: anything piled past its cap
 * spreads out, folds are smoothed and slump to the slope limit, and dent walls slump in. `r` is the
 * fingertip still pressing there (nothing settles into it). Volume is kept.
 */
export function settleAround(f: JellyField, x: number, z: number, r: number, reach: number) {
  const { n, cell, half } = f
  const i0 = Math.max(0, Math.floor((x - reach + half) / cell))
  const i1 = Math.min(n - 1, Math.ceil((x + reach + half) / cell))
  const j0 = Math.max(0, Math.floor((z - reach + half) / cell))
  const j1 = Math.min(n - 1, Math.ceil((z + reach + half) / cell))
  settle(f, x, z, r, i0, i1, j0, j1)
  if (f.dentSlope !== Infinity) {
    const p = SETTLE_PAD
    slumpDents(f, x, z, r, Math.max(0, i0 - p), Math.min(n - 1, i1 + p), Math.max(0, j0 - p), Math.min(n - 1, j1 + p))
  }
  f.version++
}
