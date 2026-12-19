import { describe, expect, it } from 'vitest'
import { taperAt, TUBE_SIDES, tubeIndices, writeTube } from './syrupTube'

describe('syrup tube', () => {
  const n = 20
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

  it('lies flat and wide on the surface, tapering to rounded tips at the ends', () => {
    writeTube(pts, ups, n, 0.04, 0.02, pos, nor)
    let maxY = 0
    let maxSide = 0
    const mid = Math.floor(n / 2)
    for (let s = 0; s < TUBE_SIDES; s++) {
      const v = (mid * TUBE_SIDES + s) * 3
      maxY = Math.max(maxY, Math.abs(pos[v + 1] - 0.5))
      maxSide = Math.max(maxSide, Math.hypot(pos[v] - pts[mid * 3], pos[v + 2] - pts[mid * 3 + 2]))
      expect(Math.hypot(nor[v], nor[v + 1], nor[v + 2])).toBeCloseTo(1, 5)
    }
    expect(maxY).toBeCloseTo(0.02, 3)
    expect(maxSide).toBeGreaterThan(0.035)
    expect(taperAt(0, n)).toBeLessThan(0.7)
    expect(taperAt(0, n)).toBeGreaterThan(0)
    expect(taperAt(mid, n)).toBe(1)
    expect(taperAt(n - 1, n)).toBeCloseTo(taperAt(0, n), 9)
  })
})
