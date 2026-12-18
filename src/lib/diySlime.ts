import { SLIME_TEXTURES, type SlimeTexture } from './slimeTextures'

/*
  Build your own slime, as plain data and pure steps, so the 3D scene and the footer UI only read
  it and send actions. Four steps: pick charms from the dispensers, choose a base, add toppings,
  then play.
*/

export const STEPS = ['charms', 'material', 'toppings', 'play'] as const
export type Step = (typeof STEPS)[number]

export const CHARM_KINDS = ['star', 'heart', 'fruit', 'pearl'] as const
export type CharmKind = (typeof CHARM_KINDS)[number]

/** Muted, candy-like resin charms. */
export const CHARM_META: Record<CharmKind, { label: string; one: string; many: string; color: string }> = {
  star: { label: 'Stars', one: 'star', many: 'stars', color: '#e3c98a' },
  heart: { label: 'Hearts', one: 'heart', many: 'hearts', color: '#d69ea6' },
  fruit: { label: 'Fruit slices', one: 'fruit slice', many: 'fruit slices', color: '#e2a877' },
  pearl: { label: 'Pearls', one: 'pearl', many: 'pearls', color: '#efe9df' },
}

export const MATERIALS = SLIME_TEXTURES
export type Material = SlimeTexture

/** One turn of a dispenser knob drops this many charms. */
export const DISPENSE_COUNT = 3
/** The cup holds at most this many charms in all. */
export const MAX_CHARMS = 12
/** At most this many shakes of glitter and drizzles of syrup. */
export const MAX_SPRINKLES = 14
export const MAX_DRIZZLES = 2
/** Flakes per shake of glitter, and blobs per drizzle. */
export const FLAKES_PER_SPRINKLE = 64
export const BLOBS_PER_DRIZZLE = 110

export type Spot = { x: number; z: number; seed: number }
export type Placed = { kind: CharmKind; x: number; z: number; rot: number }

export type Build = {
  step: Step
  /** Charms collected, in the order they dropped into the cups. */
  cup: CharmKind[]
  material: Material | null
  /** Charms set on the slime so far: always the first `placed.length` of the cup. */
  placed: Placed[]
  sprinkles: Spot[]
  drizzles: Spot[]
  /** Seeds the scatter of auto-placed charms, so a saved slime looks the same next visit. */
  seed: number
}

export type BuildAction =
  | { type: 'dispense'; kind: CharmKind }
  | { type: 'chooseMaterial'; material: Material }
  | { type: 'next' }
  | { type: 'dropCharm'; x: number; z: number }
  | { type: 'sprinkle'; x: number; z: number; seed: number }
  | { type: 'drizzle'; x: number; z: number; seed: number }
  | { type: 'restart'; seed: number }

/** Where toppings may land: inside this radius of the tub's centre (the jelly, less a margin). */
export const TOP_R = 1.45

export function createBuild(seed = 1): Build {
  return { step: 'charms', cup: [], material: null, placed: [], sprinkles: [], drizzles: [], seed }
}

/** Small, fast, seeded PRNG (mulberry32): the same seed gives the same scatter. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Pulls a point back inside a disc of radius r. */
export function clampToDisc(x: number, z: number, r: number): [number, number] {
  const d = Math.hypot(x, z)
  return d <= r ? [x, z] : [(x * r) / d, (z * r) / d]
}

/** How many charms a turn of a knob drops now: three, or what still fits in the cup. */
export function dispenseCount(b: Build): number {
  return Math.max(0, Math.min(DISPENSE_COUNT, MAX_CHARMS - b.cup.length))
}

export function canAdvance(b: Build): boolean {
  switch (b.step) {
    case 'charms':
      return b.cup.length > 0
    case 'material':
      return b.material !== null
    case 'toppings':
      return true
    case 'play':
      return false
  }
}

/** Charms still in the cup, waiting to go on the slime. */
export function charmsLeft(b: Build): CharmKind[] {
  return b.cup.slice(b.placed.length)
}

/**
 * Spots for charms not yet placed by hand: spread over the top, kept clear of each other and of
 * the charms already there, the same every time for the same seed.
 */
