import { describe, expect, it } from 'vitest'
import { reach } from '../../lib/charmFall'
import { CHARM_KINDS } from '../../lib/diySlime'
import { BASE_H, GLOBE_BOX, GLOBE_R, GLOBE_Y, settledHeap } from './Dispensers'

describe('dispenser globes', () => {
  it("the solver's globe is the drawn glass: same centre, radius just inside it, floor on the base", () => {
    expect(GLOBE_BOX.y).toBe(GLOBE_Y)
    expect(GLOBE_BOX.r).toBeLessThanOrEqual(GLOBE_R)
    expect(GLOBE_BOX.r).toBeGreaterThan(GLOBE_R - 0.03)
    expect(GLOBE_BOX.floorY).toBe(BASE_H)
  })

  for (const [i, kind] of CHARM_KINDS.entries()) {
    it(`every settled ${kind} lies wholly inside the glass, on the floor, filling the lower half or so`, () => {
      const heap = settledHeap(kind, i * 97 + 13)
      let top = -Infinity
      for (const b of heap.bodies) {
        const d = Math.hypot(b.p[0] - GLOBE_BOX.x, b.p[1] - GLOBE_BOX.y, b.p[2] - GLOBE_BOX.z)
        // Its whole bounding sphere inside the glass (a hair of slack for the solver).
        expect(d + reach(b)).toBeLessThanOrEqual(GLOBE_R + 1e-3)
        expect(b.p[1] - b.ry).toBeGreaterThanOrEqual(BASE_H - 1e-3)
        top = Math.max(top, b.p[1] + b.ry)
      }
      // The heap fills the bottom of the globe, up to about its middle or a little past.
      const fill = (top - BASE_H) / (GLOBE_Y + GLOBE_R - BASE_H)
      process.stderr.write(`${kind} fill ${fill.toFixed(2)}\n`)
      expect(fill).toBeGreaterThan(0.35)
      expect(fill).toBeLessThan(0.8)
    })
  }
})
