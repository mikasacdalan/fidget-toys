/*
  The drizzle's mesh: syrup piped on top of the slime. Along a stream lying on the jelly it is a
  flattened, glossy bead: a soft rounded top over a nearly flat underside that spreads a little
  wider where it touches the surface. It starts with a round drop and thins to a tail at the end,
  and is a touch thicker where the syrup was poured slowly (where it coiled). Its points carry
  their own "up" (the surface normal under them), so it lies on the jelly's slopes rather than
  twisting. Writes into preallocated buffers, so a stream being poured, or riding a moving
  surface, never allocates per frame.
*/

/** Vertices round the bead's cross-section. */
export const TUBE_SIDES = 12
/** Samples over which the start rounds off into a drop, and the end thins into a tail. */
export const TUBE_TAPER = 4
export const TUBE_TAIL = 12

/** Triangle indices for a tube of up to `maxSamples` samples (draw (n - 1) * SIDES * 6 of them). */
export function tubeIndices(maxSamples: number): Uint32Array {
  const out = new Uint32Array(Math.max(0, maxSamples - 1) * TUBE_SIDES * 6)
  let o = 0
  for (let i = 0; i < maxSamples - 1; i++) {
    for (let s = 0; s < TUBE_SIDES; s++) {
      const a = i * TUBE_SIDES + s
      const b = i * TUBE_SIDES + ((s + 1) % TUBE_SIDES)
      const c = a + TUBE_SIDES
      const d = b + TUBE_SIDES
      out[o++] = a
      out[o++] = c
      out[o++] = b
      out[o++] = b
      out[o++] = c
      out[o++] = d
    }
  }
  return out
}

/**
 * How thick the bead is at sample i of n: full along the middle; at the start it rounds off into
 * a drop, at the end it thins gradually into a tail.
 */
export function taperAt(i: number, n: number): number {
  const fromEnd = n - 1 - i
  let k = 1
  if (i < TUBE_TAPER) {
    const t = (i + 0.5) / (TUBE_TAPER + 0.5)
    k = Math.min(k, Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))))
  }
  const tail = Math.min(TUBE_TAIL, Math.max(2, Math.floor(n / 3)))
  if (fromEnd < tail) k = Math.min(k, Math.pow((fromEnd + 0.4) / (tail + 0.4), 0.75))
  return k
}

/**
 * Rounds the corners of a path (flat x, z pairs) by Chaikin's corner cutting, keeping its two
 * ends where they are. Each round cuts every corner, so a kinked stream comes out as smooth curves.
 */
export function chaikin(pts: readonly number[], rounds = 2): number[] {
  let cur = pts.slice()
  for (let r = 0; r < rounds; r++) {
    const n = Math.floor(cur.length / 2)
    if (n < 3) return cur
    const out = [cur[0], cur[1]]
    for (let k = 0; k + 1 < n; k++) {
      const ax = cur[k * 2]
      const az = cur[k * 2 + 1]
      const bx = cur[k * 2 + 2]
      const bz = cur[k * 2 + 3]
      if (k > 0) out.push(0.75 * ax + 0.25 * bx, 0.75 * az + 0.25 * bz)
      if (k + 2 < n) out.push(0.25 * ax + 0.75 * bx, 0.25 * az + 0.75 * bz)
    }
    out.push(cur[(n - 1) * 2], cur[(n - 1) * 2 + 1])
    cur = out
  }
  return cur
}

/**
 * How thick the syrup is at each sample (about 1): slowly poured syrup coils and piles up, so where
 * the stream's own raw points crowd round a sample it is thicker; a quick, straight run is thinner.
 * Plus a slight slow wobble, as a hand-poured line is never perfectly even.
 */
export function thicknessAlong(samples: readonly number[], raw: readonly number[], out: Float32Array, reach = 0.09): Float32Array {
  const n = Math.floor(samples.length / 2)
  const m = Math.floor(raw.length / 2)
  const r2 = reach * reach
  for (let i = 0; i < n; i++) {
    const x = samples[i * 2]
    const z = samples[i * 2 + 1]
    let near = 0
    for (let k = 0; k < m; k++) {
      const dx = raw[k * 2] - x
      const dz = raw[k * 2 + 1] - z
      if (dx * dx + dz * dz < r2) near++
    }
    // A straight run has about 2·reach / step points nearby (5 at the usual spacing).
    const crowd = Math.min(1, Math.max(0, (near - 5) / 8))
    out[i] = 0.82 + 0.38 * crowd + 0.05 * Math.sin(i * 0.37) * Math.sin(i * 0.11 + 1)
  }
  return out
}

