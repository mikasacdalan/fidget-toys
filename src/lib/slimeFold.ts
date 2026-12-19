import { settleAround, surfaceAt, type JellyField } from './jellyField'

/*
  Folding the slime. A drag grabs the jelly round the fingertip and carries it along: the jelly at
  the fingertip moves with it, jelly further out moves less, fading to none at the grab's reach.
  So the jelly ahead of the finger is squeezed into a rolled lip, the jelly behind it is stretched
  thin, and the dent under the fingertip travels with it. Toppings ride the same motion: they are
  carried along, tucked under where the lip rolls over them, and come back up where the jelly is
  stretched out again. The move is a cheap displacement field, not a fluid: each cell's jelly is
  shifted by it and dropped onto the grid, so none is lost.
*/

/** How far the grab reaches, as a multiple of the fingertip radius. */
export const GRAB_REACH = 2.4
/** Longest single shift (as a share of the fingertip radius): longer drags are taken in steps. */
const MAX_SHIFT = 0.3
/** How fast toppings sink under a rolling lip, and come back up where the jelly stretches. */
const TUCK_GAIN = 1.4
const SURFACE_GAIN = 1.1

/** How much of the drag a point `d` from the grab follows: 1 at the fingertip, easing to 0 at the reach. */
export function grabWeight(d: number, reach: number): number {
  if (d >= reach) return 0
  const t = 1 - (d / reach) * (d / reach)
  return t * t
}

/** Its slope along d (for how much the jelly is squeezed or stretched there). */
function grabSlope(d: number, reach: number): number {
  if (d >= reach) return 0
  const t = 1 - (d / reach) * (d / reach)
  return (-4 * t * d) / (reach * reach)
}

let acc = new Float32Array(0)

/**
 * Carries the jelly grabbed at (x, z) by (mx, mz), then lets it settle. `r` is the fingertip radius.
 * Volume (height above the floor, summed) is kept exactly; anything that would be shifted through
 * the tub wall, or onto the cells pinned against it, stays where it was.
 */
export function foldJelly(f: JellyField, x: number, z: number, mx: number, mz: number, r: number) {
  const len = Math.hypot(mx, mz)
  if (len < 1e-6) return
  const steps = Math.max(1, Math.ceil(len / (r * MAX_SHIFT)))
  let gx = x
  let gz = z
  for (let s = 0; s < steps; s++) {
    shiftJelly(f, gx, gz, mx / steps, mz / steps, r * GRAB_REACH)
    pushBack(f, gx, gz, mx, mz, r * GRAB_REACH + len)
    gx += mx / steps
    gz += mz / steps
  }
  settleAround(f, gx, gz, r, r * GRAB_REACH + len)
}

function shiftJelly(f: JellyField, x: number, z: number, mx: number, mz: number, reach: number) {
  const { n, cell, half, h, inside, fade, floor } = f
  if (acc.length < n * n) acc = new Float32Array(n * n)
  const pad = reach + Math.hypot(mx, mz) + cell
  const i0 = Math.max(0, Math.floor((x - pad + half) / cell))
  const i1 = Math.min(n - 1, Math.ceil((x + pad + half) / cell))
  const j0 = Math.max(0, Math.floor((z - pad + half) / cell))
  const j1 = Math.min(n - 1, Math.ceil((z + pad + half) / cell))
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) acc[j * n + i] = 0
  const canTake = (i: number, j: number) => i >= i0 && i <= i1 && j >= j0 && j <= j1 && inside[j * n + i] === 1 && fade[j * n + i] > 0.01
  for (let j = j0; j <= j1; j++) {
    const cz = -half + (j + 0.5) * cell
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      if (!inside[k]) continue
      const t = h[k] - floor
      const cx = -half + (i + 0.5) * cell
      const w = grabWeight(Math.hypot(cx - x, cz - z), reach) * fade[k]
      if (w <= 0) {
        acc[k] += t
        continue
      }
      // Dropped onto the four cells round where it lands, bilinear; any share that would land
      // outside the tub (or on the pinned rim) stays put.
      const gx = (cx + mx * w + half) / cell - 0.5
      const gz = (cz + mz * w + half) / cell - 0.5
      const bi = Math.floor(gx)
      const bj = Math.floor(gz)
      const tx = gx - bi
      const tz = gz - bj
      let kept = 0
      const drop = (ii: number, jj: number, share: number) => {
        if (share <= 0) return
        if (canTake(ii, jj)) acc[jj * n + ii] += t * share
        else kept += share
      }
      drop(bi, bj, (1 - tx) * (1 - tz))
      drop(bi + 1, bj, tx * (1 - tz))
      drop(bi, bj + 1, (1 - tx) * tz)
      drop(bi + 1, bj + 1, tx * tz)
      acc[k] += t * kept
    }
  }
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i
      if (inside[k]) h[k] = floor + acc[k]
    }
  }
  f.version++
}

/**
 * The lip can only roll up so high (each cell's cap): jelly gathered past that is left behind,
 * handed back cell by cell against the drag until it finds room, so a long drag slides through
 * the jelly instead of piling it up without end. Volume is kept.
 */
