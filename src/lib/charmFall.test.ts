import { describe, expect, it } from 'vitest'
import { aimAt, body, cupRadiusAt, settle, stepWorld, wakeAll, worstOverlap, type Cup, type Globe, type World } from './charmFall'
import { rng } from './diySlime'

const cup: Cup = { kind: 'cup', x: 0, z: 0, floorY: 0, topY: 0.28, rFloor: 0.2, rTop: 0.24 }
const globe: Globe = { kind: 'globe', x: 0, y: 1, z: 0, r: 0.4 }

describe('charm fall', () => {
  it('a charm dropped into the cup falls, bounces a little and comes to rest on the floor', () => {
    const w: World = { box: cup, bodies: [body([0, 0.4, 0], 0.08, 0.025)] }
    let maxBounce = 0
    let landed = false
    for (let t = 0; t < 3; t += 1 / 60) {
      stepWorld(w, 1 / 60)
      const y = w.bodies[0].p[1]
      if (y <= 0.03) landed = true
      if (landed) maxBounce = Math.max(maxBounce, y - 0.025)
    }
    expect(landed).toBe(true)
    // A small bounce, not a rubber ball.
    expect(maxBounce).toBeLessThan(0.05)
    expect(w.bodies[0].p[1]).toBeCloseTo(0.025, 3)
    expect(w.bodies[0].asleep).toBe(true)
  })

  it('twelve charms dropped one after another stack in the cup, resting on each other without overlapping', () => {
    const rand = rng(3)
    const w: World = { box: cup, bodies: [] }
    for (let k = 0; k < 12; k++) {
      w.bodies.push(body([(rand() - 0.5) * 0.1, 0.45, (rand() - 0.5) * 0.1], 0.085, 0.028))
      for (let t = 0; t < 0.15; t += 1 / 60) stepWorld(w, 1 / 60)
    }
    settle(w)
    expect(w.bodies.every((b) => b.asleep)).toBe(true)
    expect(worstOverlap(w)).toBeLessThan(0.08)
    for (const b of w.bodies) {
      // Inside the cup, on or above its floor.
      expect(b.p[1]).toBeGreaterThanOrEqual(cup.floorY + b.ry - 1e-6)
      expect(Math.hypot(b.p[0], b.p[2])).toBeLessThanOrEqual(cupRadiusAt(cup, b.p[1]) - b.rx + 1e-6)
    }
    // Stacked: some rest well above the floor, none float (each lowest charm sits on the floor or on another).
    const ys = w.bodies.map((b) => b.p[1]).sort((a, b) => a - b)
    expect(ys[ys.length - 1]).toBeGreaterThan(0.08)
    for (const b of w.bodies) {
      if (b.p[1] - b.ry < 0.005) continue
      const support = w.bodies.some(
        (o) => o !== b && o.p[1] < b.p[1] && Math.hypot((o.p[0] - b.p[0]) / (o.rx + b.rx), (o.p[1] - b.p[1]) / (o.ry + b.ry), (o.p[2] - b.p[2]) / (o.rx + b.rx)) < 1.08,
      )
      expect(support).toBe(true)
    }
  })

  it('a heap in the globe settles packed at the bottom, and sinks when charms are taken out', () => {
    const rand = rng(9)
    const w: World = { box: globe, bodies: [] }
    for (let k = 0; k < 24; k++) w.bodies.push(body([(rand() - 0.5) * 0.4, 1 + (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4], 0.07, 0.025))
    settle(w, 10)
    const mean = (bs = w.bodies.filter((b) => !b.gone)) => bs.reduce((s, b) => s + b.p[1], 0) / bs.length
    // Packed low: the heap's middle is well below the globe's centre.
    expect(mean()).toBeLessThan(globe.y - 0.15)
    expect(worstOverlap(w)).toBeLessThan(0.1)
    const top = Math.max(...w.bodies.map((b) => b.p[1]))
    // Take out the six lowest (out through the bottom), and the rest fall to fill in.
    const lowest = [...w.bodies].sort((a, b) => a.p[1] - b.p[1]).slice(0, 6)
    for (const b of lowest) b.gone = true
    wakeAll(w)
    settle(w, 10)
    expect(Math.max(...w.bodies.filter((b) => !b.gone).map((b) => b.p[1]))).toBeLessThan(top - 0.01)
  })

  it('a charm flies free from outside the cup until it comes in over the lip', () => {
    const from: [number, number, number] = [0, 0.32, -0.4]
    const w: World = { box: cup, bodies: [body(from, 0.08, 0.03, aimAt(from, [0, 0.1, 0], 0.5))] }
    let worstJump = 0
    let last = w.bodies[0].p.slice()
    for (let t = 0; t < 2; t += 1 / 60) {
      stepWorld(w, 1 / 60)
      const p = w.bodies[0].p
      worstJump = Math.max(worstJump, Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]))
      last = p.slice()
    }
    // No teleport into the cup: steady steps all the way, and it ends inside.
    expect(worstJump).toBeLessThan(0.06)
    expect(w.bodies[0].entered).toBe(true)
    expect(Math.hypot(last[0], last[2])).toBeLessThan(cup.rFloor)
  })

  it('aims a charm from the chute so it lands where it should', () => {
    const from: [number, number, number] = [0, 0.3, -0.1]
    const to: [number, number, number] = [0.05, 0.05, 0.3]
    const w: World = { box: { ...cup, floorY: -5, topY: 5, rFloor: 10, rTop: 10 }, bodies: [body(from, 0.01, 0.01, aimAt(from, to))] }
    let best = Infinity
    for (let t = 0; t < 1.5; t += 1 / 240) {
      stepWorld(w, 1 / 240)
      const b = w.bodies[0]
      if (Math.abs(b.p[1] - to[1]) < 0.01) best = Math.min(best, Math.hypot(b.p[0] - to[0], b.p[2] - to[2]))
    }
    expect(best).toBeLessThan(0.02)
  })
})
