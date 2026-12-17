import { describe, expect, it } from 'vitest'
import { createFrameStats, recordFrame, FRAME_WATCH, type FrameStats } from './frameWatch'

function feed(s: FrameStats, n: number, delta: number): FrameStats {
  for (let i = 0; i < n; i++) s = recordFrame(s, delta)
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

  it('never declines from idle gaps alone, however many', () => {
    const s = feed(createFrameStats(), 500, 0.5)
    expect(s.declined).toBe(false)
    expect(s.samples).toHaveLength(0)
  })
})
