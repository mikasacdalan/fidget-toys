import { describe, expect, it } from 'vitest'
import {
  autoPlace,
  buildFromSaved,
  canAdvance,
  charmsLeft,
  createBuild,
  cupSummary,
  drizzleBlobs,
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
    expect(reduceBuild(b, { type: 'chooseMaterial', material: 'glossy' })).toBe(b)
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
  it('drops three charms per turn, from any mix of dispensers', () => {
    const b = run(createBuild(), { type: 'dispense', kind: 'star' }, { type: 'dispense', kind: 'pearl' }, { type: 'dispense', kind: 'star' })
    expect(b.cup).toHaveLength(9)
    expect(cupSummary(b.cup)).toBe('6 stars · 3 pearls')
  })

  it('stops at a full cup', () => {
    let b = createBuild()
    for (let k = 0; k < 10; k++) b = reduceBuild(b, { type: 'dispense', kind: 'heart' })
    expect(b.cup).toHaveLength(MAX_CHARMS)
  })

  it('summarises singular and empty cups', () => {
    expect(cupSummary([])).toBe('')
    expect(cupSummary(['fruit'])).toBe('1 fruit slice')
  })
})

describe('toppings', () => {
  const atToppings = () =>
    run(createBuild(3), { type: 'dispense', kind: 'star' }, { type: 'dispense', kind: 'heart' }, { type: 'next' }, { type: 'chooseMaterial', material: 'glossy' }, { type: 'next' })

  it('drops charms one by one in cup order, inside the top', () => {
    let b = atToppings()
    b = run(b, { type: 'dropCharm', x: 0.2, z: 0.1 }, { type: 'dropCharm', x: 9, z: 0 })
    expect(b.placed.map((p) => p.kind)).toEqual(['star', 'star'])
    expect(b.placed[0]).toMatchObject({ x: 0.2, z: 0.1 })
    expect(Math.hypot(b.placed[1].x, b.placed[1].z)).toBeCloseTo(TOP_R, 6)
    expect(charmsLeft(b)).toEqual(['star', 'heart', 'heart', 'heart'])
  })

  it('places the rest by itself when done, spread out and inside the top', () => {
    const b = run(atToppings(), { type: 'dropCharm', x: 0, z: 0 }, { type: 'next' })
    expect(b.placed).toHaveLength(6)
    for (const p of b.placed) expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(TOP_R)
    for (let i = 0; i < b.placed.length; i++)
      for (let j = i + 1; j < b.placed.length; j++) expect(Math.hypot(b.placed[i].x - b.placed[j].x, b.placed[i].z - b.placed[j].z)).toBeGreaterThan(0.25)
  })

  it('auto placement is the same for the same seed', () => {
    expect(autoPlace(atToppings())).toEqual(autoPlace(atToppings()))
  })

  it('caps glitter shakes and drizzles', () => {
    let b = atToppings()
    for (let k = 0; k < 30; k++) b = run(b, { type: 'sprinkle', x: 0, z: 0, seed: k }, { type: 'drizzle', x: 0, z: 0, seed: k })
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

  it('a drizzle runs through where it was poured', () => {
    const blobs = drizzleBlobs([{ x: 0.3, z: -0.2, seed: 2 }])
    const cx = blobs.reduce((s, b) => s + b.x, 0) / blobs.length
    const cz = blobs.reduce((s, b) => s + b.z, 0) / blobs.length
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

describe('saved slime', () => {
  it('round-trips a finished slime back onto the play step', () => {
    const b = run(
      createBuild(4),
      { type: 'dispense', kind: 'pearl' },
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
    expect(parseSavedSlime({ material: 'glossy', placed: [{ kind: 'skull', x: 0, z: 0, rot: 0 }], sprinkles: [], drizzles: [], seed: 1 })).toBeNull()
    expect(parseSavedSlime({ material: 'glossy', placed: [], sprinkles: [{ x: 'a' }], drizzles: [], seed: 1 })).toBeNull()
  })
})

describe('slime hint', () => {
  it('follows the step and fades once the step is used', () => {
    let b = createBuild()
    expect(slimeHint(b, false)).toEqual({ text: 'turn a knob for charms', visible: true })
    b = reduceBuild(b, { type: 'dispense', kind: 'star' })
    expect(slimeHint(b, false).visible).toBe(false)
    b = reduceBuild(b, { type: 'next' })
    expect(slimeHint(b, false)).toEqual({ text: 'choose a base', visible: true })
    b = run(b, { type: 'chooseMaterial', material: 'glossy' }, { type: 'next' })
    expect(slimeHint(b, false)).toEqual({ text: 'tap the slime to add toppings', visible: true })
    b = run(b, { type: 'next' })
    expect(slimeHint(b, false)).toEqual({ text: 'press and pull', visible: true })
    expect(slimeHint(b, true).visible).toBe(false)
  })
})
