import { describe, expect, it } from 'vitest'
import { pickOne, spinLoopParams, variation } from './soundVariation'
import { SPIN } from './spinnerPhysics'

describe('variation', () => {
  it('stays within ±8% pitch and 85–100% volume', () => {
    const lo = variation(() => 0)
    expect(lo.rate).toBeCloseTo(0.92, 6)
    expect(lo.volume).toBeCloseTo(0.85, 6)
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

  it('throws on an empty list', () => {
    expect(() => pickOne([])).toThrow('pickOne: empty list')
  })
})

describe('spinLoopParams', () => {
  it('is silent at rest', () => {
    const p = spinLoopParams(0)
    expect(p.rate).toBeCloseTo(0.6, 6)
    expect(p.volume).toBeCloseTo(0, 6)
  })

  it('is fastest and loudest at max speed', () => {
    const p = spinLoopParams(SPIN.maxOmega)
    expect(p.rate).toBeCloseTo(1.4, 6)
    expect(p.volume).toBeCloseTo(0.75, 6)
    const n = spinLoopParams(-SPIN.maxOmega * 2)
    expect(n.rate).toBeCloseTo(1.4, 6)
    expect(n.volume).toBeCloseTo(0.75, 6)
  })

  it('treats NaN as rest', () => {
    const p = spinLoopParams(NaN)
    expect(p.rate).toBeCloseTo(0.6, 6)
    expect(p.volume).toBeCloseTo(0, 6)
  })

  it('clamps infinite speeds to max', () => {
    for (const omega of [Infinity, -Infinity]) {
      const p = spinLoopParams(omega)
      expect(p.rate).toBeCloseTo(1.4, 6)
      expect(p.volume).toBeCloseTo(0.75, 6)
    }
  })
})
