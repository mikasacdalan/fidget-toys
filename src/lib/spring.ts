export type Spring = { value: number; velocity: number }

const MAX_DT = 0.1
const SUBSTEP = 1 / 240

/** Damped spring toward `target`. Semi-implicit Euler with small substeps, so stiff springs stay stable. */
export function stepSpring(s: Spring, target: number, stiffness: number, damping: number, dt: number): Spring {
  if (dt <= 0) return s
  const total = Math.min(dt, MAX_DT)
  const steps = Math.ceil(total / SUBSTEP)
  const h = total / steps
  let { value, velocity } = s
  for (let i = 0; i < steps; i++) {
    const accel = -stiffness * (value - target) - damping * velocity
    velocity += accel * h
    value += velocity * h
  }
  return { value, velocity }
}

export function isSettled(s: Spring, target: number, eps = 1e-3): boolean {
  return Math.abs(s.value - target) < eps && Math.abs(s.velocity) < eps
}
