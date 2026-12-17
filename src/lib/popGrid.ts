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
