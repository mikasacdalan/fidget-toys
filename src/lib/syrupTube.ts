/*
  The drizzle's mesh: one smooth, slightly flattened tube along a stream lying on the slime, with
  rounded, tapered ends. Its points carry their own "up" (the surface normal under them), so the
  tube lies on the jelly's slopes rather than twisting. Writes into preallocated buffers, so a
  stream being poured, or riding a moving surface, never allocates per frame.
*/

/** Vertices round the tube. */
export const TUBE_SIDES = 8
/** Samples at each end over which the tube tapers to a rounded tip. */
export const TUBE_TAPER = 4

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

/** How thick the tube is at sample i of n: full along the middle, easing to a rounded tip at the ends. */
export function taperAt(i: number, n: number): number {
  const e = Math.min(i, n - 1 - i)
  if (e >= TUBE_TAPER) return 1
  const t = (e + 0.5) / (TUBE_TAPER + 0.5)
  return Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)))
}

/**
 * Writes the tube's vertices and normals. `pts` and `ups` hold n samples as x, y, z each; `width`
 * and `height` are the tube's half-sizes (a syrup stream is wider than it is tall). Returns the
 * number of indices to draw.
 */
export function writeTube(pts: Float32Array, ups: Float32Array, n: number, width: number, height: number, pos: Float32Array, nor: Float32Array): number {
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
    const k = taperAt(i, n)
    const w = width * k
    const h = height * k
    for (let s = 0; s < TUBE_SIDES; s++) {
      const th = (s / TUBE_SIDES) * Math.PI * 2
      const c = Math.cos(th)
      const si = Math.sin(th)
      const v = (i * TUBE_SIDES + s) * 3
      pos[v] = pts[i * 3] + sx * c * w + ux * si * h
      pos[v + 1] = pts[i * 3 + 1] + sy * c * w + uy * si * h
      pos[v + 2] = pts[i * 3 + 2] + sz * c * w + uz * si * h
      // The ellipse's normal: its radius direction scaled by the other half-size.
      let nx = sx * c * height + ux * si * width
      let ny = sy * c * height + uy * si * width
      let nz = sz * c * height + uz * si * width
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
