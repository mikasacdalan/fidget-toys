import { describe, expect, it } from 'vitest'
import { pickOne, spinLoopParams, variation } from './soundVariation'
import { SPIN } from './spinnerPhysics'

describe('variation', () => {
  it('stays within ±8% pitch and 85–100% volume', () => {
    expect(variation(() => 0)).toEqual({ rate: 0.92, volume: 0.85 })
    const hi = variation(() => 0.999999)
    expect(hi.rate).toBeCloseTo(1.08, 4)
    expect(hi.volume).toBeCloseTo(1.0, 4)
  })
})

describe('pickOne', () => {
  it('picks by the random value and never goes out of range', () => {
    expect(pickOne(['a', 'b', 'c'], () => 0)).toBe('a')
    expect(pickOne(['a', 'b', 'c'], () => 0.5)).toBe('b')
    expect(pickOne(['a', 'b', 'c'], () => 0.999999)).toBe('c')
  })
})

describe('spinLoopParams', () => {
  it('is silent at rest', () => {
    expect(spinLoopParams(0)).toEqual({ rate: 0.6, volume: 0 })
  })
  it('is fastest and loudest at max speed', () => {
    expect(spinLoopParams(SPIN.maxOmega)).toEqual({ rate: 1.4, volume: 0.75 })
    expect(spinLoopParams(-SPIN.maxOmega * 2)).toEqual({ rate: 1.4, volume: 0.75 })
  })
})
