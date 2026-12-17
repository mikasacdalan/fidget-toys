import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { markPacedTick } from '../lib/frameWatch'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { useLive } from '../state/live'

/*
  A table by a sunny window. One warm spot light carries a "cookie" (a canvas of soft leaf and
  branch silhouettes plus a faint mullion), so the dapple lands on the toys through three's own
  lighting. The table is a plane that shows the same cookie, projected with the light's own matrix,
  over the exact background colour, so it melts into the backdrop with no horizon.
  Everything moves slowly: the slowest leaf flutter is ~8.5 s, branches and the light drift slower.
*/

const SIZE = 256
const TAU = Math.PI * 2
/** Background tick while nothing else renders. Leaves move a pixel or two per tick at most. */
const TICK_MS = 1000 / 16
/** Redraw the cookie at most this often, even when a toy is rendering at 60 fps. */
const REDRAW_S = 1 / 20

const LIGHT_POS = new THREE.Vector3(-4.6, 8.5, -3.4)

/** Tiny deterministic PRNG so the canopy is the same on every load. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Leaf = { x: number; y: number; r: number; squash: number; angle: number; alpha: number; amp: number; p1: number; p2: number; ph1: number; ph2: number }
type Branch = { x0: number; y0: number; x1: number; y1: number; width: number; period: number; phase: number; amp: number; leaves: Leaf[] }

function makeCanopy(): Branch[] {
  const r = rng(7)
  // Branches reach in from every side; gaps between clumps stay sunlit.
  const roots: [number, number, number, number][] = [
    [-0.05, 0.1, 0.4, 0.36],
    [0.2, -0.05, 0.34, 0.5],
    [1.05, 0.22, 0.6, 0.46],
    [0.85, 1.05, 0.66, 0.66],
    [-0.05, 0.8, 0.32, 0.64],
    [0.55, -0.05, 0.5, 0.3],
    [1.05, 0.58, 0.46, 0.56],
    [0.38, 1.05, 0.5, 0.62],
  ]
  return roots.map(([ax, ay, bx, by]) => {
    const leaves: Leaf[] = []
    const n = 16 + Math.floor(r() * 8)
    for (let i = 0; i < n; i++) {
      const t = 0.25 + r() * 0.85
      const spread = 0.04 + r() * 0.09
      leaves.push({
        x: (ax + (bx - ax) * t + (r() - 0.5) * spread * 2) * SIZE,
        y: (ay + (by - ay) * t + (r() - 0.5) * spread * 2) * SIZE,
        r: 8 + r() * 12,
        squash: 0.45 + r() * 0.25,
        angle: r() * Math.PI,
        alpha: 0.3 + r() * 0.18,
        amp: 1 + r() * 2.2,
        p1: 8.5 + r() * 5,
        p2: 15 + r() * 11,
        ph1: r() * TAU,
        ph2: r() * TAU,
      })
    }
    return { x0: ax * SIZE, y0: ay * SIZE, x1: bx * SIZE, y1: by * SIZE, width: 3 + r() * 3, period: 11 + r() * 8, phase: r() * TAU, amp: 2.5 + r() * 2.5, leaves }
  })
}

const CANOPY = makeCanopy()

function drawCookie(ctx: CanvasRenderingContext2D, t: number) {
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, SIZE, SIZE)

  // Window frame: one soft vertical mullion and a fainter transom, slightly off-centre.
  const mx = SIZE * 0.66
  const v = ctx.createLinearGradient(mx - 14, 0, mx + 14, 0)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(0.5, 'rgba(0,0,0,0.16)')
  v.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = v
  ctx.fillRect(mx - 14, 0, 28, SIZE)
  const ty = SIZE * 0.24
  const h = ctx.createLinearGradient(0, ty - 10, 0, ty + 10)
  h.addColorStop(0, 'rgba(0,0,0,0)')
  h.addColorStop(0.5, 'rgba(0,0,0,0.1)')
  h.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = h
  ctx.fillRect(0, ty - 10, SIZE, 20)

  for (const b of CANOPY) {
    // The whole branch sways as one, slowly; each leaf flutters on top with two unrelated periods.
    const bx = b.amp * Math.sin((TAU * t) / b.period + b.phase)
    const by = b.amp * 0.5 * Math.sin((TAU * t) / (b.period * 1.6) + b.phase * 1.3)
    ctx.strokeStyle = 'rgba(0,0,0,0.07)'
    ctx.lineCap = 'round'
    for (const w of [b.width * 2.2, b.width]) {
      ctx.lineWidth = w
      ctx.beginPath()
      ctx.moveTo(b.x0, b.y0)
      ctx.quadraticCurveTo((b.x0 + b.x1) / 2 + bx * 0.5, (b.y0 + b.y1) / 2 + by * 0.5 - 8, b.x1 + bx, b.y1 + by)
      ctx.stroke()
    }
    for (const l of b.leaves) {
      const s1 = Math.sin((TAU * t) / l.p1 + l.ph1)
      const s2 = Math.sin((TAU * t) / l.p2 + l.ph2)
      const x = l.x + bx + l.amp * (s1 + 0.6 * s2)
      const y = l.y + by + l.amp * 0.6 * (s2 - 0.4 * s1)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(l.angle + 0.08 * s1)
      ctx.scale(1, l.squash)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, l.r)
      g.addColorStop(0, `rgba(0,0,0,${l.alpha})`)
      g.addColorStop(0.55, `rgba(0,0,0,${l.alpha * 0.75})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, l.r, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
  }
}

/** One cookie for the app: made once at module level, redrawn in place. */
const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
if (canvas) canvas.width = canvas.height = SIZE
const ctx = canvas?.getContext('2d') ?? null
const COOKIE = new THREE.CanvasTexture(canvas as HTMLCanvasElement)
COOKIE.wrapS = COOKIE.wrapT = THREE.ClampToEdgeWrapping
if (ctx) drawCookie(ctx, 0)