export function autoPlace(b: Build): Placed[] {
  const rand = rng(b.seed * 7919 + b.placed.length)
  const out: Placed[] = []
  const taken = b.placed.map((p) => [p.x, p.z])
  for (const kind of charmsLeft(b)) {
    let best: [number, number] = [0, 0]
    let bestGap = -1
    // Best of a few tries: the candidate farthest from everything already placed.
    for (let k = 0; k < 14; k++) {
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(rand()) * (TOP_R - 0.2)
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const gap = taken.reduce((g, [tx, tz]) => Math.min(g, Math.hypot(x - tx, z - tz)), Infinity)
      if (gap > bestGap) {
        bestGap = gap
        best = [x, z]
      }
    }
    taken.push(best)
    out.push({ kind, x: best[0], z: best[1], rot: rand() * Math.PI * 2 })
  }
  return out
}

export function reduceBuild(b: Build, a: BuildAction): Build {
  switch (a.type) {
    case 'dispense': {
      if (b.step !== 'charms') return b
      const n = dispenseCount(b)
      return n === 0 ? b : { ...b, cup: [...b.cup, ...Array<CharmKind>(n).fill(a.kind)] }
    }
    case 'chooseMaterial':
      return b.step === 'material' && b.material !== a.material ? { ...b, material: a.material } : b
    case 'next': {
      if (!canAdvance(b)) return b
      if (b.step === 'charms') return { ...b, step: 'material' }
      if (b.step === 'material') return { ...b, step: 'toppings' }
      // Done with toppings: any charms still in the cup go on by themselves.
      return { ...b, step: 'play', placed: [...b.placed, ...autoPlace(b)] }
    }
    case 'dropCharm': {
      const left = charmsLeft(b)
      if (b.step !== 'toppings' || left.length === 0) return b
      const [x, z] = clampToDisc(a.x, a.z, TOP_R)
      const rot = rng(b.seed + b.placed.length * 31)() * Math.PI * 2
      return { ...b, placed: [...b.placed, { kind: left[0], x, z, rot }] }
    }
    case 'sprinkle': {
      if (b.step !== 'toppings' || b.sprinkles.length >= MAX_SPRINKLES) return b
      const [x, z] = clampToDisc(a.x, a.z, TOP_R)
      return { ...b, sprinkles: [...b.sprinkles, { x, z, seed: a.seed }] }
    }
    case 'drizzle': {
      if (b.step !== 'toppings' || b.drizzles.length >= MAX_DRIZZLES) return b
      const [x, z] = clampToDisc(a.x, a.z, TOP_R)
      return { ...b, drizzles: [...b.drizzles, { x, z, seed: a.seed }] }
    }
    case 'restart':
      return createBuild(a.seed)
  }
}

export type Flake = { x: number; z: number; rot: number; size: number; tone: number }

/** Glitter flakes for every shake: a soft cloud round where the tube was shaken, kept on the top. */
export function glitterFlakes(sprinkles: readonly Spot[]): Flake[] {
  const out: Flake[] = []
  for (const s of sprinkles) {
    const rand = rng(s.seed)
    for (let k = 0; k < FLAKES_PER_SPRINKLE; k++) {
      // Roughly Gaussian scatter (sum of uniforms), wider than a fingertip.
      const gx = (rand() + rand() + rand() - 1.5) * 0.38
      const gz = (rand() + rand() + rand() - 1.5) * 0.38
      const [x, z] = clampToDisc(s.x + gx, s.z + gz, TOP_R + 0.15)
      out.push({ x, z, rot: rand() * Math.PI * 2, size: 0.013 + rand() * 0.011, tone: rand() })
    }
  }
  return out
}

export type Blob = { x: number; z: number; r: number }

/** A drizzle: a loose zigzag of syrup blobs across the top, through where it was poured. */
export function drizzleBlobs(drizzles: readonly Spot[]): Blob[] {
  const out: Blob[] = []
  for (const d of drizzles) {
    const rand = rng(d.seed)
    const angle = rand() * Math.PI
    const ux = Math.cos(angle)
    const uz = Math.sin(angle)
    const len = 1.5
    for (let k = 0; k < BLOBS_PER_DRIZZLE; k++) {
      const t = k / (BLOBS_PER_DRIZZLE - 1) - 0.5
      // Three back-and-forth swings along the line, as a hand drizzles from a bottle.
      const side = Math.sin(t * Math.PI * 6 + 0.4 * Math.sin(t * 9 + d.seed)) * (0.22 + 0.08 * Math.sin(t * 5 + d.seed * 0.7))
      const [x, z] = clampToDisc(d.x + ux * t * len - uz * side, d.z + uz * t * len + ux * side, TOP_R + 0.1)
      // Close enough to run together into one soft line, thicker and thinner as the pour wavers.
      out.push({ x, z, r: 0.047 + 0.01 * Math.sin(k * 0.37 + d.seed) })
    }
  }
  return out
}

