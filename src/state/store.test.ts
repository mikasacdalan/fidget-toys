import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, useApp } from './store'
import type { SavedSlime } from '../lib/diySlime'

const SLIME: SavedSlime = {
  material: 'butter',
  placed: [{ kind: 'star', x: 0.1, z: 0.2, rot: 1 }],
  sprinkles: [{ x: 0, z: 0, seed: 3 }],
  drizzles: [],
  seed: 7,
}

function saved() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').state
}

describe('app store', () => {
  beforeEach(() => {
    localStorage.clear()
    useApp.setState(useApp.getInitialState())
  })

  it('starts on slime, sound off, no saved slime, no hints seen', () => {
    const s = useApp.getState()
    expect(s.toy).toBe('slime')
    expect(s.soundOn).toBe(false)
    expect(s.lastSlime).toBeNull()
    expect(s.hintsSeen).toEqual({ slime: false, popit: false, spinner: false })
  })

  it('persists the toy, sound and last finished slime', () => {
    useApp.getState().setToy('spinner')
    useApp.getState().toggleSound()
    useApp.getState().setLastSlime(SLIME)
    expect(saved()).toMatchObject({ toy: 'spinner', soundOn: true, lastSlime: SLIME })
  })

  it('marks a hint seen once and keeps it', () => {
    useApp.getState().markHintSeen('popit')
    expect(useApp.getState().hintsSeen.popit).toBe(true)
    expect(saved().hintsSeen.popit).toBe(true)
  })

  it('persists only toy, sound, last slime, hints and the pop-it shape (no popped bubbles)', () => {
    useApp.getState().setToy('popit')
    expect(Object.keys(saved()).sort()).toEqual(['hintsSeen', 'lastSlime', 'popitVariant', 'soundOn', 'toy'])
  })

  it('starts the pop-it round and remembers its shape', () => {
    expect(useApp.getState().popitVariant).toBe('round')
    useApp.getState().setPopitVariant('watermelon')
    expect(saved().popitVariant).toBe('watermelon')
  })

  describe('rehydration', () => {
    beforeEach(() => {
      localStorage.clear()
      useApp.setState(useApp.getInitialState())
    })

    it('restores valid saved state', async () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          state: {
            toy: 'spinner',
            soundOn: true,
            lastSlime: SLIME,
            hintsSeen: { slime: false, popit: true, spinner: false },
          },
          version: 4,
        }),
      )
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.toy).toBe('spinner')
      expect(s.soundOn).toBe(true)
      expect(s.lastSlime).toEqual(SLIME)
      expect(s.hintsSeen.popit).toBe(true)
      // Saved before the pop-it had shapes.
      expect(s.popitVariant).toBe('round')
    })

    it('restores a saved pop-it shape and ignores an unknown one', async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { popitVariant: 'popsicle' }, version: 5 }))
      await useApp.persist.rehydrate()
      expect(useApp.getState().popitVariant).toBe('popsicle')
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { popitVariant: 'banana' }, version: 5 }))
      useApp.setState(useApp.getInitialState())
      await useApp.persist.rehydrate()
      expect(useApp.getState().popitVariant).toBe('round')
    })

    it('falls back to defaults for invalid or partial saved state', async () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          state: { toy: 'yo-yo', lastSlime: { material: 'lava' }, soundOn: 'yes', hintsSeen: { popit: true } },
          version: 4,
        }),
      )
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.toy).toBe('slime')
      expect(s.lastSlime).toBeNull()
      expect(s.soundOn).toBe(false)
      expect(s.hintsSeen).toEqual({ slime: false, popit: true, spinner: false })
    })

    it.each([1, 2, 3])('drops a surface and slime texture saved under v%i, keeping the rest', async (version) => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          state: { toy: 'popit', soundOn: true, slimeTexture: 'crunchy', surface: 'table', hintsSeen: { slime: true } },
          version,
        }),
      )
      await useApp.persist.rehydrate()
      const s = useApp.getState() as unknown as Record<string, unknown>
      expect(s.surface).toBeUndefined()
      expect(s.toy).toBe('popit')
      expect(s.soundOn).toBe(true)
      expect(s.slimeTexture).toBeUndefined()
      // The slime works differently now, so its hint shows again.
      expect((s.hintsSeen as Record<string, boolean>).slime).toBe(false)
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
      expect(stored.version).toBe(5)
      expect(stored.state.surface).toBeUndefined()
      expect(stored.state.slimeTexture).toBeUndefined()
    })

    it('still validates migrated state', async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { toy: 'yo-yo', soundOn: 'yes' }, version: 1 }))
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.toy).toBe('slime')
      expect(s.soundOn).toBe(false)
    })
  })
})
