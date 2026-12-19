import { describe, expect, it } from 'vitest'
import { chaikin, relaxPath, taperAt, thicknessAlong, TUBE_SIDES, tubeIndices, writeTube } from './syrupTube'

describe('syrup bead', () => {
  const n = 40
  const pts = new Float32Array(n * 3)
  const ups = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    pts.set([i * 0.03, 0.5, Math.sin(i * 0.3) * 0.05], i * 3)
    ups.set([0, 1, 0], i * 3)
  }
  const pos = new Float32Array(n * TUBE_SIDES * 3)
  const nor = new Float32Array(n * TUBE_SIDES * 3)

  it('is one closed tube: indices cover every segment and stay in range', () => {
    const idx = tubeIndices(n)
    expect(idx.length).toBe((n - 1) * TUBE_SIDES * 6)
    expect(Math.max(...idx)).toBe(n * TUBE_SIDES - 1)
    expect(writeTube(pts, ups, n, 0.04, 0.02, pos, nor)).toBe(idx.length)
  })

  it('sits on the surface: a domed top, a nearly flat underside, wider than tall', () => {
    writeTube(pts, ups, n, 0.04, 0.02, pos, nor)
    const mid = Math.floor(n / 2)
    let top = -1
    let bottom = 1
    let side = 0
    for (let s = 0; s < TUBE_SIDES; s++) {
      const v = (mid * TUBE_SIDES + s) * 3
      top = Math.max(top, pos[v + 1] - 0.5)
      bottom = Math.min(bottom, pos[v + 1] - 0.5)
      side = Math.max(side, Math.hypot(pos[v] - pts[mid * 3], pos[v + 2] - pts[mid * 3 + 2]))
      expect(Math.hypot(nor[v], nor[v + 1], nor[v + 2])).toBeCloseTo(1, 5)
      // No normal faces down or flat sideways: the edge stays lit, with no dark outline.
      expect(nor[v + 1]).toBeGreaterThan(0.3)
    }
    expect(top).toBeCloseTo(0.02, 3)
    expect(bottom).toBeGreaterThan(-0.003)
    expect(side).toBeGreaterThan(0.0399)
  })

  it('starts with a round drop and thins into a longer tail', () => {
    expect(taperAt(0, n)).toBeGreaterThan(0.3)
    expect(taperAt(Math.floor(n / 2), n)).toBe(1)
    expect(taperAt(n - 1, n)).toBeLessThan(0.15)
    expect(taperAt(n - 4, n)).toBeLessThan(0.6)
    expect(taperAt(3, n)).toBeGreaterThan(0.9)
  })

  it('cuts the corners of a kinked path, keeping its ends', () => {
    const kinked = [0, 0, 1, 0, 1, 1]
    const s = chaikin(kinked, 2)
    expect(s.slice(0, 2)).toEqual([0, 0])
    expect(s.slice(-2)).toEqual([1, 1])
    // The corner point itself is gone: nothing comes as close to (1, 0) as before.
    let nearest = Infinity
    for (let k = 0; k < s.length; k += 2) nearest = Math.min(nearest, Math.hypot(s[k] - 1, s[k + 1]))
    expect(nearest).toBeGreaterThan(0.1)
  })

  it('is thicker where the syrup coiled (poured slowly) than along a quick straight run', () => {
    const raw: number[] = []
    for (let i = 0; i < 20; i++) raw.push(i * 0.035, 0)
    // A coil at the end, where the pointer rested.
    for (let i = 0; i < 24; i++) raw.push(0.7 + Math.cos(i * 0.7) * 0.05, Math.sin(i * 0.7) * 0.05)
    const samples = [0.2, 0, 0.7, 0]
    const t = thicknessAlong(samples, raw, new Float32Array(2))
    expect(t[1]).toBeGreaterThan(t[0] + 0.2)
  })
})

describe('relaxed path', () => {
  it('rounds a sharp turn out wider, keeping its ends', () => {
    const xz: number[] = []
    for (let i = 0; i <= 10; i++) xz.push(i * 0.02, 0)
    for (let i = 1; i <= 10; i++) xz.push(0.2 - i * 0.02, 0.02 * i * 0.3)
    const before = xz.slice()
    relaxPath(xz, 6)
    expect(xz.slice(0, 2)).toEqual(before.slice(0, 2))
    expect(xz.slice(-2)).toEqual(before.slice(-2))
    // The tip of the turn has been pulled in.
    expect(xz[20]).toBeLessThan(0.19)
  })
})
