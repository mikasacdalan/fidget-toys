import { describe, expect, it } from 'vitest'
import { createJellyField, deviation, relaxStep, shownAt, stampFinger, surfaceAt, syncShown, volume, type JellyField } from './jellyField'

const flat = () => createJellyField({ n: 64, half: 1.6, radius: 1.6, floor: 0.05, restAt: () => 0.8 })
const domed = () =>
  createJellyField({ n: 64, half: 1.6, radius: 1.6, floor: 0.05, restAt: (x, z) => 0.8 + 0.1 * (1 - (x * x + z * z) / 2.56) })

describe('jelly field', () => {
  it('starts at its rest shape with no deviation', () => {
    const f = domed()
    expect(surfaceAt(f, 0, 0)).toBeCloseTo(0.9, 2)
    expect(deviation(f)).toBe(0)
  })

  it('a finger carves a dent about a fingertip wide under it', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.5 })
    expect(surfaceAt(f, 0, 0)).toBeGreaterThanOrEqual(0.5)
    expect(surfaceAt(f, 0, 0)).toBeLessThan(0.53)
    // Well outside the fingertip and its fold, the jelly is untouched.
    expect(surfaceAt(f, 1.2, 0)).toBeCloseTo(0.8, 5)
  })

  it('a finger above the surface does nothing', () => {
    const f = flat()
    expect(stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.9 })).toBe(0)
    expect(deviation(f)).toBe(0)
  })

  it('pushed-out jelly piles up in a raised fold round the dent, keeping the volume', () => {
    const f = domed()
    const before = volume(f)
    const removed = stampFinger(f, { x: 0.2, z: -0.1, r: 0.3, tipY: 0.45 })
    expect(removed).toBeGreaterThan(0)
    expect(volume(f)).toBeCloseTo(before, 4)
    const rest = (x: number, z: number) => 0.8 + 0.1 * (1 - (x * x + z * z) / 2.56)
    // A point just outside the fingertip has risen above its rest height.
    expect(surfaceAt(f, 0.2 + 0.38, -0.1)).toBeGreaterThan(rest(0.58, -0.1) + 0.005)
  })

  it('a moving finger pushes more of the fold ahead of it than behind', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.5, dirX: 1, dirZ: 0, ahead: 2 })
    expect(surfaceAt(f, 0.38, 0)).toBeGreaterThan(surfaceAt(f, -0.38, 0))
  })

  it('dent walls curve up smoothly to meet the top level, with no sharp lip', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.4, topY: 0.8 })
    const a = surfaceAt(f, 0.1, 0)
    const b = surfaceAt(f, 0.2, 0)
    expect(a).toBeGreaterThan(0.4)
    expect(b).toBeGreaterThan(a)
    expect(b).toBeLessThan(0.8)
  })

  it('pressing deeper carves deeper, never below the floor', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.6 })
    const shallow = surfaceAt(f, 0, 0)
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.3 })
    expect(surfaceAt(f, 0, 0)).toBeLessThan(shallow)
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: -1 })
    expect(surfaceAt(f, 0, 0)).toBeGreaterThanOrEqual(0.05 - 1e-6)
  })

  it('the shape stays without relaxing, and relaxing slowly smooths it back to rest', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.4 })
    const dent = deviation(f)
    const one = relaxStep(f, 0.3, 0.025)
    // One step barely changes it.
    expect(one).toBeGreaterThan(dent * 0.9)
    let d = one
    for (let i = 0; i < 400 && d > 0; i++) d = relaxStep(f, 0.3, 0.025)
    expect(d).toBe(0)
    expect(surfaceAt(f, 0, 0)).toBeCloseTo(0.8, 6)
  })

  it('cells outside the round tub are never touched', () => {
    const f = flat()
    stampFinger(f, { x: 1.5, z: 0, r: 0.3, tipY: 0.4 })
    // The corner of the grid lies outside the tub.
    expect(surfaceAt(f, 1.55, 1.55)).toBeCloseTo(0.8, 6)
  })
})

