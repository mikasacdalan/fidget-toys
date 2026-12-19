import { describe, expect, it } from 'vitest'
import {
  autoPlace,
  buildFromSaved,
  canAdvance,
  charmsLeft,
  createBuild,
  cupFull,
  DISPENSE_COUNT,
  DRIZZLE_STEP,
  drizzleLeft,
  justFilled,
  legacyDrizzle,
  MAX_DRIZZLE_LEN,
  pathLength,
  POUR_RATE,
  pourStep,
  resamplePath,
  startPour,
  trimPath,
  glitterFlakes,
  MAX_CHARMS,
  MAX_DRIZZLES,
  MAX_SPRINKLES,
  parseSavedSlime,
  reduceBuild,
  rideOn,
  saveOf,
  slimeHint,
  TOP_R,
  type Build,
  type BuildAction,
} from './diySlime'

const run = (b: Build, ...actions: BuildAction[]) => actions.reduce(reduceBuild, b)

describe('build steps', () => {
  it('starts on charms with an empty cup and cannot advance yet', () => {
    const b = createBuild()
    expect(b.step).toBe('charms')
    expect(b.cup).toEqual([])
    expect(canAdvance(b)).toBe(false)
    expect(reduceBuild(b, { type: 'next' })).toBe(b)
  })

  it('walks charms → material → toppings → play', () => {
    let b = run(createBuild(), { type: 'dispense', kind: 'star' })
    expect(canAdvance(b)).toBe(true)
    b = run(b, { type: 'next' })
    expect(b.step).toBe('material')
    expect(canAdvance(b)).toBe(false)
    b = run(b, { type: 'chooseMaterial', material: 'butter' }, { type: 'next' })
    expect(b.step).toBe('toppings')
    b = run(b, { type: 'next' })
    expect(b.step).toBe('play')
    expect(canAdvance(b)).toBe(false)
    expect(reduceBuild(b, { type: 'next' })).toBe(b)
  })

  it('ignores actions meant for other steps', () => {
    const b = createBuild()
    expect(reduceBuild(b, { type: 'chooseMaterial', material: 'clear' })).toBe(b)
    expect(reduceBuild(b, { type: 'sprinkle', x: 0, z: 0, seed: 1 })).toBe(b)
    expect(reduceBuild(b, { type: 'dropCharm', x: 0, z: 0 })).toBe(b)
    const m = run(b, { type: 'dispense', kind: 'heart' }, { type: 'next' })
    expect(reduceBuild(m, { type: 'dispense', kind: 'star' })).toBe(m)
  })

  it('start over returns to an empty first step', () => {
    const b = run(createBuild(), { type: 'dispense', kind: 'star' }, { type: 'next' }, { type: 'restart', seed: 9 })
    expect(b).toEqual(createBuild(9))
  })
})

describe('charm collection', () => {
  it('drops two charms per turn, from any mix of dispensers', () => {
    const b = run(createBuild(), { type: 'dispense', kind: 'star' }, { type: 'dispense', kind: 'bead' }, { type: 'dispense', kind: 'star' })
    expect(DISPENSE_COUNT).toBe(2)
    expect(b.cup).toEqual(['star', 'star', 'bead', 'bead', 'star', 'star'])
  })

  it('holds twelve at most: a turn at a full cup does nothing', () => {
    let b = createBuild()
    for (let k = 0; k < 10; k++) b = reduceBuild(b, { type: 'dispense', kind: 'heart' })
    expect(MAX_CHARMS).toBe(12)
    expect(b.cup).toHaveLength(MAX_CHARMS)
    expect(cupFull(b)).toBe(true)
    expect(reduceBuild(b, { type: 'dispense', kind: 'star' })).toBe(b)
  })

  it('signals the move on to the material exactly when the cup fills', () => {
    let b = createBuild()
    const fills: number[] = []
    for (let k = 0; k < 8; k++) {
      const next = reduceBuild(b, { type: 'dispense', kind: 'star' })
      if (justFilled(b, next)) fills.push(k)
      b = next
    }
    // The sixth turn (two at a time) fills it, and only that one counts.
    expect(fills).toEqual([5])
    // Moving on early, with fewer, still works.
    const early = run(createBuild(), { type: 'dispense', kind: 'bead' }, { type: 'next' })
    expect(early.step).toBe('material')
    expect(justFilled(b, reduceBuild(b, { type: 'next' }))).toBe(false)
  })
})

