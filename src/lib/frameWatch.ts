export type FrameStats = { samples: number[]; declined: boolean }

export const FRAME_WATCH = { window: 120, slowFrame: 1 / 40, idleGap: 0.1 } as const

export function createFrameStats(): FrameStats {
  return { samples: [], declined: false }
}

/** Feed one frame's delta. Gaps over idleGap reset the window (the canvas was idle).
    Once a full window of continuous frames averages slower than slowFrame, declined becomes true and stays true. */
export function recordFrame(s: FrameStats, delta: number): FrameStats {
  if (!Number.isFinite(delta) || delta <= 0) return s
  if (delta > FRAME_WATCH.idleGap) return { samples: [], declined: s.declined }
  const samples = [...s.samples, delta].slice(-FRAME_WATCH.window)
  let declined = s.declined
  if (!declined && samples.length >= FRAME_WATCH.window) {
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length
    declined = avg > FRAME_WATCH.slowFrame
  }
  return { samples, declined }
}
