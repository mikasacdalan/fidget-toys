import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SOUND_NAMES } from '../audio/soundNames'
import { SLIME, SLIME_TEXTURES } from './slimeTextures'

describe('slime textures', () => {
  it('has glossy, butter and crunchy in that order', () => {
    expect(SLIME_TEXTURES).toEqual(['glossy', 'butter', 'crunchy'])
  })

  it('crunchy is the firmest (shallowest, quickest to sink) and the only crunchy one', () => {
    expect(SLIME.crunchy.maxDepth).toBeLessThan(SLIME.glossy.maxDepth)
    expect(SLIME.crunchy.maxDepth).toBeLessThan(SLIME.butter.maxDepth)
    expect(SLIME.crunchy.sinkTime).toBeLessThan(SLIME.butter.sinkTime)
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

  it('glossy is clear, glassy jelly; butter and crunchy are opaque', () => {
    expect(SLIME.glossy.transmission).toBeGreaterThanOrEqual(0.9)
    expect(SLIME.glossy.color).toBe('#9fe3ef')
    expect(SLIME.butter.transmission).toBe(0)
    expect(SLIME.crunchy.transmission).toBe(0)
    expect(SLIME.glossy.clearcoat).toBe(1)
    expect(SLIME.glossy.roughness).toBeLessThan(SLIME.crunchy.roughness)
    expect(SLIME.crunchy.roughness).toBeLessThan(SLIME.butter.roughness)
  })

  it('every texture has a fingertip-sized dent', () => {
    for (const t of SLIME_TEXTURES) {
      expect(SLIME[t].finger).toBeGreaterThan(0.15)
      expect(SLIME[t].finger).toBeLessThan(0.4)
      expect(SLIME[t].maxDepth).toBeGreaterThan(0)
    }
  })
})
