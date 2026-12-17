import { describe, expect, it } from 'vitest'
import { allPopped, bubbleAt, bubblePosition, bubblesAlong, createGrid, flip, nextUnpopped, pop } from './popGrid'

describe('popGrid', () => {
  it('starts with nothing popped on side 0', () => {
    const g = createGrid(5, 5)
    expect(g.popped).toHaveLength(25)
    expect(g.popped.every((p) => !p)).toBe(true)
    expect(g.side).toBe(0)
  })

  it('pops one bubble without changing the original', () => {
    const g = createGrid(2, 2)
    const next = pop(g, 3)
    expect(next.popped).toEqual([false, false, false, true])
    expect(g.popped).toEqual([false, false, false, false])
  })

  it('returns the same grid for an already popped or out-of-range bubble', () => {
    const g = pop(createGrid(2, 2), 0)
    expect(pop(g, 0)).toBe(g)
    expect(pop(g, 99)).toBe(g)
    expect(pop(g, -1)).toBe(g)
    expect(pop(g, 1.5)).toBe(g)
    expect(pop(g, NaN)).toBe(g)
  })

  it('knows when all are popped', () => {
    let g = createGrid(1, 2)
    g = pop(g, 0)
    expect(allPopped(g)).toBe(false)
    g = pop(g, 1)
    expect(allPopped(g)).toBe(true)
  })

  it('flip gives a fresh grid on the other side', () => {
    const g = flip(pop(pop(createGrid(1, 2), 0), 1))
    expect(g.side).toBe(1)
    expect(g.popped).toEqual([false, false])
    const before = g.side
    expect(flip(g).side).toBe(0)
    expect(g.side).toBe(before)
  })

  it('finds the next unpopped bubble', () => {
    const g = pop(createGrid(1, 3), 0)
    expect(nextUnpopped(g)).toBe(1)
    expect(nextUnpopped(pop(pop(g, 1), 2))).toBe(-1)
  })

  it('centres bubble positions on the origin', () => {
    const g = createGrid(5, 5)
    expect(bubblePosition(g, 12, 0.6)).toEqual([0, 0])
    expect(bubblePosition(g, 0, 0.6)).toEqual([-1.2, -1.2])
    const [x, z] = bubblePosition(g, 24, 0.6)
    expect(x).toBeCloseTo(1.2)
    expect(z).toBeCloseTo(1.2)
  })
})

describe('drag hit-testing', () => {
  const g = createGrid(5, 5)
  it('finds a bubble at its centre', () => {
    const [x, z] = bubblePosition(g, 7, 0.6)
    expect(bubbleAt(g, x, z, 0.6, 0.26)).toBe(7)
  })
  it('returns -1 halfway between two centres', () => {
    const [x, z] = bubblePosition(g, 7, 0.6)
    expect(bubbleAt(g, x + 0.3, z, 0.6, 0.26)).toBe(-1)
  })
  it('lists every bubble along a straight segment', () => {
    expect(bubblesAlong(g, -1.5, 1.2, 1.5, 1.2, 0.6, 0.26)).toEqual([20, 21, 22, 23, 24])
  })
  it('handles a zero-length segment', () => {
    const [x, z] = bubblePosition(g, 12, 0.6)
    expect(bubblesAlong(g, x, z, x, z, 0.6, 0.26)).toEqual([12])
  })
  it('returns [] for non-finite input', () => {
    expect(bubblesAlong(g, NaN, 0, 1, 0, 0.6, 0.26)).toEqual([])
    expect(bubblesAlong(g, 0, 0, Infinity, 0, 0.6, 0.26)).toEqual([])
  })
})
