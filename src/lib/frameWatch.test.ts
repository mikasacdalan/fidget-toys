import { describe, expect, it } from 'vitest'
import { createFrameStats, recordFrame, FRAME_WATCH, markPacedTick, takePacedTick, type FrameStats } from './frameWatch'

function feed(s: FrameStats, n: number, delta: number, paced = false): FrameStats {
  for (let i = 0; i < n; i++) s = recordFrame(s, delta, paced)
  return s
}

describe('frameWatch', () => {
  it('does not decline at 60 fps', () => {
    expect(feed(createFrameStats(), 120, 1 / 60).declined).toBe(false)
  })

  it('declines after a full window of slow frames', () => {
    expect(feed(createFrameStats(), 120, 1 / 25).declined).toBe(true)
  })

  it('resets the window on an idle gap', () => {
    let s = feed(createFrameStats(), 119, 1 / 25)
    s = recordFrame(s, 0.5)
    s = feed(s, 60, 1 / 25)
    expect(s.declined).toBe(false)
  })

  it('stays declined', () => {
    let s = feed(createFrameStats(), 120, 1 / 25)
    s = feed(s, 200, 1 / 60)
    expect(s.declined).toBe(true)
  })

  it('ignores NaN and non-positive deltas', () => {
    let s = recordFrame(createFrameStats(), NaN)
    s = recordFrame(s, 0)
    s = recordFrame(s, -1)
    s = recordFrame(s, Infinity)
    expect(s.samples).toHaveLength(0)
  })

  it('is immutable and caps samples at the window', () => {
    const a = createFrameStats()
    const b = recordFrame(a, 1 / 60)
    expect(a.samples).toHaveLength(0)
    expect(b).not.toBe(a)
    expect(feed(a, 300, 1 / 60).samples).toHaveLength(FRAME_WATCH.window)
  })

  it('never declines from paced background ticks alone', () => {
    // A 16 fps background tick: each gap is under idleGap but slower than slowFrame.
    const s = feed(createFrameStats(), 500, 1 / 16, true)
    expect(s.declined).toBe(false)
    expect(s.samples).toHaveLength(0)
  })

  it('skips the first frame after a paced tick, since its delta spans the idle wait', () => {
    let s = recordFrame(createFrameStats(), 1 / 16, true)
    s = recordFrame(s, 0.06)
    expect(s.samples).toHaveLength(0)
    s = recordFrame(s, 1 / 60)
    expect(s.samples).toEqual([1 / 60])
  })

  it('does not reset the window when a paced tick lands inside a continuous run', () => {
    let s = feed(createFrameStats(), 80, 1 / 25)
    s = recordFrame(s, 1 / 25, true)
    s = feed(s, 41, 1 / 25)
    expect(s.declined).toBe(true)
  })

  it('still declines when a slow toy run is interleaved with paced ticks', () => {
    let s = createFrameStats()
    for (let i = 0; i < 100; i++) {
      s = feed(s, 4, 1 / 25)
      s = recordFrame(s, 1 / 25, true)
    }
    expect(s.declined).toBe(true)
  })

  it('takePacedTick reports a marked tick once', () => {
    takePacedTick()
    expect(takePacedTick()).toBe(false)
    markPacedTick()
    expect(takePacedTick()).toBe(true)
    expect(takePacedTick()).toBe(false)
  })
})