/**
 * How a small thing rides the slime at (x, z): its height on the surface, and the surface normal
 * from the slope there. `height` is the jelly's current surface height function.
 */
export function rideOn(height: (x: number, z: number) => number, x: number, z: number, eps = 0.03): { y: number; nx: number; ny: number; nz: number } {
  const y = height(x, z)
  const dx = (height(x + eps, z) - height(x - eps, z)) / (2 * eps)
  const dz = (height(x, z + eps) - height(x, z - eps)) / (2 * eps)
  const l = Math.hypot(dx, 1, dz)
  return { y, nx: -dx / l, ny: 1 / l, nz: -dz / l }
}

/** The cup's contents in words, e.g. "3 stars · 6 pearls"; empty when nothing is collected. */
export function cupSummary(cup: readonly CharmKind[]): string {
  return CHARM_KINDS.map((k) => [k, cup.filter((c) => c === k).length] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${n === 1 ? CHARM_META[k].one : CHARM_META[k].many}`)
    .join(' · ')
}

// ----- saving the last finished slime -----

export type SavedSlime = Pick<Build, 'material' | 'placed' | 'sprinkles' | 'drizzles' | 'seed'>

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isSpot = (v: unknown): v is Spot => {
  const s = v as Spot
  return !!s && isNum(s.x) && isNum(s.z) && isNum(s.seed)
}

/** Checks a saved slime from storage; anything off gives null. */
export function parseSavedSlime(v: unknown): SavedSlime | null {
  const s = v as Record<string, unknown> | null
  if (!s || typeof s !== 'object') return null
  if (!(MATERIALS as readonly unknown[]).includes(s.material)) return null
  const { placed, sprinkles, drizzles } = s
  if (!Array.isArray(placed) || placed.length > MAX_CHARMS) return null
  if (!Array.isArray(sprinkles) || sprinkles.length > MAX_SPRINKLES || !sprinkles.every(isSpot)) return null
  if (!Array.isArray(drizzles) || drizzles.length > MAX_DRIZZLES || !drizzles.every(isSpot)) return null
  const okPlaced = placed.every((p: Placed) => !!p && (CHARM_KINDS as readonly unknown[]).includes(p.kind) && isNum(p.x) && isNum(p.z) && isNum(p.rot))
  if (!okPlaced || !isNum(s.seed)) return null
  return {
    material: s.material as Material,
    placed: placed as Placed[],
    sprinkles: sprinkles as Spot[],
    drizzles: drizzles as Spot[],
    seed: s.seed,
  }
}

export function saveOf(b: Build): SavedSlime {
  return { material: b.material, placed: b.placed, sprinkles: b.sprinkles, drizzles: b.drizzles, seed: b.seed }
}

/** A finished slime, back on the play step. */
export function buildFromSaved(s: SavedSlime): Build {
  return { step: 'play', cup: s.placed.map((p) => p.kind), material: s.material, placed: s.placed, sprinkles: s.sprinkles, drizzles: s.drizzles, seed: s.seed }
}

const STEP_HINT: Record<Step, string> = {
  charms: 'turn a knob for charms',
  material: 'choose a base',
  toppings: 'tap the slime to add toppings',
  play: 'press and pull',
}

/**
 * The quiet hint under the slime for its current step. Each build step's hint fades once that
 * step has been used; the play hint fades after the first press and stays gone (playSeen).
 */
export function slimeHint(b: Build, playSeen: boolean): { text: string; visible: boolean } {
  const used = {
    charms: b.cup.length > 0,
    material: b.material !== null,
    toppings: b.placed.length + b.sprinkles.length + b.drizzles.length > 0,
    play: playSeen,
  }[b.step]
  return { text: STEP_HINT[b.step], visible: !used }
}
