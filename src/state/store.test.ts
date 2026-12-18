import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, useApp } from './store'

function saved() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').state
}

describe('app store', () => {
  beforeEach(() => {
    localStorage.clear()
    useApp.setState(useApp.getInitialState())
  })

  it('starts on slime, sound off, glossy, no hints seen', () => {
    const s = useApp.getState()
    expect(s.toy).toBe('slime')
    expect(s.soundOn).toBe(false)
    expect(s.slimeTexture).toBe('glossy')
    expect(s.hintsSeen).toEqual({ slime: false, popit: false, spinner: false })
  })

  it('persists the toy, sound and slime texture', () => {
    useApp.getState().setToy('spinner')
    useApp.getState().toggleSound()
    useApp.getState().setSlimeTexture('crunchy')
    expect(saved()).toMatchObject({ toy: 'spinner', soundOn: true, slimeTexture: 'crunchy' })
  })

  it('marks a hint seen once and keeps it', () => {
    useApp.getState().markHintSeen('popit')
    expect(useApp.getState().hintsSeen.popit).toBe(true)
    expect(saved().hintsSeen.popit).toBe(true)
  })

  it('persists only toy, sound, texture and hints (no pop-it state)', () => {
    useApp.getState().setToy('popit')
    expect(Object.keys(saved()).sort()).toEqual(['hintsSeen', 'slimeTexture', 'soundOn', 'toy'])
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
            slimeTexture: 'butter',
            hintsSeen: { slime: false, popit: true, spinner: false },
          },
          version: 3,
        }),
      )
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.toy).toBe('spinner')
      expect(s.soundOn).toBe(true)
      expect(s.slimeTexture).toBe('butter')
      expect(s.hintsSeen.popit).toBe(true)
    })

    it('falls back to defaults for invalid or partial saved state', async () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          state: { toy: 'yo-yo', slimeTexture: 'glitter', soundOn: 'yes', hintsSeen: { popit: true } },
          version: 3,
        }),
      )
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.toy).toBe('slime')
      expect(s.slimeTexture).toBe('glossy')
      expect(s.soundOn).toBe(false)
      expect(s.hintsSeen).toEqual({ slime: false, popit: true, spinner: false })
    })

    it.each([1, 2])('drops a surface saved under v%i (table included), keeping the rest', async (version) => {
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
      expect(s.slimeTexture).toBe('crunchy')
      expect((s.hintsSeen as Record<string, boolean>).slime).toBe(true)
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
      expect(stored.version).toBe(3)
      expect(stored.state.surface).toBeUndefined()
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
