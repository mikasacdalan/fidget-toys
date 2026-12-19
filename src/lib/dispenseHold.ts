/*
  Holding a dispenser keeps it dispensing: a knob turn every HOLD_EVERY_S while the pointer stays
  down, from whichever dispenser is under it, so a held pointer dragged along the shelf dispenses
  from each one it passes over. A tap is just a hold released at once: one turn. It stops when the
  cups are full.
*/

/** A held pointer turns a knob this often (s). */
export const HOLD_EVERY_S = 0.25
/** Moving onto another dispenser turns its knob straight away, but never sooner than this after the last turn. */
export const SWITCH_GAP_S = 0.12

export type Hold = {
  /** The dispenser under the held pointer (null: between them). */
  target: number | null
  /** When the last turn was, and when the next is due (s). */
  last: number
  next: number
}

/** A press on dispenser `target` at `now`: it turns at once (the first step returns it). */
export function startHold(target: number, now: number): Hold {
  return { target, last: -Infinity, next: now }
}

/** The held pointer is now over `target` (or between dispensers: null). */
export function holdOver(h: Hold, target: number | null, now: number) {
  if (target === h.target) return
  h.target = target
  if (target !== null) h.next = Math.max(now, h.last + SWITCH_GAP_S)
}

/**
 * Advances a hold to `now`. Returns the dispenser whose knob turns now, or null. `canDispense` is
 * false once the cups are full: nothing turns then. A slow frame never makes up missed turns in
 * a burst.
 */
export function holdStep(h: Hold, now: number, canDispense: boolean): number | null {
  if (h.target === null || !canDispense || now < h.next) return null
  h.last = now
  h.next = Math.max(h.next + HOLD_EVERY_S, now + HOLD_EVERY_S * 0.5)
  return h.target
}

/** Charm drops are heard at most this often (s), plus a little at random, so a stream never gets loud. */
export const DROP_SOUND_GAP_S = 0.07

/** True if a charm landing at `now` may be heard, given when the last one was heard; `rand` is 0..1. */
export function dropHeard(lastHeard: number, now: number, rand: number): boolean {
  return now - lastHeard >= DROP_SOUND_GAP_S * (1 + 0.6 * rand)
}
