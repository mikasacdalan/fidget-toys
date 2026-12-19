import { describe, expect, it } from 'vitest'
import { dropHeard, DROP_SOUND_GAP_S, HOLD_EVERY_S, holdOver, holdStep, startHold, SWITCH_GAP_S } from './dispenseHold'

/** Runs a hold frame by frame (60 fps) and lists the turns: [time, dispenser]. */
function run(h: ReturnType<typeof startHold>, from: number, to: number, can: (n: number) => boolean = () => true, onFrame?: (t: number) => void) {
  const turns: [number, number][] = []
  for (let t = from; t <= to + 1e-9; t += 1 / 60) {
    onFrame?.(t)
    const k = holdStep(h, t, can(turns.length))
    if (k !== null) turns.push([t, k])
  }
  return turns
}

describe('dispense hold', () => {
  it('a tap turns the knob once, at once', () => {
    const h = startHold(2, 10)
    expect(holdStep(h, 10, true)).toBe(2)
    expect(holdStep(h, 10.05, true)).toBeNull()
  })

  it('holding keeps turning, about every quarter second', () => {
    const turns = run(startHold(0, 0), 0, 2.1)
    expect(turns.length).toBe(Math.floor(2 / HOLD_EVERY_S) + 1)
    for (let i = 1; i < turns.length; i++) expect(turns[i][0] - turns[i - 1][0]).toBeCloseTo(HOLD_EVERY_S, 1)
  })

  it('a slow frame does not make up the missed turns in a burst', () => {
    const h = startHold(1, 0)
    holdStep(h, 0, true)
    expect(holdStep(h, 1, true)).toBe(1)
    expect(holdStep(h, 1.02, true)).toBeNull()
  })

  it('dragging onto another dispenser turns that one, soon after', () => {
    const h = startHold(0, 0)
    const turns = run(h, 0, 1, undefined, (t) => {
      if (Math.abs(t - 0.05) < 1e-6 || (t > 0.049 && t < 0.051)) holdOver(h, 3, t)
    })
    expect(turns[0]).toEqual([0, 0])
    expect(turns[1][1]).toBe(3)
    expect(turns[1][0]).toBeGreaterThanOrEqual(SWITCH_GAP_S - 1e-9)
    expect(turns[1][0]).toBeLessThan(HOLD_EVERY_S)
    expect(turns.slice(1).every(([, k]) => k === 3)).toBe(true)
  })

  it('between dispensers nothing turns, and coming back picks up again', () => {
    const h = startHold(2, 0)
    holdStep(h, 0, true)
    holdOver(h, null, 0.1)
    expect(run(h, 0.1, 1)).toEqual([])
    holdOver(h, 2, 1)
    expect(holdStep(h, 1, true)).toBe(2)
  })

  it('stops once the cups are full', () => {
    // Full after 4 turns.
    const turns = run(startHold(0, 0), 0, 5, (n) => n < 4)
    expect(turns.length).toBe(4)
  })

  it('a stream of drops is heard at a limited rate', () => {
    expect(dropHeard(-Infinity, 0, 0.5)).toBe(true)
    expect(dropHeard(1, 1 + DROP_SOUND_GAP_S * 0.5, 0)).toBe(false)
    expect(dropHeard(1, 1 + DROP_SOUND_GAP_S * 1.7, 1)).toBe(true)
  })
})