function pushBack(f: JellyField, x: number, z: number, mx: number, mz: number, reach: number) {
  const { n, cell, half, h, cap, inside } = f
  const len = Math.hypot(mx, mz)
  const ux = -mx / len
  const uz = -mz / len
  const pad = reach + cell * 2
  const i0 = Math.max(1, Math.floor((x - pad + half) / cell))
  const i1 = Math.min(n - 2, Math.ceil((x + pad + half) / cell))
  const j0 = Math.max(1, Math.floor((z - pad + half) / cell))
  const j1 = Math.min(n - 2, Math.ceil((z + pad + half) / cell))
  // Upstream neighbours along x and along z, and the share of the excess each takes.
  const si = ux >= 0 ? 1 : -1
  const sj = uz >= 0 ? n : -n
  const wx = Math.abs(ux) / (Math.abs(ux) + Math.abs(uz))
  for (let sweep = 0; sweep < 3 * Math.ceil(pad / cell); sweep++) {
    let moved = false
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * n + i
        if (!inside[k]) continue
        const extra = h[k] - cap[k]
        if (extra <= 1e-7) continue
        const a = k + si
        const b = k + sj
        const okA = inside[a] === 1 && f.fade[a] > 0.01
        const okB = inside[b] === 1 && f.fade[b] > 0.01
        const shareA = okA ? (okB ? wx : 1) : 0
        const shareB = okB ? 1 - shareA : 0
        if (shareA + shareB === 0) continue
        h[k] = cap[k]
        h[a] += extra * shareA
        h[b] += extra * shareB
        moved = true
      }
    }
    if (!moved) break
  }
}

/** A topping riding the jelly: where it is, how far it is tucked under (0..1), and how smeared out (glitter). */
export type MixItem = { x: number; z: number; depth: number; stretch: number; dir: number }

export const mixItem = (x: number, z: number): MixItem => ({ x, z, depth: 0, stretch: 0, dir: 0 })

/**
 * Moves toppings with the same fold as foldJelly: each is carried by the shift where it sits,
 * sinks where the jelly is squeezed (the lip rolling over it) and rises where it is stretched.
 * Glitter (`streak`) is smeared along the drag. Returns how many were carried.
 */
export function foldItems(f: JellyField, items: MixItem[], x: number, z: number, mx: number, mz: number, r: number, streak = false): number {
  const len = Math.hypot(mx, mz)
  if (len < 1e-6 || items.length === 0) return 0
  const steps = Math.max(1, Math.ceil(len / (r * MAX_SHIFT)))
  const reach = r * GRAB_REACH
  const sx = mx / steps
  const sz = mz / steps
  const slen = len / steps
  let carried = 0
  let gx = x
  let gz = z
  for (let s = 0; s < steps; s++) {
    for (const it of items) {
      const dx = it.x - gx
      const dz = it.z - gz
      const d = Math.hypot(dx, dz)
      if (d >= reach) continue
      const fade = surfaceAt(f, it.x, it.z, f.fade)
      const w = grabWeight(d, reach) * fade
      if (w <= 0) continue
      if (s === 0) carried++
      it.x += sx * w
      it.z += sz * w
      // Squeeze (negative) or stretch (positive) of the jelly here: the shift's divergence.
      const div = d > 1e-6 ? (grabSlope(d, reach) * fade * (sx * dx + sz * dz)) / d : 0
      it.depth = Math.min(1, Math.max(0, it.depth + (div < 0 ? -div * TUCK_GAIN * 4 : -div * SURFACE_GAIN * 4)))
      if (streak) {
        it.stretch = Math.min(2.2, it.stretch + slen * w * 6)
        it.dir = Math.atan2(sz, sx)
      }
    }
    gx += sx
    gz += sz
  }
  return carried
}

/** A stream of syrup riding the jelly: its points, with how far each is tucked under. */
export type MixStream = { pts: number[]; depth: number[] }

/** Folds a syrup stream: every point is carried (so the stream stretches and smears along the drag). */
export function foldStream(f: JellyField, stream: MixStream, x: number, z: number, mx: number, mz: number, r: number) {
  const pts = stream.pts
  const items: MixItem[] = []
  for (let k = 0; k + 1 < pts.length; k += 2) items.push({ x: pts[k], z: pts[k + 1], depth: stream.depth[k / 2] ?? 0, stretch: 0, dir: 0 })
  const carried = foldItems(f, items, x, z, mx, mz, r)
  items.forEach((it, k) => {
    pts[k * 2] = it.x
    pts[k * 2 + 1] = it.z
    stream.depth[k] = it.depth
  })
  return carried
}

/** Tucked toppings drift back up, and glitter streaks fade, over this long (s). */
export const RESURFACE_S = 9

/** Eases tucked toppings back up and smeared glitter back to flakes over `dt` seconds. Returns true while any still moves. */
export function resurface(items: MixItem[], dt: number): boolean {
  const k = Math.exp(-dt / (RESURFACE_S / 3))
  let busy = false
  for (const it of items) {
    if (it.depth > 0.002) {
      it.depth *= k
      busy = true
    } else it.depth = 0
    if (it.stretch > 0.002) {
      it.stretch *= k
      busy = true
    } else it.stretch = 0
  }
  return busy
}
