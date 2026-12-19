/*
  Scene transitions as a small state machine. What is on screen (the "scene") is a key such as
  "spinner", "popit:watermelon" or "slime:material". When the wanted key changes, the shown scene
  eases out, then the new one is shown and eases in. Pure, so it is easy to test; a driver inside
  the canvas steps it while it runs (and only then, so nothing renders at rest).
*/
import type { PopVariant } from './popLayout'
import type { Step } from './diySlime'
import type { Toy } from './toys'

export type Phase = 'idle' | 'out' | 'in'

/** How a change looks: a whole toy, a pop-it shape (slides sideways) or a slime step. */
export type Style = 'toy' | 'shape' | 'step'

export type Transition = {
  /** The scene drawn now. */
  shown: string
  /** The scene wanted; once the shown one has eased out, it becomes the shown one. */
  target: string
  phase: Phase
  /** Progress through the phase, 0..1. */
  t: number
  style: Style
  /** For a shape change: +1 when moving to the next shape (old slides left), -1 for the previous. */
  dir: number
}

export const DURATIONS: Record<Style, { out: number; in: number }> = {
  toy: { out: 0.12, in: 0.22 },
  shape: { out: 0.1, in: 0.18 },
  // A slime step hands over more gently than a toy switch: it is the end of something made.
  step: { out: 0.35, in: 0.45 },
}
/** With reduced motion: plain, quick fades. */
export const REDUCED = { out: 0.08, in: 0.1 }

/** The slime's scene: the tub stays put from toppings to play. */
export type SlimeStage = 'charms' | 'material' | 'tub'
export const slimeStage = (step: Step): SlimeStage => (step === 'charms' || step === 'material' ? step : 'tub')

export function sceneKey(toy: Toy, variant: PopVariant, step: Step): string {
  if (toy === 'popit') return `popit:${variant}`
  if (toy === 'slime') return `slime:${slimeStage(step)}`
  return toy
}

export function parseScene(key: string): { toy: Toy; part: string } {
  const [toy, part = ''] = key.split(':')
  return { toy: toy as Toy, part }
}

function styleOf(from: string, to: string): Style {
  const a = parseScene(from)
  const b = parseScene(to)
  if (a.toy !== b.toy) return 'toy'
  return a.toy === 'popit' ? 'shape' : 'step'
}

const easeIn = (t: number) => t * t
const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t)
/** Where easing in (or out) reaches opacity `alpha`: for turning a fade round without a jump. */
const inAt = (alpha: number) => 1 - Math.cbrt(1 - alpha)
const outAt = (alpha: number) => Math.sqrt(1 - alpha)

/** Starts on `key`, easing in (so the first toy fades up on load). */
export function createTransition(key: string, settled = false): Transition {
  return { shown: key, target: key, phase: settled ? 'idle' : 'in', t: 0, style: 'toy', dir: 0 }
}

/**
 * Asks for `key`. A change while easing out just retargets (the latest wish wins); asking for the
 * shown scene again turns the fade round from where it is, so nothing jumps or sticks.
 */
export function request(s: Transition, key: string, dir = 0): Transition {
  if (key === s.target) return s
  if (s.phase === 'idle') return { ...s, target: key, phase: 'out', t: 0, style: styleOf(s.shown, key), dir }
  if (s.phase === 'out') {
    if (key === s.shown) return { ...s, target: key, phase: 'in', t: inAt(1 - easeIn(s.t)) }
    return { ...s, target: key, style: styleOf(s.shown, key), dir }
  }
  // Easing in: turn round and ease out again from the same point.
  return { ...s, target: key, phase: 'out', t: outAt(easeOut(s.t)), style: styleOf(s.shown, key), dir }
}

/** Advances by dt seconds. */
export function advance(s: Transition, dt: number, reduced = false): Transition {
  if (s.phase === 'idle' || !(dt > 0)) return s
  const d = reduced ? REDUCED : DURATIONS[s.style]
  if (s.phase === 'out') {
    const t = s.t + dt / d.out
    if (t < 1) return { ...s, t }
    // The new scene appears; any time left over goes into its ease in.
    return { ...s, shown: s.target, phase: 'in', t: Math.min(1, ((t - 1) * d.out) / d.in) }
  }
  const t = s.t + dt / d.in
  if (t < 1) return { ...s, t }
  return { ...s, phase: 'idle', t: 0, dir: 0 }
}


/**
 * How the shown scene looks now: its opacity, and how far it is moved (world units) sideways
 * and up. Easing out it fades and sinks (or slides away); easing in it fades up and rises (or
 * slides in from the other side). Reduced motion only fades.
 */
export function look(s: Transition, reduced = false): { alpha: number; x: number; y: number; scale: number } {
  if (s.phase === 'idle') return { alpha: 1, x: 0, y: 0, scale: 1 }
  const out = s.phase === 'out'
  const p = out ? easeIn(s.t) : easeOut(s.t)
  const alpha = out ? 1 - p : p
  if (reduced) return { alpha, x: 0, y: 0, scale: 1 }
  const away = out ? p : 1 - p
  if (s.style === 'shape') return { alpha, x: (out ? -1 : 1) * s.dir * away * 1.2, y: 0, scale: 1 }
  if (s.style === 'step') {
    // A slime step: the finished one lifts a little and recedes; the next settles in from just
    // below, a touch small, growing to size with the faintest overshoot.
    if (out) return { alpha, x: 0, y: away * 0.12, scale: 1 - away * 0.04 }
    const settle = 1 - Math.pow(1 - s.t, 3) * Math.cos(s.t * Math.PI * 1.2)
    return { alpha, x: 0, y: -(1 - settle) * 0.1, scale: 0.96 + 0.04 * settle }
  }
  return { alpha, x: 0, y: out ? -away * 0.3 : -away * 0.3 * 0.8, scale: 1 }
}
