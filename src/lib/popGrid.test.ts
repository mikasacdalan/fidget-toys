import { describe, expect, it } from 'vitest'
import { allPopped, bubbleAt, bubblePosition, bubblesAlong, createGrid, flip, nextUnpopped, pop } from './popGrid'

const ROUND = [3, 5, 6, 6, 5, 3] as const

describe('popGrid', () => {
  it('starts with nothing popped on side 0', () => {
    const g = createGrid(ROUND)
    expect(g.popped).toHaveLength(28)
    expect(g.popped.every((p) => !p)).toBe(true)
    expect(g.side).toBe(0)
  })

  it('pops one bubble without changing the original', () => {
    const g = createGrid([2, 2])
    const next = pop(g, 3)
    expect(next.popped).toEqual([false, false, false, true])
    expect(g.popped).toEqual([false, false, false, false])
  })

  it('returns the same grid for an already popped or out-of-range bubble', () => {
    const g = pop(createGrid([2, 2]), 0)
    expect(pop(g, 0)).toBe(g)
    expect(pop(g, 99)).toBe(g)
    expect(pop(g, -1)).toBe(g)
    expect(pop(g, 1.5)).toBe(g)
    expect(pop(g, NaN)).toBe(g)
  })

  it('knows when all are popped', () => {
    let g = createGrid([2])
    g = pop(g, 0)
    expect(allPopped(g)).toBe(false)
    g = pop(g, 1)
    expect(allPopped(g)).toBe(true)
  })

  it('knows when every bubble of the round layout is popped', () => {
    let g = createGrid(ROUND)
    for (let i = 0; i < 27; i++) g = pop(g, i)
    expect(allPopped(g)).toBe(false)
    expect(nextUnpopped(g)).toBe(27)
    g = pop(g, 27)
    expect(allPopped(g)).toBe(true)
    expect(nextUnpopped(g)).toBe(-1)
  })

  it('flip gives a fresh grid on the other side with the same layout', () => {
    let g = createGrid(ROUND)
    for (let i = 0; i < 28; i++) g = pop(g, i)
    const f = flip(g)
    expect(f.side).toBe(1)
    expect(f.rows).toEqual(ROUND)
    expect(f.popped).toHaveLength(28)
    expect(f.popped.every((p) => !p)).toBe(true)
    expect(flip(f).side).toBe(0)
    expect(f.side).toBe(1)
  })

  it('finds the next unpopped bubble', () => {
    const g = pop(createGrid([3]), 0)
    expect(nextUnpopped(g)).toBe(1)
    expect(nextUnpopped(pop(pop(g, 1), 2))).toBe(-1)
  })

  it('treats bad row counts as empty rows', () => {
    expect(createGrid([2, -1, 1.5, NaN, 1]).popped).toHaveLength(3)
  })
})

describe('bubble positions', () => {
  const g = createGrid(ROUND)
  const S = 0.5

  it('centres each row and the rows on the origin', () => {
    // Row 0 has three bubbles, at the front-most row (negative z).
    expect(bubblePosition(g, 0, S)).toEqual([-0.5, -1.25])
    expect(bubblePosition(g, 1, S)).toEqual([0, -1.25])
    expect(bubblePosition(g, 2, S)).toEqual([0.5, -1.25])
    // Row 2 (six bubbles) starts at index 3 + 5 = 8.
    expect(bubblePosition(g, 8, S)).toEqual([-1.25, -0.25])
    expect(bubblePosition(g, 13, S)).toEqual([1.25, -0.25])
    // The last bubble is the right end of the last row of three.
    expect(bubblePosition(g, 27, S)).toEqual([0.5, 1.25])
  })

  it('is symmetric front to back', () => {
    for (let i = 0; i < 28; i++) {
      const [x, z] = bubblePosition(g, i, S)
      const [mx, mz] = bubblePosition(g, 27 - i, S)
      expect(mx).toBeCloseTo(-x)
      expect(mz).toBeCloseTo(-z)
    }
  })

  it('keeps every bubble inside a circle of 3.2 spacings', () => {
    for (let i = 0; i < 28; i++) {
      const [x, z] = bubblePosition(g, i, S)
      expect(Math.hypot(x, z) + 0.46 * S).toBeLessThan(3.2 * S)
    }
  })

  it('returns [NaN, NaN] for an index outside the layout', () => {
    expect(bubblePosition(g, 28, S).every(Number.isNaN)).toBe(true)
    expect(bubblePosition(g, -1, S).every(Number.isNaN)).toBe(true)
  })
})

describe('drag hit-testing', () => {
  const g = createGrid(ROUND)
  const S = 0.5
  const R = 0.22

  it('finds every bubble at its centre', () => {
    for (let i = 0; i < 28; i++) {
      const [x, z] = bubblePosition(g, i, S)
      expect(bubbleAt(g, x, z, S, R)).toBe(i)
    }
  })

  it('returns -1 halfway between two centres', () => {
    const [x, z] = bubblePosition(g, 9, S)
    expect(bubbleAt(g, x + S / 2, z, S, R)).toBe(-1)
  })

  it('returns -1 in the empty corners of the round sheet', () => {
    expect(bubbleAt(g, -1.25, -1.25, S, R)).toBe(-1)
    expect(bubbleAt(g, 1.25, 1.25, S, R)).toBe(-1)
  })

  it('lists every bubble along a straight segment, in order', () => {
    // Row 3 (six bubbles, indices 14..19) sits at z = 0.25.
    expect(bubblesAlong(g, -1.6, 0.25, 1.6, 0.25, S, R)).toEqual([14, 15, 16, 17, 18, 19])
    expect(bubblesAlong(g, 1.6, 0.25, -1.6, 0.25, S, R)).toEqual([19, 18, 17, 16, 15, 14])
  })

  it('crosses rows of different lengths down the middle', () => {
    // x = 0 hits the middle bubble of the odd rows only.
    expect(bubblesAlong(g, 0, -1.5, 0, 1.5, S, R)).toEqual([1, 5, 22, 26])
  })

  it('handles a zero-length segment', () => {
    const [x, z] = bubblePosition(g, 12, S)
    expect(bubblesAlong(g, x, z, x, z, S, R)).toEqual([12])
  })

  it('returns [] for non-finite input', () => {
    expect(bubblesAlong(g, NaN, 0, 1, 0, S, R)).toEqual([])
    expect(bubblesAlong(g, 0, 0, Infinity, 0, S, R)).toEqual([])
    expect(bubbleAt(g, NaN, 0, S, R)).toBe(-1)
  })
})