describe('toppings', () => {
  const atToppings = () =>
    run(createBuild(3), { type: 'dispense', kind: 'star' }, { type: 'dispense', kind: 'heart' }, { type: 'next' }, { type: 'chooseMaterial', material: 'clear' }, { type: 'next' })

  it('drops charms one by one in cup order, inside the top', () => {
    let b = atToppings()
    b = run(b, { type: 'dropCharm', x: 0.2, z: 0.1 }, { type: 'dropCharm', x: 9, z: 0 })
    expect(b.placed.map((p) => p.kind)).toEqual(['star', 'star'])
    expect(b.placed[0]).toMatchObject({ x: 0.2, z: 0.1 })
    expect(Math.hypot(b.placed[1].x, b.placed[1].z)).toBeCloseTo(TOP_R, 6)
    expect(charmsLeft(b)).toEqual(['heart', 'heart'])
  })

  it('places the rest by itself when done, spread out and inside the top', () => {
    const b = run(atToppings(), { type: 'dropCharm', x: 0, z: 0 }, { type: 'next' })
    expect(b.placed).toHaveLength(4)
    for (const p of b.placed) expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(TOP_R)
    for (let i = 0; i < b.placed.length; i++)
      for (let j = i + 1; j < b.placed.length; j++) expect(Math.hypot(b.placed[i].x - b.placed[j].x, b.placed[i].z - b.placed[j].z)).toBeGreaterThan(0.25)
  })

  it('auto placement is the same for the same seed', () => {
    expect(autoPlace(atToppings())).toEqual(autoPlace(atToppings()))
  })

  it('caps glitter shakes and drizzles', () => {
    let b = atToppings()
    const stroke = (k: number) => Array.from({ length: 10 }, (_, i) => [(i - 5) * 0.03, k * 0.05]).flat()
    for (let k = 0; k < 30; k++) b = run(b, { type: 'sprinkle', x: 0, z: 0, seed: k }, { type: 'drizzle', pts: stroke(k) })
    expect(b.sprinkles).toHaveLength(MAX_SPRINKLES)
    expect(b.drizzles).toHaveLength(MAX_DRIZZLES)
  })
})

describe('placement on the slime', () => {
  it('glitter scatters round the shake, stays on the top, and is repeatable', () => {
    const flakes = glitterFlakes([{ x: 1.4, z: 0, seed: 5 }])
    expect(flakes.length).toBeGreaterThan(20)
    for (const f of flakes) expect(Math.hypot(f.x, f.z)).toBeLessThanOrEqual(TOP_R + 0.15 + 1e-9)
    const mean = flakes.reduce((s, f) => s + f.x, 0) / flakes.length
    expect(mean).toBeGreaterThan(0.9)
    expect(glitterFlakes([{ x: 1.4, z: 0, seed: 5 }])).toEqual(flakes)
  })

  it('an old saved drizzle becomes a stream through where it was poured', () => {
    const pts = legacyDrizzle({ x: 0.3, z: -0.2, seed: 2 })
    const n = pts.length / 2
    const cx = pts.filter((_, i) => i % 2 === 0).reduce((s, v) => s + v, 0) / n
    const cz = pts.filter((_, i) => i % 2 === 1).reduce((s, v) => s + v, 0) / n
    expect(Math.hypot(cx - 0.3, cz + 0.2)).toBeLessThan(0.2)
  })

  it('rides the heightfield: height and tilt follow the surface', () => {
    const flat = rideOn(() => 0.8, 0.3, 0.3)
    expect(flat).toEqual({ y: 0.8, nx: -0, ny: 1, nz: -0 })
    // A dent at the origin: a thing on its east slope sits lower and tips toward the dent.
    const dent = (x: number, z: number) => 0.8 - 0.3 * Math.exp(-(x * x + z * z) / 0.1)
    const r = rideOn(dent, 0.2, 0)
    expect(r.y).toBeLessThan(0.8)
    expect(r.nx).toBeLessThan(0)
    expect(Math.abs(r.nz)).toBeLessThan(1e-9)
    expect(Math.hypot(r.nx, r.ny, r.nz)).toBeCloseTo(1, 9)
  })
})

