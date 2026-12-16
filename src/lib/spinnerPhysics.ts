export const SPIN = {
  constantFriction: 0.17,
  linearDrag: 0.05,
  maxOmega: 60,
  stopBelow: 0.05,
  /** Release counts as a flick only if the finger moved within this many seconds. */
  releaseWindow: 0.08,
  sampleWindow: 0.1,
} as const

/** Absorbs floating-point error in time differences. */
const TIME_EPSILON = 1e-9

const TAU = 2 * Math.PI

export type AngleSample = { t: number; angle: number }

export function stepSpin(omega: number, dt: number): number {
  if (!Number.isFinite(omega) || omega === 0) return 0
  const t = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0
  const speed = Math.abs(omega)
  const next = speed - (SPIN.constantFriction + SPIN.linearDrag * speed) * t
  return next <= SPIN.stopBelow ? 0 : Math.sign(omega) * next
}

export function clampOmega(omega: number): number {
  if (Number.isNaN(omega)) return 0
  return Math.max(-SPIN.maxOmega, Math.min(SPIN.maxOmega, omega))
}

export function omegaToRpm(omega: number): number {
  return Math.round((Math.abs(omega) * 60) / TAU)
}

/** Smallest signed difference to - from, in (−π, π]. */
export function angleDelta(from: number, to: number): number {
  let d = (to - from) % TAU // in (−TAU, TAU)
  if (d > Math.PI) d -= TAU
  else if (d <= -Math.PI) d += TAU
  return d
}

/**
 * Angular velocity (rad/s) of a flick from recent pointer angle samples.
 * Samples must be in time order, and `releaseT >= last.t`.
 */
export function flickOmega(samples: AngleSample[], releaseT: number): number {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]
  if (releaseT - last.t > SPIN.releaseWindow) return 0
  const recent = samples.filter((s) => last.t - s.t <= SPIN.sampleWindow + TIME_EPSILON)
  if (recent.length < 2) return 0
  let total = 0
  for (let i = 1; i < recent.length; i++) total += angleDelta(recent[i - 1].angle, recent[i].angle)
  const dt = last.t - recent[0].t
  return dt > 0 ? clampOmega(total / dt) : 0
}
