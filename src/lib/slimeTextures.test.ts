import { existsSync } from 'node:fs'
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

  it('glossy clicks and crunchy crackles while dragging, butter stays quiet', () => {
    expect(SLIME.glossy.sounds.drag.length).toBeGreaterThan(0)
    expect(SLIME.crunchy.sounds.drag.length).toBeGreaterThan(0)
    expect(SLIME.butter.sounds.drag).toEqual([])
  })

  it('every texture has a press sound, and every sound name exists', () => {
    for (const t of SLIME_TEXTURES) {
      expect(SLIME[t].sounds.press.length).toBeGreaterThan(0)
      for (const kind of ['press', 'release', 'drag'] as const) {
        for (const s of SLIME[t].sounds[kind]) {
          expect(SOUND_NAMES).toContain(s)
          expect(existsSync(`public/sounds/${s}.wav`)).toBe(true)
        }
      }
    }
  })

  it('all are opaque; glossy is the shiniest and the only one that keeps an impression', () => {
    for (const t of SLIME_TEXTURES) {
      expect(SLIME[t]).not.toHaveProperty('transmission')
      expect(SLIME[t].clearcoatRoughness).toBeGreaterThanOrEqual(0)
    }
    expect(SLIME.glossy.clearcoat).toBe(1)
    expect(SLIME.glossy.roughness).toBeLessThan(SLIME.crunchy.roughness)
    expect(SLIME.crunchy.roughness).toBeLessThan(SLIME.butter.roughness)
    expect(SLIME.glossy.linger).toBeGreaterThan(0)
    expect(SLIME.butter.linger).toBe(0)
    expect(SLIME.crunchy.linger).toBe(0)
  })
})
