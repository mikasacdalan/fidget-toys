import * as THREE from 'three'

/*
  The window light's "cookie": what the sun looks like after it has come through a window and a
  tree. White is full sun. Leaves are real leaf silhouettes (pointed, with a stalk) with soft but
  defined edges; where the canopy is dense, small round sun spots (pinhole images of the sun)
  shine through the gaps. A faint mullion and transom cross it. Everything sways slowly: the
  fastest leaf flutter is ~8.5 s, branches and sun spots drift slower.
*/

export const COOKIE_SIZE = 512
const S = COOKIE_SIZE
const TAU = Math.PI * 2

/** Tiny deterministic PRNG so the canopy is the same on every load. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Leaf = { x: number; y: number; len: number; width: number; angle: number; alpha: number; amp: number; p1: number; p2: number; ph1: number; ph2: number }
type Spot = { x: number; y: number; r: number; alpha: number; p: number; ph: number }
type Branch = { x0: number; y0: number; x1: number; y1: number; width: number; period: number; phase: number; amp: number; leaves: Leaf[]; spots: Spot[] }

function makeCanopy(): Branch[] {
  const r = rng(11)
  // Branches reach in from every side; open gaps between clumps stay sunlit.
  const roots: [number, number, number, number][] = [
    [-0.05, 0.1, 0.4, 0.36],
    [0.2, -0.05, 0.34, 0.5],
    [1.05, 0.22, 0.62, 0.44],
    [0.85, 1.05, 0.66, 0.66],
    [-0.05, 0.8, 0.32, 0.62],
    [0.55, -0.05, 0.5, 0.3],
    [1.05, 0.6, 0.46, 0.56],
    [0.38, 1.05, 0.5, 0.64],
  ]
  return roots.map(([ax, ay, bx, by]) => {
    const leaves: Leaf[] = []
    const spots: Spot[] = []
    const n = 60 + Math.floor(r() * 20)
    const dir = Math.atan2(by - ay, bx - ax)
    for (let i = 0; i < n; i++) {
      const t = 0.2 + r() * 0.9
      const spread = 0.02 + r() * 0.09
      leaves.push({
        x: (ax + (bx - ax) * t + (r() - 0.5) * spread * 2) * S,
        y: (ay + (by - ay) * t + (r() - 0.5) * spread * 2) * S,
        len: 20 + r() * 18,
        width: 0.36 + r() * 0.16,
        // Leaves hang roughly away from the branch, with plenty of scatter.
        angle: dir + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.9),
        alpha: 0.42 + r() * 0.2,
        amp: 1.2 + r() * 2.6,
        p1: 8.5 + r() * 5,
        p2: 15 + r() * 11,
        ph1: r() * TAU,
        ph2: r() * TAU,
      })
    }
    // Pinhole sun spots sit inside the clump, where leaves overlap most.
    const m = 8 + Math.floor(r() * 6)
    for (let i = 0; i < m; i++) {
      const t = 0.3 + r() * 0.75
      spots.push({
        x: (ax + (bx - ax) * t + (r() - 0.5) * 0.1) * S,
        y: (ay + (by - ay) * t + (r() - 0.5) * 0.1) * S,
        r: 3 + r() * 4.5,
        alpha: 0.55 + r() * 0.4,
        p: 9 + r() * 9,
        ph: r() * TAU,
      })
    }
    return { x0: ax * S, y0: ay * S, x1: bx * S, y1: by * S, width: 4 + r() * 4, period: 11 + r() * 8, phase: r() * TAU, amp: 3 + r() * 3, leaves, spots }
  })
}

const CANOPY = makeCanopy()

/** One leaf: a pointed blade from stalk to tip, along +x, with a short stalk. */
function leafPath(ctx: CanvasRenderingContext2D, len: number, w: number) {
  const half = len / 2
  ctx.beginPath()
  ctx.moveTo(-half, 0)
  ctx.bezierCurveTo(-half * 0.4, -w * 1.15, half * 0.45, -w * 0.9, half, 0)
  ctx.bezierCurveTo(half * 0.45, w * 0.9, -half * 0.4, w * 1.15, -half, 0)
  ctx.closePath()
}

