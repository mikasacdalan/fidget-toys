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
})