describe('jelly field: heavy, rounded folds that meet the wall cleanly', () => {
  const R = 1.6
  const CAP = 0.95
  const MAX_SLOPE = 1.1
  const MARGIN = 0.22
  const restAt = (x: number, z: number) => 0.8 + 0.1 * (1 - (x * x + z * z) / (R * R))
  const settled = () =>
    createJellyField({
      n: 96,
      half: R,
      radius: R,
      floor: 0.05,
      restAt,
      maxSlope: MAX_SLOPE,
      capAt: (x, z) => Math.max(CAP, restAt(x, z) + 0.06),
      wallMargin: MARGIN,
      smooth: 0.15,
    })

  /** Drags a finger along a path, stamping as the slime does: round the wall, then back and forth over one spot. */
  const longDrag = (f: ReturnType<typeof settled>) => {
    const r = 0.27
    const stamp = (x: number, z: number, dx: number, dz: number) =>
      stampFinger(f, { x, z, r, tipY: restAt(x, z) - 0.5, topY: restAt(x, z) + 0.02, dirX: dx, dirZ: dz, ahead: 1.6 })
    // Out from the centre to the wall, then along it.
    for (let s = 0; s <= 40; s++) stamp(((R - r * 0.5) * s) / 40, 0, 1, 0)
    const ring = R - r * 0.5
    for (let s = 0; s <= 120; s++) {
      const a = (s / 120) * Math.PI
      stamp(ring * Math.cos(a), ring * Math.sin(a), -Math.sin(a), Math.cos(a))
    }
    // Repeated strokes over the same area, towards the wall.
    for (let rep = 0; rep < 6; rep++) {
      for (let s = 0; s <= 30; s++) stamp(0.2 + (ring - 0.2) * (s / 30), 0.5, 1, 0)
    }
  }

  const cellXZ = (f: ReturnType<typeof settled>, k: number) => {
    const i = k % f.n
    const j = Math.floor(k / f.n)
    return [-f.half + (i + 0.5) * f.cell, -f.half + (j + 0.5) * f.cell]
  }

  it('after a long drag, no fold is steeper than the slope limit', () => {
    const f = settled()
    longDrag(f)
    let worst = 0
    const { n, h, rest, inside } = f
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i
        if (!inside[k]) continue
        for (const m of [i < n - 1 ? k + 1 : -1, j < n - 1 ? k + n : -1]) {
          if (m < 0 || !inside[m]) continue
          // Folds: the higher of the two is pushed-out jelly (dents keep their fingertip shape).
          const hi = h[k] >= h[m] ? k : m
          if (h[hi] - rest[hi] <= 1e-4) continue
          worst = Math.max(worst, Math.abs(h[k] - h[m]) / f.cell)
        }
      }
    }
    expect(worst).toBeLessThanOrEqual(MAX_SLOPE * 1.05)
  })

  it('the jelly never piles up past its cap', () => {
    const f = settled()
    longDrag(f)
    let over = 0
    for (let k = 0; k < f.h.length; k++) {
      if (!f.inside[k]) continue
      const [x, z] = cellXZ(f, k)
      over = Math.max(over, f.h[k] - Math.max(CAP, restAt(x, z) + 0.06))
    }
    expect(over).toBeLessThanOrEqual(1e-4)
  })

  it('keeps its volume through a long drag', () => {
    const f = settled()
    const before = volume(f)
    longDrag(f)
    expect(Math.abs(volume(f) - before) / before).toBeLessThan(0.01)
  })

  it('cells against the tub wall stay at rest, so the jelly meets the wall cleanly', () => {
    const f = settled()
    longDrag(f)
    let worst = 0
    for (let k = 0; k < f.h.length; k++) {
      if (!f.inside[k]) continue
      const [x, z] = cellXZ(f, k)
      if (R - Math.hypot(x, z) > f.cell * 1.5) continue
      worst = Math.max(worst, Math.abs(f.h[k] - f.rest[k]))
    }
    expect(worst).toBeLessThan(0.01)
    // And the surface right at the rim (as the rim vertices sample it) is at rest all the way round.
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const x = R * Math.cos(a)
      const z = R * Math.sin(a)
      expect(Math.abs(surfaceAt(f, x, z) - restAt(x, z))).toBeLessThan(0.01)
    }
  })

  it('the shape is kept after the finger lifts', () => {
    const f = settled()
    stampFinger(f, { x: 0, z: 0, r: 0.27, tipY: 0.45, topY: 0.92 })
    expect(surfaceAt(f, 0, 0)).toBeLessThan(0.6)
  })
})

