export const SPIN = {
  constantFriction: 0.15,
  linearDrag: 0.05,
  maxOmega: 60,
  stopBelow: 0.05,
  /** Release counts as a flick only if the finger moved within this many seconds. */
  releaseWindow: 0.08,
  sampleWindow: 0.1,
}

export type AngleSample = { t: number; angle: number }

export function stepSpin(omega: number, dt: number): number {
  if (omega === 0) return 0
  const t = Math.min(Math.max(dt, 0), 0.1)
  const speed = Math.abs(omega)
  const next = speed - (SPIN.constantFriction + SPIN.linearDrag * speed) * t
  return next <= SPIN.stopBelow ? 0 : Math.sign(omega) * next
}

export function clampOmega(omega: number): number {
  return Math.max(-SPIN.maxOmega, Math.min(SPIN.maxOmega, omega))
}

export function omegaToRpm(omega: number): number {
  return Math.round((Math.abs(omega) * 60) / (2 * Math.PI))
}

/** Smallest signed difference to - from, in (−π, π]. */
export function angleDelta(from: number, to: number): number {
  let d = to - from
  while (d > Math.PI) d -= 2 * Math.PI
  while (d <= -Math.PI) d += 2 * Math.PI
  return d
}

/** Angular velocity (rad/s) of a flick from recent pointer angle samples. */
export function flickOmega(samples: AngleSample[], releaseT: number): number {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]
  if (releaseT - last.t > SPIN.releaseWindow) return 0
  const recent = samples.filter((s) => last.t - s.t <= SPIN.sampleWindow + 1e-9) // tolerance: 1.1 - 1.0 > 0.1 in floating point
  if (recent.length < 2) return 0
  let total = 0
  for (let i = 1; i < recent.length; i++) total += angleDelta(recent[i - 1].angle, recent[i].angle)
  const dt = last.t - recent[0].t
  return dt > 0 ? clampOmega(total / dt) : 0
}