describe('drizzle: one continuous stream', () => {
  it('follows the pointer, a point every step along the way', () => {
    const p = startPour(0, 0)
    const added = pourStep(p, 0.5, 0, 1 / 60, MAX_DRIZZLE_LEN)
    expect(added).toBeCloseTo(0.5, 1)
    for (let k = 2; k < p.pts.length; k += 2) expect(Math.hypot(p.pts[k] - p.pts[k - 2], p.pts[k + 1] - p.pts[k - 1])).toBeCloseTo(DRIZZLE_STEP, 6)
    expect(p.pts[p.pts.length - 2]).toBeGreaterThan(0.5 - DRIZZLE_STEP)
  })

  it('held still, keeps pouring round the pointer: longer the longer it is held', () => {
    const p = startPour(0.2, 0.2)
    let len = 0
    for (let k = 0; k < 60; k++) len += pourStep(p, 0.2, 0.2, 1 / 60, MAX_DRIZZLE_LEN)
    expect(len).toBeGreaterThan(POUR_RATE * 0.8)
    expect(len).toBeLessThan(POUR_RATE * 1.4)
    const after1s = len
    for (let k = 0; k < 60; k++) len += pourStep(p, 0.2, 0.2, 1 / 60, MAX_DRIZZLE_LEN)
    expect(len).toBeGreaterThan(after1s * 1.7)
    // It stays a small coil round the spot.
    for (let k = 0; k < p.pts.length; k += 2) expect(Math.hypot(p.pts[k] - 0.2, p.pts[k + 1] - 0.2)).toBeLessThan(0.15)
  })

  it('stops at the allowance, and stays on the top', () => {
    const p = startPour(0, 0)
    let len = 0
    for (let k = 0; k < 600; k++) len += pourStep(p, Math.cos(k / 20) * 3, Math.sin(k / 20) * 3, 1 / 60, MAX_DRIZZLE_LEN - len)
    expect(len).toBeLessThanOrEqual(MAX_DRIZZLE_LEN + 1e-6)
    expect(pathLength(p.pts)).toBeCloseTo(len, 6)
    for (let k = 0; k < p.pts.length; k += 2) expect(Math.hypot(p.pts[k], p.pts[k + 1])).toBeLessThanOrEqual(TOP_R + 1e-9)
  })

  it('caps the total length over every stream', () => {
    const long = Array.from({ length: 400 }, (_, i) => [Math.cos(i / 9) * (0.3 + i / 800), Math.sin(i / 9) * (0.3 + i / 800)]).flat()
    let b = run(createBuild(3), { type: 'dispense', kind: 'star' }, { type: 'next' }, { type: 'chooseMaterial', material: 'clear' }, { type: 'next' })
    b = run(b, { type: 'drizzle', pts: long }, { type: 'drizzle', pts: long })
    const total = b.drizzles.reduce((s, d) => s + pathLength(d), 0)
    expect(total).toBeLessThanOrEqual(MAX_DRIZZLE_LEN + 1e-6)
    expect(drizzleLeft(b)).toBeCloseTo(MAX_DRIZZLE_LEN - total, 6)
    expect(trimPath(long, 1).length).toBeLessThan(long.length)
    expect(pathLength(trimPath(long, 1))).toBeLessThanOrEqual(1)
  })

  it('draws as a smooth curve sampled evenly, through its ends', () => {
    // A right-angle corner: the curve rounds it and keeps even spacing.
    const corner = [0, 0, 0.3, 0, 0.3, 0.3]
    const s = resamplePath(corner, 0.02)
    for (let k = 2; k < s.length - 2; k += 2) expect(Math.hypot(s[k] - s[k - 2], s[k + 1] - s[k - 1])).toBeCloseTo(0.02, 2)
    expect(s.slice(0, 2)).toEqual([0, 0])
    expect(Math.hypot(s[s.length - 2] - 0.3, s[s.length - 1] - 0.3)).toBeLessThan(1e-9)
    // Never quite through the corner point itself: it is rounded.
    const nearest = Math.min(...Array.from({ length: s.length / 2 }, (_, k) => Math.hypot(s[k * 2] - 0.3, s[k * 2 + 1])))
    expect(nearest).toBeGreaterThan(0.005)
  })
})

