/*
  The slime's drag sound: one seamless loop of wet handling, recorded, whose loudness and playback
  rate follow how fast the finger moves. It swells in quickly as the finger moves, eases off when it
  slows and fades out when it stops, so dragging is one continuous texture, not retriggered clips.
  Air-bubble pops ride on top at a low rate. Pure, so it can be tested.
*/

/** Below this finger speed (world units a second) the drag is silent. */
export const DRAG_MIN_SPEED = 0.05
/** At this speed the loop is at full loudness and its highest rate. */
export const DRAG_FULL_SPEED = 3
/** Time constants (s) of the loop swelling in and fading out. */
export const DRAG_ATTACK_S = 0.06
export const DRAG_RELEASE_S = 0.2

export type LoopVoice = {
  /** Loudness at full speed. */
  gain: number
  /** Playback rate at a slow drag and at full speed. */
  rateSlow: number
  rateFast: number
  /** Most air-bubble pops a second, at full speed (0 for none). */
  popsPerS: number
}

/** How loud and how fast the loop plays for a finger moving at `speed`. */
export function dragLoopTarget(speed: number, v: LoopVoice): { volume: number; rate: number } {
  if (!(speed > DRAG_MIN_SPEED)) return { volume: 0, rate: v.rateSlow }
  const t = Math.min(1, (speed - DRAG_MIN_SPEED) / (DRAG_FULL_SPEED - DRAG_MIN_SPEED))
  // Square root: a slow, careful drag is already clearly heard; fast ones only add a little.
  const e = Math.sqrt(t)
  return { volume: v.gain * (0.3 + 0.7 * e), rate: v.rateSlow + (v.rateFast - v.rateSlow) * e }
}

/** Eases `cur` towards `target` over `dt` seconds: quick to swell, slower to fade. */
export function approach(cur: number, target: number, dt: number, attackS = DRAG_ATTACK_S, releaseS = DRAG_RELEASE_S): number {
  const tau = target > cur ? attackS : releaseS
  const k = 1 - Math.exp(-Math.max(0, dt) / tau)
  const next = cur + (target - cur) * k
  // Snap the tail of a fade to silence, so the loop can stop.
  return target === 0 && next < 0.002 ? 0 : next
}

/** Chance of an air-bubble pop during a frame of `dt` seconds at this speed: a low, steady rate. */
export function popChance(speed: number, dt: number, v: LoopVoice): number {
  if (v.popsPerS <= 0 || !(speed > DRAG_MIN_SPEED * 4)) return 0
  const rate = v.popsPerS * Math.min(1, speed / DRAG_FULL_SPEED)
  return 1 - Math.exp(-rate * Math.max(0, dt))
}