function drawScene(ctx: CanvasRenderingContext2D, t: number) {
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, S, S)

  // Window frame: one soft vertical mullion and a fainter transom, slightly off-centre.
  const mx = S * 0.66
  const v = ctx.createLinearGradient(mx - 22, 0, mx + 22, 0)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(0.5, 'rgba(0,0,0,0.2)')
  v.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = v
  ctx.fillRect(mx - 22, 0, 44, S)
  const ty = S * 0.24
  const h = ctx.createLinearGradient(0, ty - 16, 0, ty + 16)
  h.addColorStop(0, 'rgba(0,0,0,0)')
  h.addColorStop(0.5, 'rgba(0,0,0,0.12)')
  h.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = h
  ctx.fillRect(0, ty - 16, S, 32)

  ctx.lineCap = 'round'
  for (const b of CANOPY) {
    // The whole branch sways as one, slowly; each leaf flutters on top with two unrelated periods.
    const bx = b.amp * Math.sin((TAU * t) / b.period + b.phase)
    const by = b.amp * 0.5 * Math.sin((TAU * t) / (b.period * 1.6) + b.phase * 1.3)
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'
    ctx.lineWidth = b.width
    ctx.beginPath()
    ctx.moveTo(b.x0, b.y0)
    ctx.quadraticCurveTo((b.x0 + b.x1) / 2 + bx * 0.5, (b.y0 + b.y1) / 2 + by * 0.5 - 14, b.x1 + bx, b.y1 + by)
    ctx.stroke()
    for (const l of b.leaves) {
      const s1 = Math.sin((TAU * t) / l.p1 + l.ph1)
      const s2 = Math.sin((TAU * t) / l.p2 + l.ph2)
      const x = l.x + bx + l.amp * (s1 + 0.6 * s2)
      const y = l.y + by + l.amp * 0.6 * (s2 - 0.4 * s1)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(l.angle + 0.14 * s1)
      // A leaf turning on its stalk shows narrower, then wider.
      const w = l.len * l.width * 0.5 * (0.8 + 0.2 * s2)
      ctx.fillStyle = `rgba(0,0,0,${l.alpha})`
      leafPath(ctx, l.len, w)
      ctx.fill()
      ctx.strokeStyle = `rgba(0,0,0,${l.alpha * 0.8})`
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(-l.len / 2, 0)
      ctx.lineTo(-l.len / 2 - l.len * 0.22, 0)
      ctx.stroke()
      ctx.restore()
    }
  }
  // Sun spots on top: small round light that brightens and fades as leaves shift over the gap.
  for (const b of CANOPY) {
    const bx = b.amp * Math.sin((TAU * t) / b.period + b.phase)
    const by = b.amp * 0.5 * Math.sin((TAU * t) / (b.period * 1.6) + b.phase * 1.3)
    for (const s of b.spots) {
      const k = 0.5 + 0.5 * Math.sin((TAU * t) / s.p + s.ph)
      const a = s.alpha * (0.35 + 0.65 * k)
      const x = s.x + bx * 0.8
      const y = s.y + by * 0.8
      const g = ctx.createRadialGradient(x, y, 0, x, y, s.r)
      g.addColorStop(0, `rgba(255,255,255,${a})`)
      g.addColorStop(0.7, `rgba(255,255,255,${a * 0.85})`)
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, s.r, 0, TAU)
      ctx.fill()
    }
  }
}

/** One cookie for the app: made once at module level, redrawn in place. A light blur pass gives
    the leaves soft (penumbra) edges without smearing them into smoke. */
const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
const work = typeof document !== 'undefined' ? document.createElement('canvas') : null
if (canvas && work) canvas.width = canvas.height = work.width = work.height = S
const ctx = canvas?.getContext('2d') ?? null
const wctx = work?.getContext('2d') ?? null
const canBlur = !!ctx && 'filter' in ctx

export const COOKIE = new THREE.CanvasTexture(canvas as HTMLCanvasElement)
COOKIE.wrapS = COOKIE.wrapT = THREE.ClampToEdgeWrapping

export function drawCookie(t: number): void {
  if (!ctx) return
  if (canBlur && wctx && work) {
    drawScene(wctx, t)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, S, S)
    ctx.filter = 'blur(1.4px)'
    ctx.drawImage(work, 0, 0)
    ctx.filter = 'none'
  } else {
    drawScene(ctx, t)
  }
  COOKIE.needsUpdate = true
}

drawCookie(0)
