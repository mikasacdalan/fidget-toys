/*
  A small, hand-rolled solver for charms falling and settling: into a dispenser's cup, and in a heap
  at the bottom of its glass globe. Each charm is a soft ellipsoid (wide and flat for stars, hearts
  and fruit slices, round-ish for beads) that falls under gravity, bounces a little off the floor, the
  walls and the other charms, and comes to rest stacked on them. Charms that have settled sleep and
  cost nothing until something lands on them. Pure and deterministic, so it can be tested.
*/

export type Vec3 = [number, number, number]

export type Body = {
  p: Vec3
  v: Vec3
  /** Half-width (in x and z) and half-height (y) of the charm lying flat. */
  rx: number
  ry: number
  /** Asleep: settled and still; skipped until something lands on it hard or it is woken. */
  asleep: boolean
  /** How long it has been nearly still, in seconds. */
  still: number
  /** Gone (taken out of the heap): ignored by everything. */
  gone?: boolean
  /** In a cup: true once it has come in over the lip (until then it flies free, outside the walls). */
  entered?: boolean
}

/** A clear cup standing on its floor: a cone frustum, wider at the top. */
export type Cup = { kind: 'cup'; x: number; z: number; floorY: number; topY: number; rFloor: number; rTop: number }
/** The inside of a glass globe, with an optional flat floor (where it sits in its base). */
export type Globe = { kind: 'globe'; x: number; y: number; z: number; r: number; floorY?: number }
export type Container = Cup | Globe

export type World = { bodies: Body[]; box: Container }

/** Brisk gravity for the scene's scale, so a dropped charm lands in under a quarter of a second. */
export const GRAVITY = 9.8 * 1.4
/** Fraction of speed kept off a bounce. */
const BOUNCE = 0.3
/** Sliding charms lose this share of their speed a second while touching something. */
const FRICTION = 6
const MAX_SUBSTEP = 1 / 240
const PAIR_ITERATIONS = 4
/** A charm this slow for this long falls asleep. */
const SLEEP_SPEED = 0.03
const SLEEP_S = 0.25

export function body(p: Vec3, rx: number, ry: number, v: Vec3 = [0, 0, 0]): Body {
  return { p: [...p], v: [...v], rx, ry, asleep: false, still: 0 }
}

/** Radius of the cup's inside wall at height y. */
export function cupRadiusAt(c: Cup, y: number): number {
  const t = Math.min(1, Math.max(0, (y - c.floorY) / (c.topY - c.floorY)))
  return c.rFloor + (c.rTop - c.rFloor) * t
}

/** How far any part of a charm reaches from its centre, whichever way it is turned. */
export const reach = (b: Pick<Body, 'rx' | 'ry'>) => Math.hypot(b.rx, b.ry)

/** Keeps a charm inside its container (moves it only); returns true if it touched the floor or a wall. */
function contain(b: Body, box: Container): boolean {
  if (box.kind === 'cup') {
    if (!b.entered) {
      // Still on its way from the chute: free until it is over the opening.
      const over = Math.hypot(b.p[0] - box.x, b.p[2] - box.z) < box.rTop - b.rx
      if (!over || b.p[1] < box.floorY) return false
      b.entered = true
    }
    let hit = false
    if (b.p[1] < box.floorY + b.ry) {
      b.p[1] = box.floorY + b.ry
      hit = true
    }
    const dx = b.p[0] - box.x
    const dz = b.p[2] - box.z
    const d = Math.hypot(dx, dz)
    // Its whole bounding sphere inside the wall, as a tilted charm reaches further than its half-width.
    const max = Math.max(0, cupRadiusAt(box, b.p[1]) - reach(b))
    if (d > max && d > 1e-9) {
      b.p[0] = box.x + (dx / d) * max
      b.p[2] = box.z + (dz / d) * max
      hit = true
    }
    return hit
  }
  // Globe: a charm against the inside of a sphere, kept in by its whole bounding sphere: a flat
  // charm can lie at any slant against the curved glass, and no part of it may poke through.
  const dx = b.p[0] - box.x
  const dy = b.p[1] - box.y
  const dz = b.p[2] - box.z
  const d = Math.hypot(dx, dy, dz)
  const max = box.r - reach(b)
  let hit = false
  if (d > max && d > 1e-9) {
    b.p[0] = box.x + (dx / d) * max
    b.p[1] = box.y + (dy / d) * max
    b.p[2] = box.z + (dz / d) * max
    hit = true
  }
  if (box.floorY !== undefined && b.p[1] < box.floorY + b.ry) {
    b.p[1] = box.floorY + b.ry
    hit = true
  }
  return hit
}

