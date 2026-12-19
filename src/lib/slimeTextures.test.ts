import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LOOP_NAMES, SOUND_NAMES } from '../audio/soundNames'
import { SLIME, SLIME_TEXTURES } from './slimeTextures'

describe('slime textures', () => {
  it('has butter, clear and crunchy in that order', () => {
    expect(SLIME_TEXTURES).toEqual(['butter', 'clear', 'crunchy'])
    expect(SLIME_TEXTURES.map((t) => SLIME[t].label)).toEqual(['Butter', 'Clear', 'Crunchy'])
  })

  it('crunchy is the firmest (shallowest, quickest to sink) and the only crunchy one', () => {
    expect(SLIME.crunchy.maxDepth).toBeLessThan(SLIME.clear.maxDepth)
    expect(SLIME.crunchy.maxDepth).toBeLessThan(SLIME.butter.maxDepth)
    expect(SLIME.crunchy.sinkTime).toBeLessThan(SLIME.butter.sinkTime)
    expect(SLIME.crunchy.crunch).toBe(1)
    expect(SLIME.clear.crunch).toBe(0)
    expect(SLIME.butter.crunch).toBe(0)
  })

  it('each base drags and stirs with its own loops, with sparse one-shots and a fold sound of its own', () => {
    expect(new Set(SLIME_TEXTURES.map((t) => SLIME[t].sounds.drag)).size).toBe(3)
    for (const t of SLIME_TEXTURES) expect(LOOP_NAMES).toContain(SLIME[t].sounds.drag)
    expect(new Set(SLIME_TEXTURES.map((t) => SLIME[t].sounds.stir)).size).toBe(3)
    for (const t of SLIME_TEXTURES) {
      expect(LOOP_NAMES).toContain(SLIME[t].sounds.stir)
      expect(SLIME[t].sounds.pops.length).toBeGreaterThan(0)
      expect(SLIME[t].sounds.fold.length).toBeGreaterThan(0)
    }
    // Pops stay occasional.
    for (const t of SLIME_TEXTURES) expect(SLIME[t].sounds.voice.popsPerS).toBeLessThanOrEqual(2)
  })

  it('every texture has a press sound, and every sound name exists', () => {
    for (const t of SLIME_TEXTURES) {
      expect(SLIME[t].sounds.press.length).toBeGreaterThan(0)
      const { press, release, drag, pops, fold, stir } = SLIME[t].sounds
      for (const kind of [press, release, [drag], pops, fold, [stir]]) {
        for (const s of kind) {
          expect(SOUND_NAMES).toContain(s)
          expect(existsSync(`public/sounds/${s}.wav`)).toBe(true)
        }
      }
    }
  })

  it('clear is see-through, glassy jelly; butter and crunchy are opaque', () => {
    expect(SLIME.clear.transmission).toBeGreaterThanOrEqual(0.9)
    expect(SLIME.clear.color).toBe('#9fe3ef')
    expect(SLIME.butter.transmission).toBe(0)
    expect(SLIME.crunchy.transmission).toBe(0)
    expect(SLIME.clear.clearcoat).toBe(1)
    expect(SLIME.clear.roughness).toBeLessThan(SLIME.crunchy.roughness)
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
