import { describe, expect, it } from 'vitest'
import { keyToAction } from './keyboard'

describe('keyToAction', () => {
  it('1/2/3 pick toys', () => {
    expect(keyToAction('1', 'spinner')).toEqual({ type: 'select', toy: 'slime' })
    expect(keyToAction('2', 'slime')).toEqual({ type: 'select', toy: 'popit' })
    expect(keyToAction('3', 'slime')).toEqual({ type: 'select', toy: 'spinner' })
  })

  it('arrows cycle and wrap', () => {
    expect(keyToAction('ArrowRight', 'slime')).toEqual({ type: 'select', toy: 'popit' })
    expect(keyToAction('ArrowRight', 'spinner')).toEqual({ type: 'select', toy: 'slime' })
    expect(keyToAction('ArrowLeft', 'slime')).toEqual({ type: 'select', toy: 'spinner' })
  })

  it('space is the primary action', () => {
    expect(keyToAction(' ', 'popit')).toEqual({ type: 'primary' })
  })

  it('r resets, only on the pop-it', () => {
    expect(keyToAction('r', 'popit')).toEqual({ type: 'reset' })
    expect(keyToAction('[', 'popit')).toEqual({ type: 'shape', dir: -1 })
    expect(keyToAction(']', 'popit')).toEqual({ type: 'shape', dir: 1 })
    expect(keyToAction(']', 'slime')).toBeNull()
    expect(keyToAction('r', 'slime')).toBeNull()
    expect(keyToAction('r', 'spinner')).toBeNull()
  })

  it('Enter advances the slime build, and does nothing on other toys', () => {
    expect(keyToAction('Enter', 'slime')).toEqual({ type: 'advance' })
    expect(keyToAction('Enter', 'popit')).toBeNull()
  })

  it('ignores other keys', () => {
    expect(keyToAction('a', 'popit')).toBeNull()
    expect(keyToAction('4', 'popit')).toBeNull()
  })

  it('accepts only single digit keys', () => {
    for (const k of [' 1', '+1', '01', '1e0', '0x1', '0', '', 'Digit1', 'ArrowUp']) {
      expect(keyToAction(k, 'slime'), `key ${JSON.stringify(k)}`).toBeNull()
    }
  })
})
