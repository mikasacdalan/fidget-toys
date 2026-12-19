import { parseTexture, SLIME_TEXTURES, type SlimeTexture } from './slimeTextures'

/*
  Build your own slime, as plain data and pure steps, so the 3D scene and the footer UI only read
  it and send actions. Four steps: pick charms from the dispensers, choose a base, add toppings,
  then play.
*/

export const STEPS = ['charms', 'material', 'toppings', 'play'] as const
export type Step = (typeof STEPS)[number]

export const CHARM_KINDS = ['star', 'heart', 'fruit', 'bead'] as const
export type CharmKind = (typeof CHARM_KINDS)[number]

/** Muted, candy-like resin charms. */
export const CHARM_META: Record<CharmKind, { label: string; one: string; many: string; color: string }> = {
  star: { label: 'Stars', one: 'star', many: 'stars', color: '#e3c98a' },
  heart: { label: 'Hearts', one: 'heart', many: 'hearts', color: '#d69ea6' },
  fruit: { label: 'Fruit slices', one: 'fruit slice', many: 'fruit slices', color: '#e2a877' },
  bead: { label: 'Beads', one: 'bead', many: 'beads', color: '#f1bccb' },
}

export const MATERIALS = SLIME_TEXTURES
export type Material = SlimeTexture

/** One turn of a dispenser knob drops this many charms. */
export const DISPENSE_COUNT = 2
/** The cups hold at most this many charms in all. */
export const MAX_CHARMS = 12
/**
 * Once the cups are full the build moves on to the material by itself: after the last charms have
 * dropped and settled (DISPENSE_SETTLE_MS), and a short beat more (AUTO_ADVANCE_MS).
 */
export const DISPENSE_SETTLE_MS = 450
export const AUTO_ADVANCE_MS = 400
/** At most this many shakes of glitter. */
export const MAX_SPRINKLES = 14
/** Flakes per shake of glitter. */
export const FLAKES_PER_SPRINKLE = 64

/*
  Drizzle: held down, syrup pours in one continuous stream that follows the pointer. Moving lays it
  along the path; holding still coils it round where the pointer rests, at a steady pour rate, so
  the longer it is held the more there is. Each pour is one stream, kept as a flat list of points
  [x0, z0, x1, z1, ...] spaced DRIZZLE_STEP apart.
*/
export type DrizzlePath = number[]
/** At most this many separate streams, and this much syrup in all (world units of stream). */
export const MAX_DRIZZLES = 4
export const MAX_DRIZZLE_LEN = 7
/** Spacing of a stream's points, how fast syrup pours while held still, and its coil's radius. */
export const DRIZZLE_STEP = 0.035
export const POUR_RATE = 1.1
export const COIL_R = 0.05
/** A press only starts coiling once it has been held this long. */
export const POUR_SETTLE_S = 0.15
/** Most points one stream can hold (the whole allowance poured as one). */
export const MAX_DRIZZLE_POINTS = Math.ceil(MAX_DRIZZLE_LEN / DRIZZLE_STEP) + 2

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
  drizzles: DrizzlePath[]
  /** Seeds the scatter of auto-placed charms, so a saved slime looks the same next visit. */
  seed: number
}

export type BuildAction =
  | { type: 'dispense'; kind: CharmKind }
  | { type: 'chooseMaterial'; material: Material }
  | { type: 'next' }
  /** Back to an earlier step, keeping everything made so far. */
  | { type: 'goto'; step: Step }
  | { type: 'dropCharm'; x: number; z: number }
  | { type: 'sprinkle'; x: number; z: number; seed: number }
  | { type: 'drizzle'; pts: DrizzlePath }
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

/** How many charms a turn of a knob drops now: two, or what still fits in the cups. */
export function dispenseCount(b: Build): number {
  return Math.max(0, Math.min(DISPENSE_COUNT, MAX_CHARMS - b.cup.length))
}

/** True once the cups hold all the charms they can. */
export function cupFull(b: Build): boolean {
  return b.cup.length >= MAX_CHARMS
}

/**
 * True when this change just filled the cups on the charms step, so the build should move on to
 * the material by itself after DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS.
 */
export function justFilled(prev: Build, next: Build): boolean {
  return next.step === 'charms' && cupFull(next) && !cupFull(prev)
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
    case 'goto':
      // Only back: what was made on the later steps stays, and comes back when they are reached again.
      return STEPS.indexOf(a.step) >= 0 && STEPS.indexOf(a.step) < STEPS.indexOf(b.step) ? { ...b, step: a.step } : b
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
      const pts = trimPath(a.pts, drizzleLeft(b))
      return pts.length < 4 ? b : { ...b, drizzles: [...b.drizzles, pts] }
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

/** Length of a stream along its points. */
export function pathLength(pts: readonly number[]): number {
  let len = 0
  for (let k = 2; k + 1 < pts.length; k += 2) len += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1])
  return len
}

