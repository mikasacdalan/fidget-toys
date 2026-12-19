import { describe, expect, it } from 'vitest'
import {
  bubbleNear,
  bubblesAlongPath,
  COLLAR_R,
  distanceToOutline,
  filletPolygon,
  insidePolygon,
  isPopVariant,
  offsetOutline,
  popFloor,
  POP_LAYOUTS,
  POP_VARIANTS,
  RIDGE_R,
  RIM_W,
  scanSpan,
  signedArea,
  SPACING,
} from './popLayout'
import { bubblePosition, createGrid } from './popGrid'

const ROWS = {
  round: [3, 5, 6, 6, 5, 3],
  popsicle: [2, 4, 5, 5, 5, 5, 5, 1],
  watermelon: [2, 4, 5, 6, 4, 8],
}

describe('pop-it variants', () => {
  it('has the three shapes', () => {
    expect(POP_VARIANTS).toEqual(['round', 'popsicle', 'watermelon'])
    expect(isPopVariant('popsicle')).toBe(true)
    expect(isPopVariant('square')).toBe(false)
    expect(isPopVariant(undefined)).toBe(false)
  })

  for (const v of POP_VARIANTS) {
    describe(v, () => {
      const L = POP_LAYOUTS[v]

      it('has its rows of bubbles', () => {
        expect(L.rows).toEqual(ROWS[v])
        expect(L.bubbles).toHaveLength(ROWS[v].reduce((a, b) => a + b, 0))
        expect(L.bubbleColor).toHaveLength(L.bubbles.length)
        expect(createGrid(L.rows).popped).toHaveLength(L.bubbles.length)
      })

      it('never overlaps two bubbles', () => {
        for (let i = 0; i < L.bubbles.length; i++)
          for (let j = i + 1; j < L.bubbles.length; j++) {
            const d = Math.hypot(L.bubbles[i][0] - L.bubbles[j][0], L.bubbles[i][1] - L.bubbles[j][1])
            expect(d).toBeGreaterThanOrEqual(2 * COLLAR_R + 0.03)
          }
      })

      it('keeps every bubble, with its collar, inside the outline', () => {
        for (const [x, z] of L.bubbles) {
          expect(insidePolygon(L.outline, x, z)).toBe(true)
          expect(distanceToOutline(L.outline, x, z)).toBeGreaterThanOrEqual(COLLAR_R + 0.025)
        }
      })

      it('keeps every ridge between bubbles, inside the outline', () => {
        for (const ridge of L.ridges) {
          for (let k = 0; k < ridge.length - 1; k++) {
            for (let s = 0; s <= 10; s++) {
              const x = ridge[k][0] + ((ridge[k + 1][0] - ridge[k][0]) * s) / 10
              const z = ridge[k][1] + ((ridge[k + 1][1] - ridge[k][1]) * s) / 10
              for (const [bx, bz] of L.bubbles) expect(Math.hypot(x - bx, z - bz)).toBeGreaterThan(COLLAR_R + 0.015)
              expect(distanceToOutline(L.outline, x, z) < 0.01 || insidePolygon(L.outline, x, z)).toBe(true)
            }
          }
        }
      })

      it('is centred, and fits the framing about as well as the round one', () => {
        const outer = offsetOutline(L.outline, RIM_W)
        const xs = outer.map((p) => p[0])
        const zs = outer.map((p) => p[1])
        expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0, 6)
        expect(Math.min(...zs) + Math.max(...zs)).toBeCloseTo(0, 6)
        expect(L.half[0] * L.scale).toBeLessThanOrEqual(2.1)
        expect(L.half[1] * L.scale).toBeLessThanOrEqual(2.1)
      })

      it('gives plate colours in range', () => {
        for (const [x, z] of L.bubbles) {
          for (const c of L.plateColor(x, z)) {
            expect(c).toBeGreaterThanOrEqual(0)
            expect(c).toBeLessThanOrEqual(255)
          }
        }
      })

      it('finds each bubble at its centre, and none far outside', () => {
        L.bubbles.forEach(([x, z], i) => expect(bubbleNear(L.bubbles, x + 0.05, z - 0.05, 0.25)).toBe(i))
        expect(bubbleNear(L.bubbles, 50, 50, 0.25)).toBe(-1)
      })
    })
  }

  /** Bubble indices by row. */
  const rowsOf = (L: (typeof POP_LAYOUTS)[keyof typeof POP_LAYOUTS]) => {
    let start = 0
    return L.rows.map((n) => {
      const r = Array.from({ length: n }, (_, k) => start + k)
      start += n
      return r
    })
  }

  for (const v of ['popsicle', 'watermelon'] as const) {
    it(`centres every straight row of the ${v} with equal margins to the rim`, () => {
      const L = POP_LAYOUTS[v]
      for (const r of rowsOf(L)) {
        const pts = r.map((i) => L.bubbles[i])
        const z = pts[0][1]
        if (!pts.every((p) => Math.abs(p[1] - z) < 1e-9)) continue // the curved rind
        const xs = pts.map((p) => p[0])
        // Even spacing.
        for (let k = 1; k < xs.length; k++) expect(xs[k] - xs[k - 1]).toBeCloseTo(SPACING, 9)
        // Centred on the shape's axis.
        expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0, 6)
        // Equal margins to the outline, except where the popsicle's bite eats the left one.
        const span = scanSpan(L.outline, z, 0)!
        const left = Math.min(...xs) - span[0]
        const right = span[1] - Math.max(...xs)
        if (!(v === 'popsicle' && z < pts[0][1] + 1e-9 && r[0] === 0)) expect(left).toBeCloseTo(right, 2)
      }
    })
  }

  it('gives the 5-wide popsicle body the same margin on both sides', () => {
    const L = POP_LAYOUTS.popsicle
    const body = rowsOf(L).filter((r) => r.length === 5)
    expect(body).toHaveLength(5)
    for (const r of body) {
      const z = L.bubbles[r[0]][1]
      const span = scanSpan(L.outline, z, 0)!
      expect(L.bubbles[r[0]][0] - span[0]).toBeCloseTo(span[1] - L.bubbles[r[4]][0], 6)
    }
  })

  it('changes the popsicle colour only on a ridge line, or where the stick leaves the body', () => {
    const L = POP_LAYOUTS.popsicle
    const ridgeZ = L.ridges.map((r) => r[0][1])
    const bodyBottom = Math.max(...L.bubbles.slice(0, 31).map((b) => b[1])) + COLLAR_R + 0.1
    const lines = [...ridgeZ, bodyBottom]
    const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
    const zs = L.outline.map((p) => p[1])
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.01) {
      const near = lines.some((l) => Math.abs(z - l) <= RIDGE_R)
      if (near) continue
      const span = scanSpan(L.outline, z, 0)
      if (!span) continue
      // No wobble: one colour across the whole row.
      const c = hex(L.plateColor(span[0] + 0.01, z))
      for (let x = span[0]; x <= span[1]; x += 0.1) expect(hex(L.plateColor(x, z))).toBe(c)
    }
    // Each bubble matches the plate round it.
    L.bubbles.forEach(([x, z], i) => expect(hex(L.plateColor(x, z))).toBe(L.bubbleColor[i]))
    // Butter for the 2 and 4 rows, rose for three, lavender for two, butter stick.
    const c = L.bubbleColor
    expect([c[0], c[2], c[6], c[16], c[21], c[26], c[31]]).toEqual(['#e2d08c', '#e2d08c', '#e2a0a8', '#e2a0a8', '#a9b0d4', '#a9b0d4', '#e2d08c'])
  })

  it('keeps every popsicle ridge clear of the bite, running wall to wall', () => {
    const L = POP_LAYOUTS.popsicle
    const bite = L.bite!
    for (const [[x0, z], [x1]] of L.ridges) {
      for (let x = x0; x <= x1; x += 0.02) expect(Math.hypot(x - bite.x, z - bite.z)).toBeGreaterThan(bite.r + RIDGE_R + 0.05)
      // The left end on the straight left wall below the bite, not on the bite's arc.
      expect(x0).toBeCloseTo(Math.min(...L.outline.map((p) => p[0])), 3)
    }
    expect(L.ridges).toHaveLength(6)
  })

  it('puts the watermelon flesh and rind boundary on the curved ridge, rind bubbles evenly along it', () => {
    const L = POP_LAYOUTS.watermelon
    const arc = L.ridges[L.ridges.length - 1]
    expect(arc.length).toBeGreaterThan(2)
    // Centre of the arc: the slice's tip.
    const rind = L.bubbles.slice(21)
    const gaps = rind.slice(1).map((b, k) => Math.hypot(b[0] - rind[k][0], b[1] - rind[k][1]))
    for (const g of gaps) expect(g).toBeCloseTo(SPACING, 6)
    rind.forEach((b, k) => expect(b[0]).toBeCloseTo(-rind[7 - k][0], 9))
    // Just inside the ridge is flesh, just outside is rind.
    const [ax, az] = arc[16]
    const [bx, bz] = arc[15]
    const nx = -(bz - az)
    const nz = bx - ax
    const l = Math.hypot(nx, nz)
    const hex = (c: number[]) => c.map((v) => Math.round(v)).join(',')
    const inner = L.plateColor(ax - (nx / l) * 0.04, az - (nz / l) * 0.04)
    const outer = L.plateColor(ax + (nx / l) * 0.04, az + (nz / l) * 0.04)
    expect(new Set([hex(inner), hex(outer)]).size).toBe(2)
    expect([hex(inner), hex(outer)].sort()).toEqual([hex(L.plateColor(0, L.bubbles[0][1])), hex(L.plateColor(rind[3][0], rind[3][1]))].sort())
  })

  it('lays the round one out exactly as before', () => {
    const L = POP_LAYOUTS.round
    const g = createGrid(ROWS.round)
    L.bubbles.forEach(([x, z], i) => {
      const [ox, oz] = bubblePosition(g, i, SPACING)
      expect(x).toBeCloseTo(ox, 9)
      expect(z).toBeCloseTo(oz, 9)
    })
    expect(L.ridges).toHaveLength(5)
    expect(popFloor(L)).toEqual({ hx: 0, hz: 0, r: expect.closeTo(1.95, 6), contact: 0.6 })
    expect(L.scale).toBe(1)
  })

  it('bands the popsicle butter, rose, lavender, with a butter stick', () => {
    const c = POP_LAYOUTS.popsicle.bubbleColor
    expect(new Set(c.slice(0, 6)).size).toBe(1)
    expect(new Set(c.slice(6, 21)).size).toBe(1)
    expect(new Set(c.slice(21, 31)).size).toBe(1)
    expect(c[31]).toBe(c[0])
    expect(new Set([c[0], c[6], c[21]]).size).toBe(3)
  })

  it('gives the watermelon a rind row of a different colour, along an arc', () => {
    const L = POP_LAYOUTS.watermelon
    const rind = L.bubbleColor.slice(21)
    expect(new Set(rind).size).toBe(1)
    expect(rind[0]).not.toBe(L.bubbleColor[0])
    const zs = L.bubbles.slice(21).map((b) => b[1])
    expect(zs[0]).toBeLessThan(zs[3])
    expect(zs[7]).toBeCloseTo(zs[0], 9)
  })

  it('presses an elongated footprint into the rug for the new shapes', () => {
    const f = popFloor(POP_LAYOUTS.popsicle)
    expect(f.hz).toBeGreaterThan(f.hx)
    expect(f.r).toBeGreaterThan(0)
  })
})