/**
 * Pushes two overlapping charms apart (as soft ellipsoids: their x/z and y half-sizes add up
 * separately). An awake charm is pushed off a sleeping one; returns true if they touched.
 */
function separate(a: Body, b: Body): boolean {
  const sx = a.rx + b.rx
  const sy = a.ry + b.ry
  const dx = (b.p[0] - a.p[0]) / sx
  const dy = (b.p[1] - a.p[1]) / sy
  const dz = (b.p[2] - a.p[2]) / sx
  const d = Math.hypot(dx, dy, dz)
  if (d >= 1) return false
  // Direction to push in, back in world units; straight up if they coincide.
  let nx = d > 1e-9 ? dx * sx : 0
  let ny = d > 1e-9 ? dy * sy : 1
  let nz = d > 1e-9 ? dz * sx : 0
  const nl = Math.hypot(nx, ny, nz)
  nx /= nl
  ny /= nl
  nz /= nl
  // How far apart they must move along n to just touch (exact along the axes, close elsewhere).
  const reach = 1 / Math.hypot(nx / sx, ny / sy, nz / sx)
  const overlap = reach * (1 - d)
  const wa = a.asleep ? 0 : 1
  const wb = b.asleep ? 0 : 1
  const w = wa + wb
  const ka = w === 0 ? 0.5 : wa / w
  const kb = w === 0 ? 0.5 : wb / w
  a.p[0] -= nx * overlap * ka
  a.p[1] -= ny * overlap * ka
  a.p[2] -= nz * overlap * ka
  b.p[0] += nx * overlap * kb
  b.p[1] += ny * overlap * kb
  b.p[2] += nz * overlap * kb
  return true
}

/** Scratch for the start-of-substep positions and speeds. */
type Scratch = { prev: Vec3; vy: number; speed: number; touched: boolean }
const scratch = new WeakMap<Body, Scratch>()

/**
 * Advances the world by dt seconds (position-based: move, push apart and keep inside, then work
 * the speed out from how far each charm really moved, so stacks rest calmly). Returns true while
 * any charm is still moving.
 */
