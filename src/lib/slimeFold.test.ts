import { describe, expect, it } from 'vitest'
import { createJellyField, deviation, stampFinger, surfaceAt, volume } from './jellyField'
import { foldItems, foldJelly, foldStream, grabWeight, GRAB_REACH, mixItem, resurface } from './slimeFold'

// Like the play tub: capped folds, a slope limit, smoothing and a soft band at the wall.
const tub = () =>
  createJellyField({
    n: 96,
    half: 1.6,
    radius: 1.6,
    floor: 0.05,
    restAt: (x, z) => 0.8 + 0.05 * (1 - (x * x + z * z) / 2.56),
    capAt: () => 0.95,
    maxSlope: 1,
    smooth: 0.15,
    wallMargin: 0.24,
    dentSlope: 1.1,
  })
const R = 0.27

describe('slime fold', () => {
  it('the grab follows the drag fully at the fingertip, fading to nothing at its reach', () => {
    expect(grabWeight(0, 1)).toBe(1)
    expect(grabWeight(0.5, 1)).toBeGreaterThan(0)
    expect(grabWeight(0.5, 1)).toBeLessThan(1)
    expect(grabWeight(1, 1)).toBe(0)
  })

  it('keeps the volume through long drags, round the middle and against the wall', () => {
    const f = tub()
    const before = volume(f)
    stampFinger(f, { x: 0, z: 0, r: R, tipY: 0.6 })
    let x = 0
    let z = 0
    for (let s = 0; s < 40; s++) {
      const mx = 0.04 * Math.cos(s * 0.3)
      const mz = 0.04 * Math.sin(s * 0.2) + 0.02
      foldJelly(f, x, z, mx, mz, R)
      x += mx
      z += mz
    }
    // Hard against the wall too.
    foldJelly(f, 1.2, 0, 0.5, 0, R)
    expect(volume(f)).toBeCloseTo(before, 2)
    expect(Math.abs(volume(f) - before) / before).toBeLessThan(1e-4)
  })

  it('rolls a lip up ahead of the drag and thins the jelly behind it', () => {
    const f = tub()
    const rest = (x: number) => surfaceAt(tub(), x, 0)
    let x = -0.5
    for (let s = 0; s < 10; s++) {
      foldJelly(f, x, 0, 0.06, 0, R)
      x += 0.06
    }
    // Ahead of the fingertip (now at x = 0.1) the jelly has piled up; well behind, it has thinned.
    const ahead = Math.max(...[0.3, 0.4, 0.5].map((a) => surfaceAt(f, a, 0) - rest(a)))
    const behind = Math.min(...[-0.5, -0.4, -0.3].map((a) => surfaceAt(f, a, 0) - rest(a)))
    expect(ahead).toBeGreaterThan(0.01)
    expect(behind).toBeLessThan(-0.005)
    // Out of reach, nothing moved.
    expect(surfaceAt(f, 0, 1.2)).toBeCloseTo(surfaceAt(tub(), 0, 1.2), 5)
  })

  it('stays smooth: no step between neighbouring cells steeper than the slope limits allow', () => {
    const f = tub()
    let x = -0.6
    for (let s = 0; s < 30; s++) {
      foldJelly(f, x, 0.1, 0.05, 0.01, R)
      x += 0.05
    }
    let worst = 0
    for (let j = 0; j < f.n; j++)
      for (let i = 0; i + 1 < f.n; i++) {
        const k = j * f.n + i
        if (f.inside[k] && f.inside[k + 1]) worst = Math.max(worst, Math.abs(f.h[k + 1] - f.h[k]) / f.cell)
      }
    expect(worst).toBeLessThan(1.6)
    expect(deviation(f)).toBeGreaterThan(0.01)
  })

  it('carries toppings at the fingertip along with it, leaves far ones alone', () => {
    const f = tub()
    const near = mixItem(0, 0)
    const far = mixItem(0, 1.2)
    const carried = foldItems(f, [near, far], 0, 0, 0.3, 0, R)
    expect(carried).toBe(1)
    expect(near.x).toBeCloseTo(0.3, 2)
    expect(far.x).toBe(0)
    expect(far.z).toBe(1.2)
  })

  it('tucks toppings under the lip rolling ahead, and they come back up where the jelly stretches', () => {
    const f = tub()
    const item = mixItem(0.35, 0)
    foldItems(f, [item], 0, 0, 0.25, 0, R)
    expect(item.depth).toBeGreaterThan(0.05)
    const tucked = item.depth
    // The finger goes on past it: behind the fingertip the jelly stretches, bringing it up.
    foldItems(f, [item], item.x - 0.25, 0, -0.3, 0, R)
    expect(item.depth).toBeLessThan(tucked)
    // And left alone, it drifts back to the top.
    for (let t = 0; t < 40; t++) resurface([item], 0.25)
    expect(item.depth).toBe(0)
  })

  it('smears glitter along the drag', () => {
    const f = tub()
    const flake = mixItem(0.05, 0.02)
    foldItems(f, [flake], 0, 0, 0, 0.2, R, true)
    expect(flake.stretch).toBeGreaterThan(0.3)
    expect(flake.dir).toBeCloseTo(Math.PI / 2, 3)
  })

  it('stretches a syrup stream crossing the drag', () => {
    const f = tub()
    const stream = { pts: [-0.8, 0, -0.3, 0, 0, 0, 0.3, 0, 0.8, 0], depth: [0, 0, 0, 0, 0] }
    foldStream(f, stream, 0, 0, 0, 0.3, R)
    // The middle point is carried along; the ends, out of reach, stay.
    expect(stream.pts[5]).toBeCloseTo(0.3, 2)
    expect(stream.pts[1]).toBe(0)
    expect(stream.pts[9]).toBe(0)
    expect(stream.pts[3]).toBeGreaterThan(0)
    expect(stream.pts[3]).toBeLessThan(0.3)
  })

  it('does nothing beyond its reach', () => {
    expect(GRAB_REACH * R).toBeLessThan(1)
  })
})
