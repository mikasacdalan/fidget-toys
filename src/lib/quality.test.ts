import { describe, expect, it } from 'vitest'
import { pickDpr } from './quality'

describe('pickDpr', () => {
  it('caps weak devices at 1.5', () => {
    expect(pickDpr({ devicePixelRatio: 3, hardwareConcurrency: 4 })).toEqual([1, 1.5])
  })
  it('allows 2 on strong devices', () => {
    expect(pickDpr({ devicePixelRatio: 3, hardwareConcurrency: 8 })).toEqual([1, 2])
  })
  it('never goes above the screen ratio', () => {
    expect(pickDpr({ devicePixelRatio: 1, hardwareConcurrency: 8 })).toEqual([1, 1])
  })
  it('treats unknown core count as weak', () => {
    expect(pickDpr({ devicePixelRatio: 2 })).toEqual([1, 1.5])
  })
})
