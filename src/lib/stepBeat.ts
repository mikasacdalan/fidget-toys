/*
  The little "you did it" beat between two slime steps. Pressing next (or Enter, or the cups
  filling) does not cut straight to the next step: the finished one gets a short, quiet finish of
  its own first (a glint over the charms, the last fold of the spatula, a twinkle over the
  toppings), then the build moves on. Pressing next again during the beat skips straight ahead,
  and the build never moves on twice. Pure, so the timing is easy to test; the store runs it.
*/
import type { Step } from './diySlime'

/** How long each step's finish lasts (ms) before the build moves on. */
export const BEAT_MS: Record<Exclude<Step, 'play'>, number> = {
  charms: 650,
  material: 650,
  toppings: 700,
}

/** A finish under way: which step is finishing, and when it began (ms). */
export type Beat = { from: Exclude<Step, 'play'>; at: number } | null

/**
 * Next is pressed at `now`. With no beat running, the step's finish begins (if the step can move
 * on); during one, it is skipped and the build moves on at once.
 */
export function pressNext(beat: Beat, step: Step, now: number, canAdvance: boolean): { beat: Beat; advance: boolean } {
  if (beat) return { beat: null, advance: true }
  if (!canAdvance || step === 'play') return { beat: null, advance: false }
  return { beat: { from: step, at: now }, advance: false }
}

/** Time passes: once the finish has run its course, the build moves on (once). */
export function tickBeat(beat: Beat, now: number): { beat: Beat; advance: boolean } {
  if (!beat) return { beat: null, advance: false }
  if (now - beat.at >= BEAT_MS[beat.from]) return { beat: null, advance: true }
  return { beat, advance: false }
}

/** How far through its finish a beat is, 0..1 (1 once over, or with none running). */
export function beatProgress(beat: Beat, now: number): number {
  if (!beat) return 1
  return Math.min(1, Math.max(0, (now - beat.at) / BEAT_MS[beat.from]))
}

/** When the finish would be over (ms), for a timer. */
export const beatEnds = (beat: NonNullable<Beat>) => beat.at + BEAT_MS[beat.from]
