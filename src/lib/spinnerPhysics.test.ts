import { describe, expect, it } from 'vitest'
import { angleDelta, clampOmega, flickOmega, omegaToRpm, SPIN, stepSpin } from './spinnerPhysics'

function stopTime(omega: number) {
  let t = 0
  while (omega !== 0 && t < 200) {
    omega = stepSpin(omega, 1 / 60)
    t += 1 / 60
  }
  return t
}

describe('stepSpin', () => {
  it('a strong flick spins down in 30–60 s', () => {
    const t = stopTime(40)
    expect(t).toBeGreaterThan(30)
    expect(t).toBeLessThan(60)
  })

  it('a medium flick also spins down in 30–60 s', () => {
    const t = stopTime(20)
    expect(t).toBeGreaterThan(30)
    expect(t).toBeLessThan(60)
  })

  it('keeps direction', () => {
    expect(stepSpin(-10, 1 / 60)).toBeLessThan(0)
    expect(stepSpin(-10, 1 / 60)).toBeGreaterThan(-10)
  })

  it('clamps long frame gaps', () => {
    expect(stepSpin(10, 5)).toBe(stepSpin(10, 0.1))
  })

  it('stays at rest', () => {
    expect(stepSpin(0, 1 / 60)).toBe(0)
  })

  it('top speed spins down in 30–60 s', () => {
    const t = stopTime(SPIN.maxOmega)
    expect(t).toBeGreaterThan(30)
    expect(t).toBeLessThan(60)
  })

  it('returns 0 for a non-finite omega', () => {
    expect(stepSpin(NaN, 1 / 60)).toBe(0)
    expect(stepSpin(Infinity, 1 / 60)).toBe(0)
  })

  it('treats a non-finite dt as zero and returns omega unchanged', () => {
    expect(stepSpin(10, NaN)).toBe(10)
    expect(stepSpin(10, Infinity)).toBe(10)
  })
})

describe('helpers', () => {
  it('converts rad/s to whole rpm', () => {
    expect(omegaToRpm(2 * Math.PI)).toBe(60)
    expect(omegaToRpm(-2 * Math.PI)).toBe(60)
  })

  it('clamps omega', () => {
    expect(clampOmega(500)).toBe(SPIN.maxOmega)
    expect(clampOmega(-500)).toBe(-SPIN.maxOmega)
  })

  it('clamps NaN omega to 0', () => {
    expect(clampOmega(NaN)).toBe(0)
  })

  it('wraps angle deltas across ±π', () => {
    expect(angleDelta(-3.0, 3.0)).toBeCloseTo(6 - 2 * Math.PI, 6)
  })

  it('wraps a huge angle delta to a finite value in [−π, π]', () => {
    const d = angleDelta(0, 1e16)
    expect(Number.isFinite(d)).toBe(true)
    expect(Math.abs(d)).toBeLessThanOrEqual(Math.PI)
  })

  it('angleDelta(0, π) is π', () => {
    expect(angleDelta(0, Math.PI)).toBeCloseTo(Math.PI, 6)
  })

  it('angleDelta(0, 7π) is π', () => {
    expect(angleDelta(0, 7 * Math.PI)).toBeCloseTo(Math.PI, 6)
  })
})

describe('flickOmega', () => {
  it('measures speed over the last 0.1 s', () => {
    const samples = [
      { t: 0, angle: 0 },
      { t: 0.05, angle: 0.25 },
      { t: 0.1, angle: 0.5 },
    ]
    expect(flickOmega(samples, 0.1)).toBeCloseTo(5, 6)
  })

  it('ignores samples older than 0.1 s', () => {
    const samples = [
      { t: 0, angle: 0 },
      { t: 1.0, angle: 3 },
      { t: 1.1, angle: 3.2 },
    ]
    expect(flickOmega(samples, 1.1)).toBeCloseTo(2, 6)
  })

  it('handles wrap-around', () => {
    const samples = [
      { t: 0, angle: 3.0 },
      { t: 0.05, angle: -3.0 },
    ]
    expect(flickOmega(samples, 0.05)).toBeCloseTo((2 * Math.PI - 6) / 0.05, 6)
  })

  it('is zero if the finger paused before release', () => {
    const samples = [
      { t: 0, angle: 0 },
      { t: 0.05, angle: 0.5 },
    ]
    expect(flickOmega(samples, 0.5)).toBe(0)
  })

  it('is clamped to the max speed', () => {
    const samples = [
      { t: 0, angle: 0 },
      { t: 0.01, angle: 3 },
    ]
    expect(flickOmega(samples, 0.01)).toBe(SPIN.maxOmega)
  })

  it('is zero with fewer than two samples', () => {
    expect(flickOmega([{ t: 0, angle: 0 }], 0)).toBe(0)
  })

  it('a negative-direction flick gives negative omega', () => {
    const samples = [
      { t: 0, angle: 0 },
      { t: 0.05, angle: -0.25 },
      { t: 0.1, angle: -0.5 },
    ]
    expect(flickOmega(samples, 0.1)).toBeCloseTo(-5, 6)
  })
})
