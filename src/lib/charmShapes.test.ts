import { describe, expect, it } from 'vitest'
import { charmToneIndex, CHARM_TONES, signedArea, circleOutline, citrusColors, heartOutline, ORANGE, pillow, pillowHeight, starOutline } from './charmShapes'

describe('charm shapes', () => {
  it('a pillow is domed in the middle and comes down to a thin, rounded rim', () => {
    expect(pillowHeight(0, 1)).toBe(1)
    expect(pillowHeight(0.5, 1)).toBeGreaterThan(0.9)
    expect(pillowHeight(1, 1)).toBe(0)
  })

  it('inflates an outline to its full width and height, every triangle indexing a real vertex', () => {
    const p = pillow(circleOutline(0.08, 32), 0.02, 0.012, 6)
    const n = p.positions.length / 3
    let maxR = 0
    let maxY = -1
    let minY = 1
    for (let i = 0; i < n; i++) {
      maxR = Math.max(maxR, Math.hypot(p.positions[i * 3], p.positions[i * 3 + 2]))
      maxY = Math.max(maxY, p.positions[i * 3 + 1])
      minY = Math.min(minY, p.positions[i * 3 + 1])
    }
    expect(maxR).toBeCloseTo(0.08, 5)
    expect(maxY).toBeCloseTo(0.02, 5)
    expect(minY).toBeCloseTo(-0.012, 5)
    expect(p.index.length % 3).toBe(0)
    expect(Math.max(...p.index)).toBeLessThan(n)
  })

  it('the star has five round points, the heart two lobes and a point', () => {
    const star = starOutline(0.085, 0.045)
    const r = star.map(([x, y]) => Math.hypot(x, y))
    expect(Math.max(...r)).toBeCloseTo(0.085, 3)
    expect(Math.min(...r)).toBeCloseTo(0.045, 3)
    const heart = heartOutline(0.08)
    const ys = heart.map(([, y]) => y)
    expect(Math.min(...ys)).toBeLessThan(-0.06)
    expect(Math.max(...ys)).toBeGreaterThan(0.05)
  })

  it('a citrus slice has a rind round the edge, pale lines between the segments and juicy flesh', () => {
    const p = pillow(circleOutline(0.08, 96), 0.012, 0.01, 8)
    const c = citrusColors(p)
    const count = (col: readonly number[]) => {
      let k = 0
      for (let i = 0; i < p.ring.length; i++) if (Math.abs(c[i * 3] - col[0]) < 1e-6 && Math.abs(c[i * 3 + 1] - col[1]) < 1e-6) k++
      return k
    }
    expect(count(ORANGE.rind)).toBeGreaterThan(0)
    expect(count(ORANGE.pith)).toBeGreaterThan(0)
    expect(count(ORANGE.flesh)).toBeGreaterThan(count(ORANGE.pith) / 4)
  })
  it('faces outward whichever way the outline runs: the top faces up', () => {
    for (const o of [circleOutline(0.08, 24), circleOutline(0.08, 24).reverse(), heartOutline(0.08, 40)]) {
      expect(Math.abs(signedArea(o))).toBeGreaterThan(0)
      const p = pillow(o, 0.02, 0.01, 4)
      // The first triangle is in the top fan: its normal points up.
      const v = (i: number) => [p.positions[i * 3], p.positions[i * 3 + 1], p.positions[i * 3 + 2]]
      const [a, b, c] = [v(p.index[0]), v(p.index[1]), v(p.index[2])]
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      expect(u[2] * w[0] - u[0] * w[2]).toBeGreaterThan(0)
    }
  })
})

describe('charm tones', () => {
  it('stars and hearts come in a mix of soft colours; neighbours differ', () => {
    for (const kind of ['star', 'heart'] as const) {
      const seen = new Set<number>()
      for (let n = 0; n < 12; n++) {
        const t = charmToneIndex(kind, n)
        expect(t).toBeGreaterThanOrEqual(0)
        expect(t).toBeLessThan(CHARM_TONES[kind].length)
        if (n > 0) expect(t).not.toBe(charmToneIndex(kind, n - 1))
        seen.add(t)
      }
      expect(seen.size).toBe(CHARM_TONES[kind].length)
    }
    expect(CHARM_TONES.star.length).toBeGreaterThanOrEqual(4)
  })

  it('the same charm always gets the same tone; pearls and fruit have one', () => {
    expect(charmToneIndex('star', 7)).toBe(charmToneIndex('star', 7))
    expect(charmToneIndex('pearl', 5)).toBe(0)
    expect(charmToneIndex('fruit', 9)).toBe(0)
  })
})
