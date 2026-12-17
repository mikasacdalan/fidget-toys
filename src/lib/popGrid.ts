/** A pop-it sheet laid out as rows of bubbles. `rows[r]` is how many bubbles row r holds. */
export type PopGrid = {
  rows: readonly number[]
  popped: boolean[]
  side: 0 | 1
}

function rowCount(n: number): number {
  return Number.isInteger(n) && n > 0 ? n : 0
}

export function createGrid(rows: readonly number[], side: 0 | 1 = 0): PopGrid {
  const clean = rows.map(rowCount)
  const total = clean.reduce((a, b) => a + b, 0)
  return { rows: clean, popped: new Array(total).fill(false), side }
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
  return createGrid(g.rows, g.side === 0 ? 1 : 0)
}

export function nextUnpopped(g: PopGrid): number {
  return g.popped.indexOf(false)
}

/**
 * [x, z] of bubble i. Each row is centred on x = 0 and the rows are centred on z = 0,
 * `spacing` apart in both directions. Returns [NaN, NaN] for an index outside the layout.
 */
export function bubblePosition(g: PopGrid, i: number, spacing: number): [number, number] {
  if (Number.isInteger(i) && i >= 0) {
    let start = 0
    for (let r = 0; r < g.rows.length; r++) {
      const n = g.rows[r]
      if (i < start + n) {
        const col = i - start
        return [(col - (n - 1) / 2) * spacing, (r - (g.rows.length - 1) / 2) * spacing]
      }
      start += n
    }
  }
  return [NaN, NaN]
}

/** Index of the nearest bubble whose centre is within `radius` of (x, z), or -1. */
export function bubbleAt(g: PopGrid, x: number, z: number, spacing: number, radius: number): number {
  if (![x, z, spacing, radius].every(Number.isFinite)) return -1
  const nRows = g.rows.length
  const r = Math.round(z / spacing + (nRows - 1) / 2)
  if (r < 0 || r >= nRows) return -1
  const n = g.rows[r]
  const col = Math.round(x / spacing + (n - 1) / 2)
  if (col < 0 || col >= n) return -1
  let start = 0
  for (let k = 0; k < r; k++) start += g.rows[k]
  const i = start + col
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