/** Syrup still to pour: the allowance less every stream already on. */
export function drizzleLeft(b: Pick<Build, 'drizzles'>): number {
  return Math.max(0, MAX_DRIZZLE_LEN - b.drizzles.reduce((s, d) => s + pathLength(d), 0))
}

/** Below this much syrup left, the drizzle is used up. */
export const MIN_POUR = 0.1

/** True while another stream can still be poured. */
export function canDrizzle(b: Pick<Build, 'drizzles'>): boolean {
  return b.drizzles.length < MAX_DRIZZLES && drizzleLeft(b) >= MIN_POUR
}

/** A stream kept on the top and cut to at most `budget` long (points past it dropped). */
export function trimPath(pts: readonly number[], budget: number): DrizzlePath {
  const out: number[] = []
  let len = 0
  for (let k = 0; k + 1 < pts.length; k += 2) {
    if (!Number.isFinite(pts[k]) || !Number.isFinite(pts[k + 1])) break
    const [x, z] = clampToDisc(pts[k], pts[k + 1], TOP_R)
    if (out.length >= 2) {
      const step = Math.hypot(x - out[out.length - 2], z - out[out.length - 1])
      if (len + step > budget + 1e-9) break
      len += step
    }
    out.push(x, z)
    if (out.length >= MAX_DRIZZLE_POINTS * 2) break
  }
  return out
}

/** A stream being poured: its points so far, pour left over from the last frame, the coil's turn and where the pointer was. */
export type Pour = { pts: DrizzlePath; carry: number; phase: number; phase0: number; px: number; pz: number; age: number }

export function startPour(x: number, z: number): Pour {
  const [cx, cz] = clampToDisc(x, z, TOP_R)
  return { pts: [cx, cz], carry: 0, phase: 0, phase0: 0, px: cx, pz: cz, age: 0 }
}

/**
 * Pours for dt seconds with the pointer at (x, z), with at most `budget` of syrup left. Moving
 * lays the stream along the way the pointer went; held still, it coils round the pointer at
 * POUR_RATE. Returns how much stream was added.
 */
export function pourStep(p: Pour, x: number, z: number, dt: number, budget: number): number {
  const [tx, tz] = clampToDisc(x, z, TOP_R)
  let added = 0
  p.age += Math.max(0, dt)
  const room = () => budget - added >= DRIZZLE_STEP - 1e-9 && p.pts.length < MAX_DRIZZLE_POINTS * 2
  const push = (px: number, pz: number) => {
    const [cx, cz] = clampToDisc(px, pz, TOP_R)
    added += Math.hypot(cx - p.pts[p.pts.length - 2], cz - p.pts[p.pts.length - 1])
    p.pts.push(cx, cz)
  }
  const lx = p.pts[p.pts.length - 2]
  const lz = p.pts[p.pts.length - 1]
  const d = Math.hypot(tx - lx, tz - lz)
  if (Math.hypot(tx - p.px, tz - p.pz) >= DRIZZLE_STEP * 0.5 && d >= DRIZZLE_STEP) {
    // Following the pointer: points every step from the stream's end to it.
    p.px = tx
    p.pz = tz
    const n = Math.floor(d / DRIZZLE_STEP)
    for (let k = 1; k <= n && room(); k++) push(lx + ((tx - lx) * k * DRIZZLE_STEP) / d, lz + ((tz - lz) * k * DRIZZLE_STEP) / d)
    p.carry = 0
    p.phase = p.phase0 = Math.atan2(lz - tz, lx - tx)
    return added
  }
  // Held (nearly) still: the stream keeps coming and coils round where the pointer rests, the coil
  // widening a little with each turn as the syrup piles up. (Not in the first moment of a press,
  // so a quick drag does not start with a curl.)
  if (p.age < POUR_SETTLE_S) return 0
  p.carry += POUR_RATE * Math.max(0, dt)
  while (p.carry >= DRIZZLE_STEP && room()) {
    p.carry -= DRIZZLE_STEP
    const turns = (p.phase - p.phase0) / (Math.PI * 2)
    const r = COIL_R * Math.min(2.4, 1 + 0.35 * turns)
    p.phase += DRIZZLE_STEP / r
    push(tx + Math.cos(p.phase) * r, tz + Math.sin(p.phase) * r)
  }
  if (!room()) p.carry = 0
  return added
}

/**
 * A stream as a smooth curve: Catmull-Rom through its points, sampled every `step` along it. The
 * tube is drawn through these, so a stream never shows the corners of its raw points.
 */