describe('saved slime', () => {
  it('round-trips a finished slime back onto the play step', () => {
    const b = run(
      createBuild(4),
      { type: 'dispense', kind: 'bead' },
      { type: 'next' },
      { type: 'chooseMaterial', material: 'crunchy' },
      { type: 'next' },
      { type: 'sprinkle', x: 0, z: 0, seed: 8 },
      { type: 'next' },
    )
    const saved = parseSavedSlime(JSON.parse(JSON.stringify(saveOf(b))))
    expect(saved).not.toBeNull()
    expect(buildFromSaved(saved!)).toEqual(b)
  })

  it('rejects anything malformed', () => {
    expect(parseSavedSlime(null)).toBeNull()
    expect(parseSavedSlime({ material: 'lava', placed: [], sprinkles: [], drizzles: [], seed: 1 })).toBeNull()
    expect(parseSavedSlime({ material: 'clear', placed: [{ kind: 'skull', x: 0, z: 0, rot: 0 }], sprinkles: [], drizzles: [], seed: 1 })).toBeNull()
    expect(parseSavedSlime({ material: 'clear', placed: [], sprinkles: [{ x: 'a' }], drizzles: [], seed: 1 })).toBeNull()
    expect(parseSavedSlime({ material: 'clear', placed: [], sprinkles: [], drizzles: [[0, 'a']], seed: 1 })).toBeNull()
  })

  it('reads older saves: glossy is now clear, and old drizzles come back as streams', () => {
    const s = parseSavedSlime({ material: 'glossy', placed: [], sprinkles: [], drizzles: [{ x: 0, z: 0, seed: 3 }], seed: 1 })
    expect(s?.material).toBe('clear')
    expect(s?.drizzles).toHaveLength(1)
    expect(s!.drizzles[0].length).toBeGreaterThan(20)
  })

  it('reads older saves: pearls are now beads', () => {
    const s = parseSavedSlime({ material: 'clear', placed: [{ kind: 'pearl', x: 0.1, z: 0, rot: 1 }, { kind: 'star', x: 0, z: 0.2, rot: 0 }], sprinkles: [], drizzles: [], seed: 1 })
    expect(s?.placed.map((p) => p.kind)).toEqual(['bead', 'star'])
  })
})

describe('slime hint', () => {
  it('follows the step and fades once the step is used', () => {
    let b = createBuild()
    expect(slimeHint(b, false)).toEqual({ text: '', visible: false })
    b = reduceBuild(b, { type: 'dispense', kind: 'star' })
    expect(slimeHint(b, false).visible).toBe(false)
    b = reduceBuild(b, { type: 'next' })
    expect(slimeHint(b, false)).toEqual({ text: 'pick a base', visible: true })
    b = run(b, { type: 'chooseMaterial', material: 'clear' }, { type: 'next' })
    expect(slimeHint(b, false)).toEqual({ text: 'tap or hold to add', visible: true })
    b = run(b, { type: 'next' })
    expect(slimeHint(b, false)).toEqual({ text: 'press and pull', visible: true })
    expect(slimeHint(b, true).visible).toBe(false)
  })
})

describe('going back a step', () => {
  it('goes back to an earlier step only, keeping what was made', () => {
    let b = createBuild(3)
    b = reduceBuild(b, { type: 'dispense', kind: 'star' })
    b = reduceBuild(b, { type: 'next' })
    b = reduceBuild(b, { type: 'chooseMaterial', material: 'clear' })
    b = reduceBuild(b, { type: 'next' })
    b = reduceBuild(b, { type: 'sprinkle', x: 0, z: 0, seed: 1 })
    expect(b.step).toBe('toppings')
    // Not forward, not to the same step.
    expect(reduceBuild(b, { type: 'goto', step: 'play' })).toBe(b)
    expect(reduceBuild(b, { type: 'goto', step: 'toppings' })).toBe(b)
    const back = reduceBuild(b, { type: 'goto', step: 'charms' })
    expect(back.step).toBe('charms')
    expect(back.cup).toEqual(b.cup)
    expect(back.material).toBe('clear')
    expect(back.sprinkles).toEqual(b.sprinkles)
    // More charms can be added, and the way on is as before.
    const more = reduceBuild(back, { type: 'dispense', kind: 'heart' })
    expect(more.cup.length).toBe(b.cup.length + 2)
    expect(reduceBuild(reduceBuild(more, { type: 'next' }), { type: 'next' }).step).toBe('toppings')
  })
})