const TABLE_VERT = /* glsl */ `
uniform mat4 uLightMatrix;
varying vec4 vLightCoord;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vLightCoord = uLightMatrix * world;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

// Base is exactly the scene background; the dapple only darkens shade a little and warms the sun,
// and fades to nothing well inside the view so there is no edge to find.
const TABLE_FRAG = /* glsl */ `
uniform vec3 uTint;
uniform sampler2D uCookie;
uniform float uStrength;
varying vec4 vLightCoord;
varying vec3 vWorld;
void main() {
  vec3 c = vLightCoord.xyz / vLightCoord.w;
  float inside = step(0.0, c.x) * step(c.x, 1.0) * step(0.0, c.y) * step(c.y, 1.0);
  float sun = mix(1.0, texture2D(uCookie, c.xy).r, inside);
  float fade = 1.0 - smoothstep(2.0, 4.0, length(vWorld.xz));
  float d = (1.0 - sun) * fade * uStrength;
  vec3 col = uTint * (1.0 - d);
  col += vec3(0.012, 0.006, -0.004) * (1.0 - d * 5.0) * fade;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden')
  useEffect(() => {
    const on = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return visible
}

export function WindowLight({ tint }: { tint: string }) {
  const invalidate = useThree((s) => s.invalidate)
  const reduced = useReducedMotion()
  const lowQuality = useLive((s) => s.lowQuality)
  const visible = usePageVisible()
  const animate = !reduced && !lowQuality

  const light = useMemo(() => {
    const l = new THREE.SpotLight('#ffe2bd', 3, 0, 0.33, 0.3, 0)
    l.map = COOKIE
    l.position.copy(LIGHT_POS)
    l.target.position.set(0, 0, 0)
    return l
  }, [])

  const tableMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTint: { value: new THREE.Color() },
          uCookie: { value: COOKIE },
          uStrength: { value: 0.15 },
          // The light's own projection, kept current by three every render, so table and toys agree.
          uLightMatrix: { value: light.shadow.matrix },
        },
        vertexShader: TABLE_VERT,
        fragmentShader: TABLE_FRAG,
        toneMapped: false,
      }),
    [light],
  )

  useEffect(() => {
    ;(tableMaterial.uniforms.uTint.value as THREE.Color).set(tint)
    invalidate()
  }, [tint, tableMaterial, invalidate])

  useEffect(() => () => tableMaterial.dispose(), [tableMaterial])

  // Paced background tick: only while animating and the tab is visible. Toy frames carry it otherwise too.
  useEffect(() => {
    if (!animate || !visible) {
      invalidate()
      return
    }
    const id = window.setInterval(() => {
      markPacedTick()
      invalidate()
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [animate, visible, invalidate])

  // Time of the last cookie draw, and whether the frozen (static) dapple is already drawn.
  const last = useRef({ t: -1, frozen: false })
  useFrame(() => {
    const L = last.current
    let t: number
    if (animate) {
      t = performance.now() / 1000
      if (t - L.t < REDRAW_S) return
      L.frozen = false
    } else {
      // Reduced motion or low quality: hold a still dapple where it is.
      if (L.frozen) return
      L.frozen = true
      t = Math.max(L.t, 0)
    }
    L.t = t
    // Sun drift: the light wanders a little on two slow, unrelated periods.
    light.position.set(
      LIGHT_POS.x + 0.32 * Math.sin((TAU * t) / 37) + 0.12 * Math.sin((TAU * t) / 23 + 1.7),
      LIGHT_POS.y,
      LIGHT_POS.z + 0.22 * Math.sin((TAU * t) / 53 + 0.6),
    )
    light.target.updateMatrixWorld()
    if (ctx) {
      drawCookie(ctx, t)
      COOKIE.needsUpdate = true
    }
  })

  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
      {/* The table. Just under the contact shadow so that draws on top. */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.004} material={tableMaterial} renderOrder={-1}>
        <planeGeometry args={[40, 40]} />
      </mesh>
    </>
  )
}
