import { TOYS, type Toy } from './toys'

export type KeyAction = { type: 'select'; toy: Toy } | { type: 'primary' } | null

export function keyToAction(key: string, current: Toy): KeyAction {
  const n = Number(key)
  if (Number.isInteger(n) && n >= 1 && n <= TOYS.length) return { type: 'select', toy: TOYS[n - 1] }
  const i = TOYS.indexOf(current)
  if (key === 'ArrowRight') return { type: 'select', toy: TOYS[(i + 1) % TOYS.length] }
  if (key === 'ArrowLeft') return { type: 'select', toy: TOYS[(i - 1 + TOYS.length) % TOYS.length] }
  if (key === ' ') return { type: 'primary' }
  return null
}
