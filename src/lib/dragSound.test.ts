import { describe, expect, it } from 'vitest'
import { approach, DRAG_FULL_SPEED, dragLoopTarget, popChance, type LoopVoice } from './dragSound'

const voice: LoopVoice = { gain: 0.6, rateSlow: 0.85, rateFast: 1.15, popsPerS: 1.5 }

describe('drag loop', () => {
  it('is silent when still, and louder and faster the faster the finger moves', () => {
    expect(dragLoopTarget(0, voice).volume).toBe(0)
    const slow = dragLoopTarget(0.4, voice)
    const fast = dragLoopTarget(2.5, voice)
    expect(slow.volume).toBeGreaterThan(0)
    expect(fast.volume).toBeGreaterThan(slow.volume)
    expect(fast.rate).toBeGreaterThan(slow.rate)
    const top = dragLoopTarget(DRAG_FULL_SPEED * 5, voice)
    expect(top.volume).toBeCloseTo(voice.gain)
    expect(top.rate).toBeCloseTo(voice.rateFast)
  })

  it('swells in quickly, fades out more slowly, and settles to silence', () => {
    const up = approach(0, 1, 1 / 60)
    const down = 1 - approach(1, 0, 1 / 60)
    expect(up).toBeGreaterThan(down)
    let v = 0.6
    for (let k = 0; k < 120; k++) v = approach(v, 0, 1 / 60)
    expect(v).toBe(0)
  })

  it('pops air bubbles only while moving, at a low rate', () => {
    expect(popChance(0, 1 / 60, voice)).toBe(0)
    expect(popChance(2, 1 / 60, { ...voice, popsPerS: 0 })).toBe(0)
    // Over one second of a fast drag, about popsPerS pops at most are expected.
    const perFrame = popChance(DRAG_FULL_SPEED, 1 / 60, voice)
    expect(perFrame * 60).toBeLessThan(voice.popsPerS * 1.05)
    expect(perFrame).toBeGreaterThan(0)
  })
})
