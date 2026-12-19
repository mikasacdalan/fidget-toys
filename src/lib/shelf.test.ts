import { describe, expect, it } from 'vitest'
import { NARROW_ASPECT, shelfLayout } from './shelf'

describe('shelf layout', () => {
  it('stands the dispensers in one row on wide screens and two rows on narrow ones', () => {
    const wide = shelfLayout(16 / 9)
    expect(new Set(wide.spots.map(([, z]) => z)).size).toBe(1)
    const narrow = shelfLayout(375 / 812)
    expect(new Set(narrow.spots.map(([, z]) => z)).size).toBe(2)
    expect(shelfLayout(NARROW_ASPECT).spots).toEqual(wide.spots)
  })

  it('keeps every dispenser on its tray, and the rug patch round the scaled tray', () => {
    for (const aspect of [0.4, 0.8, 1, 2]) {
      const l = shelfLayout(aspect)
      expect(l.spots).toHaveLength(4)
      for (const [x, z] of l.spots) {
        expect(Math.abs(x) + 0.5).toBeLessThanOrEqual(l.trayW / 2)
        expect(Math.abs(z)).toBeLessThan(l.trayD / 2)
      }
      expect(l.floor.hx + l.floor.r).toBeCloseTo((l.trayW / 2) * l.scale, 0)
      expect(l.floor.hz + l.floor.r).toBeCloseTo((l.trayD / 2) * l.scale, 0)
      // The scaled shelf fits the view the camera frames (5 units tall, wider on wide screens).
      expect(l.trayW * l.scale).toBeLessThanOrEqual(Math.max(5.5, 5 * aspect))
    }
  })

  it('two rows leave clear board between a back cup and the front globe, with even margins', () => {
    const l = shelfLayout(375 / 812)
    const backCupFront = l.spots[0][1] + 0.61
    const frontGlobeBack = l.spots[2][1] - 0.6
    expect(frontGlobeBack - backCupFront).toBeGreaterThan(1)
    const front = l.trayD / 2 - (l.spots[2][1] + 0.61)
    const back = l.spots[0][1] - 0.6 + l.trayD / 2
    expect(Math.abs(front - back)).toBeLessThan(0.05)
  })
})
