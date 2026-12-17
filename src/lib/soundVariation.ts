import { SPIN } from './spinnerPhysics'

export type Rand = () => number

/** Small random pitch and volume change so repeated sounds don't feel mechanical. */
export function variation(rand: Rand = Math.random) {
  return { rate: 0.92 + rand() * 0.16, volume: 0.85 + rand() * 0.15 }
}

export function pickOne<T>(items: readonly T[], rand: Rand = Math.random): T {
  return items[Math.floor(rand() * items.length) % items.length]
}

/** Spinner whirr: pitch and volume follow speed. */
export function spinLoopParams(omega: number) {
  const s = Math.min(Math.abs(omega) / SPIN.maxOmega, 1)
  return { rate: 0.6 + 0.8 * s, volume: s === 0 ? 0 : 0.15 + 0.6 * s }
}
