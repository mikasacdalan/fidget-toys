import { describe, expect, it } from 'vitest'
import { isSettled, stepSpring, type Spring } from './spring'

function run(s: Spring, target: number, k: number, c: number, seconds: number) {
  let max = s.value
  for (let t = 0; t < seconds; t += 1 / 60) {
    s = stepSpring(s, target, k, c, 1 / 60)
    max = Math.max(max, s.value)
  }
  return { s, max }
}

describe('stepSpring', () => {
  it('settles on the target', () => {
    const { s } = run({ value: 0, velocity: 0 }, 1, 120, 14, 3)
    expect(isSettled(s, 1)).toBe(true)
  })

  it('overshoots when lightly damped', () => {
    const { max } = run({ value: 0, velocity: 0 }, 1, 200, 4, 1)
    expect(max).toBeGreaterThan(1.1)
  })

  it('stays stable after a huge frame gap (tab was hidden)', () => {
    const s = stepSpring({ value: 0, velocity: 0 }, 1, 400, 20, 5)
    expect(Number.isFinite(s.value)).toBe(true)
    expect(Math.abs(s.value)).toBeLessThan(2)
  })

  it('does nothing for a zero or negative step', () => {
    const s = { value: 0.3, velocity: 1 }
    expect(stepSpring(s, 1, 100, 10, 0)).toEqual(s)
    expect(stepSpring(s, 1, 100, 10, -0.5)).toEqual(s)
  })
})
