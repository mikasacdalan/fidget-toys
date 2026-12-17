import { describe, expect, it } from 'vitest'
import { createJellyField, deviation, relaxStep, stampFinger, surfaceAt, volume } from './jellyField'

const flat = () => createJellyField({ n: 64, half: 1.6, radius: 1.6, floor: 0.05, restAt: () => 0.8 })
const domed = () =>
  createJellyField({ n: 64, half: 1.6, radius: 1.6, floor: 0.05, restAt: (x, z) => 0.8 + 0.1 * (1 - (x * x + z * z) / 2.56) })

describe('jelly field', () => {
  it('starts at its rest shape with no deviation', () => {
    const f = domed()
    expect(surfaceAt(f, 0, 0)).toBeCloseTo(0.9, 2)
    expect(deviation(f)).toBe(0)
  })

  it('a finger carves a dent about a fingertip wide under it', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.5 })
    expect(surfaceAt(f, 0, 0)).toBeGreaterThanOrEqual(0.5)
    expect(surfaceAt(f, 0, 0)).toBeLessThan(0.53)
    // Well outside the fingertip and its fold, the jelly is untouched.
    expect(surfaceAt(f, 1.2, 0)).toBeCloseTo(0.8, 5)
  })

  it('a finger above the surface does nothing', () => {
    const f = flat()
    expect(stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.9 })).toBe(0)
    expect(deviation(f)).toBe(0)
  })

  it('pushed-out jelly piles up in a raised fold round the dent, keeping the volume', () => {
    const f = domed()
    const before = volume(f)
    const removed = stampFinger(f, { x: 0.2, z: -0.1, r: 0.3, tipY: 0.45 })
    expect(removed).toBeGreaterThan(0)
    expect(volume(f)).toBeCloseTo(before, 4)
    const rest = (x: number, z: number) => 0.8 + 0.1 * (1 - (x * x + z * z) / 2.56)
    // A point just outside the fingertip has risen above its rest height.
    expect(surfaceAt(f, 0.2 + 0.38, -0.1)).toBeGreaterThan(rest(0.58, -0.1) + 0.005)
  })

  it('a moving finger pushes more of the fold ahead of it than behind', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.5, dirX: 1, dirZ: 0, ahead: 2 })
    expect(surfaceAt(f, 0.38, 0)).toBeGreaterThan(surfaceAt(f, -0.38, 0))
  })

  it('dent walls curve up smoothly to meet the top level, with no sharp lip', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.4, topY: 0.8 })
    const a = surfaceAt(f, 0.1, 0)
    const b = surfaceAt(f, 0.2, 0)
    expect(a).toBeGreaterThan(0.4)
    expect(b).toBeGreaterThan(a)
    expect(b).toBeLessThan(0.8)
  })

  it('pressing deeper carves deeper, never below the floor', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.6 })
    const shallow = surfaceAt(f, 0, 0)
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.3 })
    expect(surfaceAt(f, 0, 0)).toBeLessThan(shallow)
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: -1 })
    expect(surfaceAt(f, 0, 0)).toBeGreaterThanOrEqual(0.05 - 1e-6)
  })

  it('the shape stays without relaxing, and relaxing slowly smooths it back to rest', () => {
    const f = flat()
    stampFinger(f, { x: 0, z: 0, r: 0.3, tipY: 0.4 })
    const dent = deviation(f)
    const one = relaxStep(f, 0.3, 0.025)
    // One step barely changes it.
    expect(one).toBeGreaterThan(dent * 0.9)
    let d = one
    for (let i = 0; i < 400 && d > 0; i++) d = relaxStep(f, 0.3, 0.025)
    expect(d).toBe(0)
    expect(surfaceAt(f, 0, 0)).toBeCloseTo(0.8, 6)
  })

  it('cells outside the round tub are never touched', () => {
    const f = flat()
    stampFinger(f, { x: 1.5, z: 0, r: 0.3, tipY: 0.4 })
    // The corner of the grid lies outside the tub.
    expect(surfaceAt(f, 1.55, 1.55)).toBeCloseTo(0.8, 6)
  })
})