describe('outline helpers', () => {
  it('rounds the corners of a square', () => {
    const sq = filletPolygon([
      [0, 0, 0.2],
      [1, 0, 0.2],
      [1, 1, 0.2],
      [0, 1, 0.2],
    ])
    expect(Math.abs(signedArea(sq))).toBeCloseTo(1 - (4 - Math.PI) * 0.04, 2)
    expect(insidePolygon(sq, 0.5, 0.5)).toBe(true)
    expect(insidePolygon(sq, 0.02, 0.02)).toBe(false)
    expect(scanSpan(sq, 0.5)).toEqual([expect.closeTo(0, 6), expect.closeTo(1, 6)])
    expect(scanSpan(sq, 2)).toBeNull()
    const out = offsetOutline(sq, 0.1)
    expect(insidePolygon(out, -0.05, 0.5)).toBe(true)
  })

  it('spans only the part of a scan line that holds the given point', () => {
    // A U shape: the line z = 1.5 crosses both arms.
    const u: [number, number][] = [
      [0, 0],
      [3, 0],
      [3, 2],
      [2, 2],
      [2, 1],
      [1, 1],
      [1, 2],
      [0, 2],
    ]
    expect(scanSpan(u, 1.5, 0.5)).toEqual([0, 1])
    expect(scanSpan(u, 1.5, 2.5)).toEqual([2, 3])
    expect(scanSpan(u, 1.5, 1.5)).toBeNull()
  })

  it('collects the bubbles a drag crosses, once each, in order', () => {
    const pts: [number, number][] = [
      [0, 0],
      [1, 0],
      [2, 0],
    ]
    expect(bubblesAlongPath(pts, -0.2, 0, 2.2, 0, 0.1, 0.25)).toEqual([0, 1, 2])
    expect(bubblesAlongPath(pts, 2.2, 0, -0.2, 0, 0.1, 0.25)).toEqual([2, 1, 0])
    expect(bubblesAlongPath(pts, 0, 1, 2, 1, 0.1, 0.25)).toEqual([])
    expect(bubblesAlongPath(pts, NaN, 0, 1, 0, 0.1, 0.25)).toEqual([])
  })
})
