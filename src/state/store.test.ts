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

  it('starts on slime, sound off, glossy, fur, no hints seen', () => {
    const s = useApp.getState()
    expect(s.surface).toBe('fur')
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

  it('persists the surface', () => {
    useApp.getState().setSurface('table')
    expect(useApp.getState().surface).toBe('table')
    expect(saved().surface).toBe('table')
  })

  it('marks a hint seen once and keeps it', () => {
    useApp.getState().markHintSeen('popit')
    expect(useApp.getState().hintsSeen.popit).toBe(true)
    expect(saved().hintsSeen.popit).toBe(true)
  })

  it('persists only toy, sound, texture, surface and hints (no pop-it state)', () => {
    useApp.getState().setToy('popit')
    expect(Object.keys(saved()).sort()).toEqual(['hintsSeen', 'slimeTexture', 'soundOn', 'surface', 'toy'])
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
            surface: 'table',
            hintsSeen: { slime: false, popit: true, spinner: false },
          },
          version: 2,
        }),
      )
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.toy).toBe('spinner')
      expect(s.soundOn).toBe(true)
      expect(s.slimeTexture).toBe('butter')
      expect(s.surface).toBe('table')
      expect(s.hintsSeen.popit).toBe(true)
    })

    it('falls back to defaults for invalid or partial saved state', async () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          state: { toy: 'yo-yo', slimeTexture: 'glitter', soundOn: 'yes', surface: 'carpet', hintsSeen: { popit: true } },
          version: 2,
        }),
      )
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.toy).toBe('slime')
      expect(s.slimeTexture).toBe('glossy')
      expect(s.soundOn).toBe(false)
      expect(s.surface).toBe('fur')
      expect(s.hintsSeen).toEqual({ slime: false, popit: true, spinner: false })
    })

    it('moves visitors saved before fur was the default onto fur once, keeping the rest', async () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          state: { toy: 'popit', soundOn: true, slimeTexture: 'crunchy', surface: 'table', hintsSeen: { slime: true } },
          version: 1,
        }),
      )
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.surface).toBe('fur')
      expect(s.toy).toBe('popit')
      expect(s.soundOn).toBe(true)
      expect(s.slimeTexture).toBe('crunchy')
      expect(s.hintsSeen.slime).toBe(true)
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').version).toBe(2)

      // Choosing the table afterwards sticks across visits.
      useApp.getState().setSurface('table')
      const stored = localStorage.getItem(STORAGE_KEY) ?? ''
      useApp.setState(useApp.getInitialState())
      localStorage.setItem(STORAGE_KEY, stored)
      await useApp.persist.rehydrate()
      expect(useApp.getState().surface).toBe('table')
    })

    it('still validates migrated state', async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { toy: 'yo-yo', soundOn: 'yes' }, version: 1 }))
      await useApp.persist.rehydrate()
      const s = useApp.getState()
      expect(s.surface).toBe('fur')
      expect(s.toy).toBe('slime')
      expect(s.soundOn).toBe(false)
    })
  })
})