/** The bead's shape round its cross-section, for side s: [across, up], both -1..1 (up from -0.1). */
function section(s: number): [number, number] {
  const th = (s / TUBE_SIDES) * Math.PI * 2
  const c = Math.cos(th)
  const si = Math.sin(th)
  // Upper half: a soft dome. Lower half: nearly flat, spreading wider where it meets the surface.
  if (si >= 0) return [c, Math.pow(si, 0.75)]
  return [c * (1 + 0.12 * (1 - Math.abs(c))), si * 0.1]
}
const SECTION = Array.from({ length: TUBE_SIDES }, (_, s) => section(s))

/**
 * Writes the bead's vertices and normals. `pts` and `ups` hold n samples as x, y, z each (pts on
 * the surface); `width` and `height` are its half-width and height; `thick` (optional) scales both
 * along the stream. Returns the number of indices to draw.
 *
 * The normals are those of the dome, bent upwards at the sides and underneath: the syrup is lit as
 * from above all round, so its edge never goes dark into an outline against the slime.
 */
export function writeTube(pts: Float32Array, ups: Float32Array, n: number, width: number, height: number, pos: Float32Array, nor: Float32Array, thick?: Float32Array): number {
  if (n < 2) return 0
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 3
    const b = Math.min(n - 1, i + 1) * 3
    let tx = pts[b] - pts[a]
    let ty = pts[b + 1] - pts[a + 1]
    let tz = pts[b + 2] - pts[a + 2]
    const tl = Math.hypot(tx, ty, tz) || 1
    tx /= tl
    ty /= tl
    tz /= tl
    const ux0 = ups[i * 3]
    const uy0 = ups[i * 3 + 1]
    const uz0 = ups[i * 3 + 2]
    // Side = tangent × up; then up made square to the tangent.
    let sx = ty * uz0 - tz * uy0
    let sy = tz * ux0 - tx * uz0
    let sz = tx * uy0 - ty * ux0
    const sl = Math.hypot(sx, sy, sz) || 1
    sx /= sl
    sy /= sl
    sz /= sl
    const ux = sy * tz - sz * ty
    const uy = sz * tx - sx * tz
    const uz = sx * ty - sy * tx
    const k = taperAt(i, n) * (thick ? thick[i] : 1)
    // Thinner parts are flatter too, but never vanish in height before they do in width.
    const w = width * k
    const h = height * Math.sqrt(k)
    for (let s = 0; s < TUBE_SIDES; s++) {
      const [c, up] = SECTION[s]
      const v = (i * TUBE_SIDES + s) * 3
      pos[v] = pts[i * 3] + sx * c * w + ux * up * h
      pos[v + 1] = pts[i * 3 + 1] + sy * c * w + uy * up * h
      pos[v + 2] = pts[i * 3 + 2] + sz * c * w + uz * up * h
      // The dome's normal (its radius scaled by the other half-size), lifted towards up.
      const side = c * h
      const lift = up > 0 ? up * w : 0
      const bend = 0.55 * w
      let nx = sx * side + ux * (lift + bend)
      let ny = sy * side + uy * (lift + bend)
      let nz = sz * side + uz * (lift + bend)
      const nl = Math.hypot(nx, ny, nz) || 1
      nx /= nl
      ny /= nl
      nz /= nl
      nor[v] = nx
      nor[v + 1] = ny
      nor[v + 2] = nz
    }
  }
  return (n - 1) * TUBE_SIDES * 6
}

/**
 * Smooths an evenly sampled path (flat x, z pairs) in place by a few passes of neighbour averaging,
 * ends fixed: no bend is left tighter than about the syrup's width, so its sides never fold over
 * each other on the inside of a sharp turn.
 */
export function relaxPath(xz: number[], passes = 12): number[] {
  const n = Math.floor(xz.length / 2)
  if (n < 3) return xz
  const tmp = xz.slice()
  for (let p = 0; p < passes; p++) {
    for (let k = 1; k + 1 < n; k++) {
      tmp[k * 2] = 0.25 * xz[k * 2 - 2] + 0.5 * xz[k * 2] + 0.25 * xz[k * 2 + 2]
      tmp[k * 2 + 1] = 0.25 * xz[k * 2 - 1] + 0.5 * xz[k * 2 + 1] + 0.25 * xz[k * 2 + 3]
    }
    for (let k = 2; k + 2 < xz.length; k++) xz[k] = tmp[k]
  }
  return xz
}
