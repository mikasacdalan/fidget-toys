export type PopGrid = {
  rows: number
  cols: number
  popped: boolean[]
  side: 0 | 1
}

export function createGrid(rows: number, cols: number, side: 0 | 1 = 0): PopGrid {
  return { rows, cols, popped: new Array(rows * cols).fill(false), side }
}

export function pop(g: PopGrid, i: number): PopGrid {
  if (!Number.isInteger(i) || i < 0 || i >= g.popped.length || g.popped[i]) return g
  const popped = g.popped.slice()
  popped[i] = true
  return { ...g, popped }
}

export function allPopped(g: PopGrid): boolean {
  return g.popped.every(Boolean)
}

export function flip(g: PopGrid): PopGrid {
  return createGrid(g.rows, g.cols, g.side === 0 ? 1 : 0)
}

export function nextUnpopped(g: PopGrid): number {
  return g.popped.indexOf(false)
}

/** [x, z] of bubble i, with the grid centred on the origin. */
export function bubblePosition(g: PopGrid, i: number, spacing: number): [number, number] {
  const row = Math.floor(i / g.cols)
  const col = i % g.cols
  return [(col - (g.cols - 1) / 2) * spacing, (row - (g.rows - 1) / 2) * spacing]
}

/** Index of the bubble whose centre is within `radius` of (x, z), or -1. */
export function bubbleAt(g: PopGrid, x: number, z: number, spacing: number, radius: number): number {
  if (![x, z, spacing, radius].every(Number.isFinite)) return -1
  const col = Math.round(x / spacing + (g.cols - 1) / 2)
  const row = Math.round(z / spacing + (g.rows - 1) / 2)
  if (col < 0 || col >= g.cols || row < 0 || row >= g.rows) return -1
  const i = row * g.cols + col
  const [bx, bz] = bubblePosition(g, i, spacing)
  return Math.hypot(x - bx, z - bz) <= radius ? i : -1
}

/** Bubbles crossed by the segment (x0,z0)→(x1,z1), in order, without repeats. Samples every spacing/4. */
export function bubblesAlong(
  g: PopGrid,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  spacing: number,
  radius: number,
): number[] {
  if (![x0, z0, x1, z1, spacing, radius].every(Number.isFinite) || spacing <= 0) return []
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (spacing / 4)))
  const out: number[] = []
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const i = bubbleAt(g, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, spacing, radius)
    if (i >= 0 && !out.includes(i)) out.push(i)
  }
  return out
}
