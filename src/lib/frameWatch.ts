export type FrameStats = { samples: number[]; declined: boolean; skipNext: boolean }

export const FRAME_WATCH = { window: 120, slowFrame: 1 / 40, idleGap: 0.1 } as const

export function createFrameStats(): FrameStats {
  return { samples: [], declined: false, skipNext: false }
}

/** Feed one frame's delta. Gaps over idleGap reset the window (the canvas was idle).
    Paced frames (the slow background tick) say nothing about GPU speed: they are not sampled, and
    neither is the frame after one, whose delta spans the wait. Neither resets the window, so a toy
    run with ticks merged into it still fills it.
    Once a full window of continuous frames averages slower than slowFrame, declined becomes true and stays true. */
export function recordFrame(s: FrameStats, delta: number, paced = false): FrameStats {
  if (!Number.isFinite(delta) || delta <= 0) return s
  if (paced) return { samples: s.samples, declined: s.declined, skipNext: true }
  if (delta > FRAME_WATCH.idleGap) return { samples: [], declined: s.declined, skipNext: false }
  if (s.skipNext) return { samples: s.samples, declined: s.declined, skipNext: false }
  const samples = [...s.samples, delta].slice(-FRAME_WATCH.window)
  let declined = s.declined
  if (!declined && samples.length >= FRAME_WATCH.window) {
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length
    declined = avg > FRAME_WATCH.slowFrame
  }
  return { samples, declined, skipNext: false }
}

let pacedPending = false

/** Call just before a background tick invalidates the canvas. */
export function markPacedTick(): void {
  pacedPending = true
}

/** True if a background tick was marked since the last call; clears the mark. */
export function takePacedTick(): boolean {
  const p = pacedPending
  pacedPending = false
  return p
}
