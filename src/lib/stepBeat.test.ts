import { describe, expect, it } from 'vitest'
import { BEAT_MS, beatEnds, beatProgress, pressNext, tickBeat } from './stepBeat'

describe('step beat', () => {
  it('next starts the finished step\'s beat instead of moving on at once', () => {
    const r = pressNext(null, 'charms', 1000, true)
    expect(r.advance).toBe(false)
    expect(r.beat).toEqual({ from: 'charms', at: 1000 })
  })

  it('moves on once, when the beat has run its course (about a second at most)', () => {
    const beat = pressNext(null, 'material', 0, true).beat
    expect(tickBeat(beat, BEAT_MS.material - 1)).toEqual({ beat, advance: false })
    const done = tickBeat(beat, BEAT_MS.material)
    expect(done).toEqual({ beat: null, advance: true })
    // Nothing more after that.
    expect(tickBeat(done.beat, BEAT_MS.material + 500).advance).toBe(false)
    for (const ms of Object.values(BEAT_MS)) {
      expect(ms).toBeGreaterThanOrEqual(400)
      expect(ms).toBeLessThanOrEqual(1200)
    }
  })

  it('pressing next again during the beat skips straight ahead, and only once', () => {
    const beat = pressNext(null, 'toppings', 0, true).beat
    const skip = pressNext(beat, 'toppings', 100, true)
    expect(skip).toEqual({ beat: null, advance: true })
    // The timer firing afterwards does nothing.
    expect(tickBeat(skip.beat, 5000).advance).toBe(false)
  })

  it('a step that cannot move on yet, or the last one, starts nothing', () => {
    expect(pressNext(null, 'charms', 0, false)).toEqual({ beat: null, advance: false })
    expect(pressNext(null, 'play', 0, true)).toEqual({ beat: null, advance: false })
  })

  it('reports its progress for the animations, and when it ends', () => {
    const beat = { from: 'charms' as const, at: 200 }
    expect(beatProgress(beat, 200)).toBe(0)
    expect(beatProgress(beat, 200 + BEAT_MS.charms / 2)).toBeCloseTo(0.5, 5)
    expect(beatProgress(beat, 99999)).toBe(1)
    expect(beatProgress(null, 0)).toBe(1)
    expect(beatEnds(beat)).toBe(200 + BEAT_MS.charms)
  })
})
