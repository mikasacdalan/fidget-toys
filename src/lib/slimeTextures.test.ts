import { describe, expect, it } from 'vitest'
import { SOUND_NAMES } from '../audio/soundNames'
import { dampingRatio, SLIME, SLIME_TEXTURES } from './slimeTextures'

describe('slime textures', () => {
  it('has glossy, butter and crunchy in that order', () => {
    expect(SLIME_TEXTURES).toEqual(['glossy', 'butter', 'crunchy'])
  })

  it('glossy jiggles more than butter (lower damping ratio)', () => {
    expect(dampingRatio(SLIME.glossy)).toBeLessThan(dampingRatio(SLIME.butter))
  })

  it('crunchy is the stiffest and the only crunchy one', () => {
    expect(SLIME.crunchy.stiffness).toBeGreaterThan(SLIME.glossy.stiffness)
    expect(SLIME.crunchy.stiffness).toBeGreaterThan(SLIME.butter.stiffness)
    expect(SLIME.crunchy.crunch).toBe(1)
    expect(SLIME.glossy.crunch).toBe(0)
    expect(SLIME.butter.crunch).toBe(0)
  })

  it('only crunchy makes sound while dragging', () => {
    expect(SLIME.crunchy.sounds.drag.length).toBeGreaterThan(0)
    expect(SLIME.glossy.sounds.drag).toEqual([])
    expect(SLIME.butter.sounds.drag).toEqual([])
  })

  it('every texture has a press sound, and every sound name exists', () => {
    for (const t of SLIME_TEXTURES) {
      expect(SLIME[t].sounds.press.length).toBeGreaterThan(0)
      for (const kind of ['press', 'release', 'drag'] as const) {
        for (const s of SLIME[t].sounds[kind]) expect(SOUND_NAMES).toContain(s)
      }
    }
  })

  it('glossy is see-through, crunchy partly, butter opaque', () => {
    expect(SLIME.glossy.transmission).toBeGreaterThan(SLIME.crunchy.transmission)
    expect(SLIME.crunchy.transmission).toBeGreaterThan(0)
    expect(SLIME.butter.transmission).toBe(0)
    for (const t of SLIME_TEXTURES) {
      expect(SLIME[t].ior).toBeGreaterThanOrEqual(1)
      expect(SLIME[t].thickness).toBeGreaterThanOrEqual(0)
    }
  })
})