describe('jelly field: smooth, rounded troughs with no cliffs', () => {
  const R = 1.6
  const restAt = (x: number, z: number) => 0.8 + 0.1 * (1 - (x * x + z * z) / (R * R))
  const make = (dentSlope?: number) =>
    createJellyField({ n: 96, half: R, radius: R, floor: 0.05, restAt, maxSlope: 1, smooth: 0.15, wallMargin: 0.22, dentSlope, capAt: (x, z) => Math.max(0.95, restAt(x, z) + 0.06) })
  const r = 0.27
  /** A drag round a loop, the way the trough in the feedback screenshot was made. */
  const loopDrag = (f: JellyField) => {
    let last = [0, 0]
    for (let s = 0; s <= 160; s++) {
      const a = (s / 160) * Math.PI * 2
      const x = 0.6 * Math.cos(a)
      const z = 0.6 * Math.sin(a)
      stampFinger(f, { x, z, r, tipY: restAt(x, z) - 0.5, topY: restAt(x, z) + 0.02, dirX: -Math.sin(a), dirZ: Math.cos(a), ahead: 1.6 })
      last = [x, z]
    }
    return last
  }
  /** Steepest neighbour-to-neighbour slope in a buffer, away from a point (the finger last pressing). */
  const steepest = (f: JellyField, buf: Float32Array, away: number[], keep: number) => {
    let worst = 0
    for (let j = 0; j < f.n - 1; j++) {
      for (let i = 0; i < f.n - 1; i++) {
        const k = j * f.n + i
        if (!f.inside[k] || !f.inside[k + 1] || !f.inside[k + f.n]) continue
        const x = -f.half + (i + 0.5) * f.cell
        const z = -f.half + (j + 0.5) * f.cell
        if (Math.hypot(x - away[0], z - away[1]) < keep) continue
        worst = Math.max(worst, Math.abs(buf[k + 1] - buf[k]) / f.cell, Math.abs(buf[k + f.n] - buf[k]) / f.cell)
      }
    }
    return worst
  }

  it('dent walls slump to no steeper than the dent slope, away from the finger, keeping the volume', () => {
    const f = make(1.2)
    const before = volume(f)
    const last = loopDrag(f)
    // Away from where the finger still presses, nothing is a cliff.
    expect(steepest(f, f.h, last, r * 1.6)).toBeLessThan(1.2 * 1.6)
    expect(Math.abs(volume(f) - before) / before).toBeLessThan(0.01)
    // Without the limit the same drag leaves much steeper walls.
    const g = make()
    loopDrag(g)
    expect(steepest(g, g.h, last, r * 1.6)).toBeGreaterThan(steepest(f, f.h, last, r * 1.6))
  })

  it('the drawn surface is a soft blur of the jelly: smoother, the same on average, at rest at the wall', () => {
    const f = make(1.2)
    loopDrag(f)
    const shown = syncShown(f)
    expect(steepest(f, shown, [9, 9], 0)).toBeLessThan(steepest(f, f.h, [9, 9], 0))
    // The trough is still there, just rounded.
    expect(shownAt(f, 0.6, 0)).toBeLessThan(restAt(0.6, 0) - 0.15)
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const x = R * Math.cos(a)
      const z = R * Math.sin(a)
      expect(Math.abs(shownAt(f, x, z) - restAt(x, z))).toBeLessThan(0.01)
    }
  })

  it('only recomputes the drawn surface after the jelly changes', () => {
    const f = make()
    expect(shownAt(f, 0, 0)).toBeCloseTo(restAt(0, 0), 3)
    stampFinger(f, { x: 0, z: 0, r, tipY: 0.5 })
    const v = f.version
    const a = syncShown(f)
    expect(f.shownVersion).toBe(v)
    expect(shownAt(f, 0, 0)).toBeLessThan(0.7)
    expect(syncShown(f)).toBe(a)
    relaxStep(f, 0.3, 0.02)
    expect(f.version).toBeGreaterThan(v)
  })
})
