import { describe, expect, it } from 'vitest'
import { beadLayout } from './foamBeads'

describe('foam beads', () => {
  it('pack the disc closely without overlapping, and stay inside it', () => {
    const beads = beadLayout(1.5, 0.08)
    // About as many as fit a hex packing of the disc.
    const expected = (Math.PI * 1.5 * 1.5) / (0.08 * 0.08 * (Math.sqrt(3) / 2))
    expect(beads.length).toBeGreaterThan(expected * 0.8)
    for (const b of beads) expect(Math.hypot(b.x, b.z) + b.r).toBeLessThanOrEqual(1.5 + 1e-9)
    let worst = Infinity
    for (let i = 0; i < 300; i++) for (let j = i + 1; j < beads.length; j++) worst = Math.min(worst, Math.hypot(beads[i].x - beads[j].x, beads[i].z - beads[j].z) - beads[i].r - beads[j].r)
    expect(worst).toBeGreaterThan(-0.01)
    expect(beadLayout(1.5, 0.08)).toEqual(beads)
  })
})
