import { describe, expect, it } from 'vitest'
import { heapTone, beadProfile, softenNormals, charmToneIndex, CHARM_TONES, signedArea, circleOutline, citrusColors, heartOutline, ORANGE, pillow, pillowHeight, starOutline } from './charmShapes'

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
    for (const kind of ['star', 'heart', 'bead'] as const) {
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

  it('the same charm always gets the same tone; fruit has one', () => {
    expect(charmToneIndex('star', 7)).toBe(charmToneIndex('star', 7))
    expect(charmToneIndex('fruit', 9)).toBe(0)
  })
})

describe('pony bead', () => {
  it('is a rounded barrel with a hole through it', () => {
    const p = beadProfile(0.017, 0.05, 0.03)
    const rs = p.map(([r]) => r)
    const ys = p.map(([, y]) => y)
    expect(Math.min(...rs)).toBeCloseTo(0.017, 4)
    expect(Math.max(...rs)).toBeCloseTo(0.05, 4)
    expect(Math.min(...ys)).toBeCloseTo(-0.03, 4)
    expect(Math.max(...ys)).toBeCloseTo(0.03, 4)
    // Closed, and never reaching the axis: the hole stays open.
    expect(p[0][0]).toBeCloseTo(p[p.length - 1][0], 6)
    expect(p[0][1]).toBeCloseTo(p[p.length - 1][1], 6)
    expect(rs.every((r) => r > 0.016)).toBe(true)
  })
})

describe('soft normals', () => {
  it('leave the middle of the top alone and tip the rim and underside upwards, staying unit length', () => {
    const n = new Float32Array([0, 1, 0, 1, 0, 0, 0, -1, 0])
    softenNormals(n, new Float32Array([0.2, 1, 0.5]), new Uint8Array([1, 1, 0]))
    expect([...n.slice(0, 3)]).toEqual([0, 1, 0])
    expect(n[4]).toBeGreaterThan(0.5)
    expect(n[7]).toBeGreaterThan(0)
    for (let i = 0; i < 3; i++) expect(Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2])).toBeCloseTo(1, 5)
  })
})

describe('heap tones', () => {
  it('every heap shows all of its kind\'s tones', () => {
    for (const kind of ['star', 'heart', 'bead'] as const) {
      const seen = new Set(Array.from({ length: 20 }, (_, k) => charmToneIndex(kind, heapTone(k))))
      expect(seen.size).toBe(CHARM_TONES[kind].length)
    }
  })
})