export function stepWorld(w: World, dt: number): boolean {
  const total = Math.min(dt, 0.1)
  const n = Math.max(1, Math.ceil(total / MAX_SUBSTEP))
  const h = total / n
  let moving = false
  const live = w.bodies.filter((b) => !b.gone)
  for (let s = 0; s < n; s++) {
    moving = false
    for (const b of live) {
      if (b.asleep) continue
      let sc = scratch.get(b)
      if (!sc) scratch.set(b, (sc = { prev: [0, 0, 0], vy: 0, speed: 0, touched: false }))
      sc.prev[0] = b.p[0]
      sc.prev[1] = b.p[1]
      sc.prev[2] = b.p[2]
      b.v[1] -= GRAVITY * h
      sc.vy = b.v[1]
      sc.speed = Math.hypot(b.v[0], b.v[1], b.v[2])
      sc.touched = false
      b.p[0] += b.v[0] * h
      b.p[1] += b.v[1] * h
      b.p[2] += b.v[2] * h
    }
    for (let it = 0; it < PAIR_ITERATIONS; it++) {
      for (let i = 0; i < live.length; i++) {
        const a = live[i]
        for (let j = i + 1; j < live.length; j++) {
          const b = live[j]
          if (a.asleep && b.asleep) continue
          // Charms still flying in from the chute pass each other; they meet once in the cup.
          if (w.box.kind === 'cup' && !(a.entered && b.entered)) continue
          if (!separate(a, b)) continue
          // Something falling fast onto a sleeper wakes it.
          for (const [x, y] of [
            [a, b],
            [b, a],
          ] as const) {
            if (x.asleep && !y.asleep && Math.abs(scratch.get(y)?.vy ?? 0) > SLEEP_SPEED * 6) {
              x.asleep = false
              x.still = 0
            }
          }
          const sa = scratch.get(a)
          const sb = scratch.get(b)
          if (sa) sa.touched = true
          if (sb) sb.touched = true
        }
        if (!a.asleep && contain(a, w.box)) {
          const sa = scratch.get(a)
          if (sa) sa.touched = true
        }
      }
    }
    const fr = Math.min(1, FRICTION * h)
    for (const b of live) {
      if (b.asleep) continue
      const sc = scratch.get(b)!
      for (let k = 0; k < 3; k++) b.v[k] = (b.p[k] - sc.prev[k]) / h
      // Pushes out of overlaps move a charm but never fling it: no faster than it was going.
      const got = Math.hypot(b.v[0], b.v[1], b.v[2])
      const cap = sc.speed + 0.05
      if (got > cap) for (let k = 0; k < 3; k++) b.v[k] *= cap / got
      if (sc.touched) {
        // A small bounce off a hard landing, and sliding slows.
        if (sc.vy < -0.3 && b.v[1] > -0.05 && b.v[1] < 0.05) b.v[1] = -sc.vy * BOUNCE * 0.5
        b.v[0] *= 1 - fr
        b.v[2] *= 1 - fr
      }
      const speed = Math.hypot(b.v[0], b.v[1], b.v[2])
      b.still = speed < SLEEP_SPEED && sc.touched ? b.still + h : 0
      if (b.still > SLEEP_S) {
        b.asleep = true
        b.v = [0, 0, 0]
      } else moving = true
    }
  }
  return moving
}

/** Wakes every charm (after some were taken out from under them, say). */
export function wakeAll(w: World) {
  for (const b of w.bodies) {
    if (b.gone) continue
    b.asleep = false
    b.still = 0
  }
}

/** Runs the world until everything sleeps (or a time limit): for heaps that start settled. */
export function settle(w: World, maxS = 6, dt = 1 / 60): World {
  for (let t = 0; t < maxS; t += dt) if (!stepWorld(w, dt)) break
  return w
}

/**
 * Launch velocity for a charm leaving the chute at `from` to land near `to` after falling to its
 * height: a short ballistic arc out over the cup's lip.
 */
export function aimAt(from: Vec3, to: Vec3, lift = 0.25): Vec3 {
  // Up at `lift` m/s first, then down: time of flight from the quadratic for the drop.
  const drop = from[1] - to[1]
  const t = (lift + Math.sqrt(lift * lift + 2 * GRAVITY * Math.max(0, drop))) / GRAVITY
  return [(to[0] - from[0]) / t, lift, (to[2] - from[2]) / t]
}

/** Largest overlap between any two charms, in units of their touching distance (0: none). */
export function worstOverlap(w: World): number {
  let worst = 0
  const live = w.bodies.filter((b) => !b.gone)
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i]
      const b = live[j]
      const d = Math.hypot((b.p[0] - a.p[0]) / (a.rx + b.rx), (b.p[1] - a.p[1]) / (a.ry + b.ry), (b.p[2] - a.p[2]) / (a.rx + b.rx))
      worst = Math.max(worst, 1 - d)
    }
  }
  return worst
}