export function resamplePath(pts: readonly number[], step: number): number[] {
  const n = Math.floor(pts.length / 2)
  if (n < 2) return pts.slice(0, n * 2)
  const at = (k: number) => {
    const c = Math.min(n - 1, Math.max(0, k))
    return [pts[c * 2], pts[c * 2 + 1]]
  }
  // Dense polyline along the spline first.
  const dense: number[] = []
  const SUB = 8
  for (let k = 0; k < n - 1; k++) {
    const [x0, z0] = at(k - 1)
    const [x1, z1] = at(k)
    const [x2, z2] = at(k + 1)
    const [x3, z3] = at(k + 2)
    for (let s = 0; s < SUB; s++) {
      const t = s / SUB
      const t2 = t * t
      const t3 = t2 * t
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      dense.push(cr(x0, x1, x2, x3), cr(z0, z1, z2, z3))
    }
  }
  dense.push(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1])
  // Then even spacing along it.
  const out = [dense[0], dense[1]]
  let carry = 0
  for (let k = 2; k < dense.length; k += 2) {
    const ax = dense[k - 2]
    const az = dense[k - 1]
    const seg = Math.hypot(dense[k] - ax, dense[k + 1] - az)
    let t = step - carry
    while (t <= seg) {
      out.push(ax + ((dense[k] - ax) * t) / seg, az + ((dense[k + 1] - az) * t) / seg)
      t += step
    }
    carry = seg - (t - step)
  }
  const lx = dense[dense.length - 2]
  const lz = dense[dense.length - 1]
  if (Math.hypot(lx - out[out.length - 2], lz - out[out.length - 1]) > step * 0.25) out.push(lx, lz)
  return out
}

/** An old saved drizzle (a spot and a seed) as a stream: the loose zigzag it used to be drawn as. */
export function legacyDrizzle(d: Spot): DrizzlePath {
  const rand = rng(d.seed)
  const angle = rand() * Math.PI
  const ux = Math.cos(angle)
  const uz = Math.sin(angle)
  const pts: number[] = []
  const N = 60
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1) - 0.5
    const side = Math.sin(t * Math.PI * 6 + 0.4 * Math.sin(t * 9 + d.seed)) * (0.22 + 0.08 * Math.sin(t * 5 + d.seed * 0.7))
    pts.push(d.x + ux * t * 1.5 - uz * side, d.z + uz * t * 1.5 + ux * side)
  }
  return trimPath(pts, MAX_DRIZZLE_LEN / 2)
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
  // Older saves call the clear base 'glossy'.
  const material = parseTexture(s.material)
  if (!material) return null
  const { placed, sprinkles } = s
  if (!Array.isArray(placed) || placed.length > MAX_CHARMS) return null
  if (!Array.isArray(sprinkles) || sprinkles.length > MAX_SPRINKLES || !sprinkles.every(isSpot)) return null
  const drizzles = parseDrizzles(s.drizzles)
  if (!drizzles) return null
  // Older saves have pearls where the beads are now.
  const charms = placed.map((p: Placed | null) => (p && (p.kind as string) === 'pearl' ? { ...p, kind: 'bead' as const } : p))
  const okPlaced = charms.every((p: Placed | null) => !!p && (CHARM_KINDS as readonly unknown[]).includes(p.kind) && isNum(p.x) && isNum(p.z) && isNum(p.rot))
  if (!okPlaced || !isNum(s.seed)) return null
  return {
    material,
    placed: charms as Placed[],
    sprinkles: sprinkles as Spot[],
    drizzles,
    seed: s.seed,
  }
}

/** Saved streams: point lists (older saves hold a spot and seed each, redrawn as their zigzag). */
function parseDrizzles(v: unknown): DrizzlePath[] | null {
  if (!Array.isArray(v) || v.length > MAX_DRIZZLES) return null
  const out: DrizzlePath[] = []
  let left = MAX_DRIZZLE_LEN
  for (const d of v) {
    let path: DrizzlePath
    if (isSpot(d)) path = legacyDrizzle(d)
    else if (Array.isArray(d) && d.length % 2 === 0 && d.length <= MAX_DRIZZLE_POINTS * 2 && d.every(isNum)) path = trimPath(d, left)
    else return null
    left -= pathLength(path)
    if (path.length >= 4) out.push(path)
  }
  return out
}

export function saveOf(b: Build): SavedSlime {
  return { material: b.material, placed: b.placed, sprinkles: b.sprinkles, drizzles: b.drizzles, seed: b.seed }
}

/** A finished slime, back on the play step. */
export function buildFromSaved(s: SavedSlime): Build {
  return { step: 'play', cup: s.placed.map((p) => p.kind), material: s.material, placed: s.placed, sprinkles: s.sprinkles, drizzles: s.drizzles, seed: s.seed }
}

export const STEP_HINT: Record<Step, string> = {
  charms: '',
  material: 'pick a base',
  toppings: 'tap or hold to add',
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
  const text = STEP_HINT[b.step]
  return { text, visible: text !== '' && !used }
}
