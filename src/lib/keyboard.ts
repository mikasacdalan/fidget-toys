import { TOYS, type Toy } from './toys'

export type KeyAction =
  | { type: 'select'; toy: Toy }
  | { type: 'primary' }
  | { type: 'reset' }
  | { type: 'advance' }
  | { type: 'shape'; dir: 1 | -1 }
  | null

export function keyToAction(key: string, current: Toy): KeyAction {
  if (/^[1-9]$/.test(key)) {
    const n = Number(key)
    if (n <= TOYS.length) return { type: 'select', toy: TOYS[n - 1] }
    return null
  }
  const i = TOYS.indexOf(current)
  if (key === 'ArrowRight') return { type: 'select', toy: TOYS[(i + 1) % TOYS.length] }
  if (key === 'ArrowLeft') return { type: 'select', toy: TOYS[(i - 1 + TOYS.length) % TOYS.length] }
  if (key === ' ') return { type: 'primary' }
  if ((key === 'r' || key === 'R') && current === 'popit') return { type: 'reset' }
  // [ and ] step through the pop-it's shapes.
  if (key === '[' && current === 'popit') return { type: 'shape', dir: -1 }
  if (key === ']' && current === 'popit') return { type: 'shape', dir: 1 }
  // Enter moves the slime build on to its next step.
  if (key === 'Enter' && current === 'slime') return { type: 'advance' }
  return null
}
