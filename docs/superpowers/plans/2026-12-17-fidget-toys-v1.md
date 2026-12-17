# Fidget toys v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a calm, grown-up 3D fidget-toy web app with three toys: slime (glossy / butter / crunchy), pop-it and spinner. It is touch first, sound is muted by default, and it deploys to Vercel. The source of truth is [SPEC.md](../../../SPEC.md).

**Architecture:**
- **App:** a single-page Vite + React app. One React Three Fiber `<Canvas>` (`frameloop="demand"`) shows one toy at a time. HTML overlays carry the UI: dock, sound toggle, hint, slime swatches and RPM readout.
- **Logic:** everything that can be pure (springs, spinner physics, pop grid, keyboard mapping, sound variation, camera fit, quality) lives in `src/lib/` and is unit tested with Vitest.
- **3D:** the toy components only wire those pure functions to pointer events and `useFrame`. They call `invalidate()` only while something is moving, so the GPU idles when nothing is.
- **State:** a persisted Zustand store holds the last toy, sound, slime texture and hints seen. A second non-persisted store holds live values (RPM, keyboard "primary" action ticks).

**Tech Stack:** Vite, React, TypeScript, three, @react-three/fiber, @react-three/drei, zustand, howler, Vitest + jsdom + Testing Library.

---

## File structure

All paths are relative to `/Users/js/Developer/experiments/fidget-toys/`.

| File | Responsibility |
|---|---|
| `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `.gitignore` | Project setup |
| `src/main.tsx` | Mounts `<App />` |
| `src/App.tsx` | Layout: stage plus overlays; syncs sound mute and background tint |
| `src/styles.css` | All styling (backdrop, overlays, dock, type) |
| `src/test/setup.ts` | Testing Library setup |
| `src/lib/toys.ts` | Toy ids, labels, hints, background tints |
| `src/lib/spring.ts` | Damped spring stepper used by every animation |
| `src/lib/camera.ts` | Camera distance that fits the toy on any aspect ratio |
| `src/lib/quality.ts` | Device pixel ratio range by device strength |
| `src/lib/spinnerPhysics.ts` | Spin-down, flick velocity, RPM |
| `src/lib/popGrid.ts` | Pop-it bubble state, flip, positions |
| `src/lib/slimeTextures.ts` | Per-texture look, feel and sounds |
| `src/lib/soundVariation.ts` | Random pitch/volume, spin-loop mapping |
| `src/lib/keyboard.ts` | Key → action mapping |
| `src/lib/pointer.ts` | R3F pointer capture helpers |
| `src/audio/soundNames.ts` | List of sound file names |
| `src/audio/sounds.ts` | Howler playback, mute, spin loop |
| `src/state/store.ts` | Persisted app state |
| `src/state/live.ts` | Non-persisted live state |
| `src/hooks/useReducedMotion.ts` | `prefers-reduced-motion` hook |
| `src/hooks/useKeyboard.ts` | Global key handling |
| `src/scene/Stage.tsx` | Canvas, lights, environment, shadow, camera rig, perf monitor |
| `src/scene/ToyMount.tsx` | Soft scale-in when switching toys |
| `src/scene/ToyView.tsx` | Picks the toy component for the current toy |
| `src/toys/spinner/Spinner.tsx` | Spinner toy |
| `src/toys/popit/PopIt.tsx` | Pop-it toy |
| `src/toys/slime/slimeMaterial.ts` | Slime deformation shader (material patch) |
| `src/toys/slime/Slime.tsx` | Slime toy |
| `src/ui/Dock.tsx`, `SoundToggle.tsx`, `Hint.tsx`, `TextureSwatches.tsx`, `Rpm.tsx` | Overlay UI |
| `public/sounds/*.mp3` | Sound samples |
| `public/sounds/ATTRIBUTION.md` | Sample sources and licences |

Tests sit next to the file they test as `*.test.ts(x)`.

---

### Task 1: Scaffold the project

**Files:**
- Create: `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `.gitignore`, `src/main.tsx`, `src/App.tsx`, `src/styles.css`, `src/test/setup.ts`, `src/App.test.tsx`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "fidget-toys",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -p . && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

- [ ] **Step 2: Install dependencies (latest versions)**

Run:
```bash
cd /Users/js/Developer/experiments/fidget-toys
npm install react react-dom three @react-three/fiber @react-three/drei zustand howler
npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom @types/three @types/howler vitest jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom
```
Expected: both installs finish without `ERR!`. Peer-dependency warnings are fine.

- [ ] **Step 3: Create `vite.config.ts`**

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
```

- [ ] **Step 4: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "types": ["vite/client"]
  },
  "include": ["src", "vite.config.ts"]
}
```

- [ ] **Step 5: Create `.gitignore`**

```
node_modules
dist
.vercel
.DS_Store
```

- [ ] **Step 6: Create `index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#f3efe8" />
    <title>still</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 7: Create `src/test/setup.ts`**

```ts
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => cleanup())
```

- [ ] **Step 8: Write the failing smoke test `src/App.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'

describe('App', () => {
  it('shows the wordmark', () => {
    render(<App />)
    expect(screen.getByText('still')).toBeInTheDocument()
  })
})
```

- [ ] **Step 9: Run it to make sure it fails**

Run: `npm test`
Expected: FAIL. The error says it cannot resolve `./App`.

- [ ] **Step 10: Create `src/App.tsx`, `src/main.tsx` and `src/styles.css`**

`src/App.tsx` (temporary shell; Task 10 replaces it):
```tsx
export function App() {
  return (
    <div className="app">
      <header className="top">
        <span className="wordmark">still</span>
      </header>
    </div>
  )
}
```

`src/main.tsx`:
```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

`src/styles.css` (base only; Task 10 replaces it with the full file):
```css
html, body, #root { height: 100%; margin: 0; }
body {
  background: #f3efe8;
  color: #3b3a36;
  font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}
```

- [ ] **Step 11: Run tests and make sure they pass**

Run: `npm test`
Expected: PASS, 1 test.

- [ ] **Step 12: Initialise git and commit**

```bash
cd /Users/js/Developer/experiments/fidget-toys
git init
git add -A
git commit -m "chore: scaffold vite react app"
```

---

### Task 2: Toy list and persisted app state

**Files:**
- Create: `src/lib/toys.ts`, `src/audio/soundNames.ts`, `src/lib/slimeTextures.ts`, `src/state/store.ts`
- Test: `src/state/store.test.ts`

`slimeTextures.ts` and `soundNames.ts` are created here because the store's types depend on them. Task 6 tests `slimeTextures.ts`.

- [ ] **Step 1: Create `src/lib/toys.ts`**

```ts
export const TOYS = ['slime', 'popit', 'spinner'] as const
export type Toy = (typeof TOYS)[number]

export const TOY_META: Record<Toy, { label: string; hint: string; tint: string }> = {
  slime: { label: 'Slime', hint: 'press and pull', tint: '#f3efe8' },
  popit: { label: 'Pop-it', hint: 'tap or drag to pop', tint: '#eef1ec' },
  spinner: { label: 'Spinner', hint: 'flick to spin', tint: '#edf0f3' },
}
```

- [ ] **Step 2: Create `src/audio/soundNames.ts`**

```ts
export const SOUND_NAMES = [
  'pop-1',
  'pop-2',
  'pop-3',
  'flip',
  'spin-loop',
  'squish-glossy-1',
  'squish-glossy-2',
  'squish-butter-1',
  'squish-butter-2',
  'crunch-1',
  'crunch-2',
  'crunch-3',
  'poke',
] as const
export type SoundName = (typeof SOUND_NAMES)[number]
```

- [ ] **Step 3: Create `src/lib/slimeTextures.ts`**

```ts
import type { SoundName } from '../audio/soundNames'

export const SLIME_TEXTURES = ['glossy', 'butter', 'crunchy'] as const
export type SlimeTexture = (typeof SLIME_TEXTURES)[number]

export type SlimeParams = {
  label: string
  /** Swatch and base colour. */
  color: string
  roughness: number
  clearcoat: number
  /** Spring stiffness: higher settles back faster. */
  stiffness: number
  /** Spring damping: lower jiggles more. */
  damping: number
  /** How deep a held press sinks, in local units. */
  maxDepth: number
  /** Furthest a drag stretches, in world units. */
  stretchLimit: number
  /** Size of the dent / pull area. */
  radius: number
  /** 0 = smooth, 1 = crunchy bumps. */
  crunch: number
  sounds: { press: SoundName[]; release: SoundName[]; drag: SoundName[] }
}

export const SLIME: Record<SlimeTexture, SlimeParams> = {
  glossy: {
    label: 'Glossy',
    color: '#b9cfd6',
    roughness: 0.15,
    clearcoat: 1,
    stiffness: 60,
    damping: 5,
    maxDepth: 0.35,
    stretchLimit: 0.9,
    radius: 0.55,
    crunch: 0,
    sounds: { press: ['squish-glossy-1', 'squish-glossy-2'], release: ['squish-glossy-2'], drag: [] },
  },
  butter: {
    label: 'Butter',
    color: '#ead9b8',
    roughness: 0.75,
    clearcoat: 0,
    stiffness: 35,
    damping: 9,
    maxDepth: 0.4,
    stretchLimit: 0.5,
    radius: 0.7,
    crunch: 0,
    sounds: { press: ['squish-butter-1', 'squish-butter-2'], release: [], drag: [] },
  },
  crunchy: {
    label: 'Crunchy',
    color: '#d9c3b0',
    roughness: 0.6,
    clearcoat: 0.2,
    stiffness: 90,
    damping: 12,
    maxDepth: 0.25,
    stretchLimit: 0.35,
    radius: 0.5,
    crunch: 1,
    sounds: {
      press: ['crunch-1', 'crunch-2', 'crunch-3'],
      release: [],
      drag: ['crunch-1', 'crunch-2', 'crunch-3'],
    },
  },
}

/** Damping ratio: below 1 overshoots (jiggles), 1 or more settles without overshoot. */
export function dampingRatio(p: SlimeParams): number {
  return p.damping / (2 * Math.sqrt(p.stiffness))
}
```

- [ ] **Step 4: Write the failing test `src/state/store.test.ts`**

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, useApp } from './store'

function saved() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').state
}

describe('app store', () => {
  beforeEach(() => {
    localStorage.clear()
    useApp.setState(useApp.getInitialState())
  })

  it('starts on slime, sound off, glossy, no hints seen', () => {
    const s = useApp.getState()
    expect(s.toy).toBe('slime')
    expect(s.soundOn).toBe(false)
    expect(s.slimeTexture).toBe('glossy')
    expect(s.hintsSeen).toEqual({ slime: false, popit: false, spinner: false })
  })

  it('persists the toy, sound and slime texture', () => {
    useApp.getState().setToy('spinner')
    useApp.getState().toggleSound()
    useApp.getState().setSlimeTexture('crunchy')
    expect(saved()).toMatchObject({ toy: 'spinner', soundOn: true, slimeTexture: 'crunchy' })
  })

  it('marks a hint seen once and keeps it', () => {
    useApp.getState().markHintSeen('popit')
    expect(useApp.getState().hintsSeen.popit).toBe(true)
    expect(saved().hintsSeen.popit).toBe(true)
  })

  it('persists only toy, sound, texture and hints (no pop-it state)', () => {
    useApp.getState().setToy('popit')
    expect(Object.keys(saved()).sort()).toEqual(['hintsSeen', 'slimeTexture', 'soundOn', 'toy'])
  })
})
```

- [ ] **Step 5: Run it to make sure it fails**

Run: `npm test -- src/state/store.test.ts`
Expected: FAIL. The error says it cannot resolve `./store`.

- [ ] **Step 6: Create `src/state/store.ts`**

The hints are persisted too, because the spec says a hint "never returns".

```ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Toy } from '../lib/toys'
import type { SlimeTexture } from '../lib/slimeTextures'

export const STORAGE_KEY = 'fidget-toys:v1'

export type AppState = {
  toy: Toy
  soundOn: boolean
  slimeTexture: SlimeTexture
  hintsSeen: Record<Toy, boolean>
  setToy: (toy: Toy) => void
  toggleSound: () => void
  setSlimeTexture: (texture: SlimeTexture) => void
  markHintSeen: (toy: Toy) => void
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      toy: 'slime',
      soundOn: false,
      slimeTexture: 'glossy',
      hintsSeen: { slime: false, popit: false, spinner: false },
      setToy: (toy) => set({ toy }),
      toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
      setSlimeTexture: (slimeTexture) => set({ slimeTexture }),
      markHintSeen: (toy) =>
        set((s) => (s.hintsSeen[toy] ? s : { hintsSeen: { ...s.hintsSeen, [toy]: true } })),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: (s) => ({
        toy: s.toy,
        soundOn: s.soundOn,
        slimeTexture: s.slimeTexture,
        hintsSeen: s.hintsSeen,
      }),
    },
  ),
)
```

- [ ] **Step 7: Run tests and make sure they pass**

Run: `npm test`
Expected: PASS, 5 tests.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: add toy list and persisted app state"
```

---

### Task 3: Spring, camera fit and quality helpers

**Files:**
- Create: `src/lib/spring.ts`, `src/lib/camera.ts`, `src/lib/quality.ts`
- Test: `src/lib/spring.test.ts`, `src/lib/camera.test.ts`, `src/lib/quality.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/lib/spring.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { isSettled, stepSpring, type Spring } from './spring'

function run(s: Spring, target: number, k: number, c: number, seconds: number) {
  let max = s.value
  for (let t = 0; t < seconds; t += 1 / 60) {
    s = stepSpring(s, target, k, c, 1 / 60)
    max = Math.max(max, s.value)
  }
  return { s, max }
}

describe('stepSpring', () => {
  it('settles on the target', () => {
    const { s } = run({ value: 0, velocity: 0 }, 1, 120, 14, 3)
    expect(isSettled(s, 1)).toBe(true)
  })

  it('overshoots when lightly damped', () => {
    const { max } = run({ value: 0, velocity: 0 }, 1, 200, 4, 1)
    expect(max).toBeGreaterThan(1.1)
  })

  it('stays stable after a huge frame gap (tab was hidden)', () => {
    const s = stepSpring({ value: 0, velocity: 0 }, 1, 400, 20, 5)
    expect(Number.isFinite(s.value)).toBe(true)
    expect(Math.abs(s.value)).toBeLessThan(2)
  })

  it('does nothing for a zero or negative step', () => {
    const s = { value: 0.3, velocity: 1 }
    expect(stepSpring(s, 1, 100, 10, 0)).toEqual(s)
  })
})
```

`src/lib/camera.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { cameraDistance } from './camera'

describe('cameraDistance', () => {
  it('fits by height on a wide screen', () => {
    const d = cameraDistance(35, 16 / 9, 4.2, 3.6)
    const visibleHeight = 2 * d * Math.tan((35 / 2) * (Math.PI / 180))
    expect(visibleHeight).toBeCloseTo(3.6, 5)
  })

  it('fits by width on a tall phone screen', () => {
    const aspect = 390 / 844
    const d = cameraDistance(35, aspect, 4.2, 3.6)
    const visibleWidth = 2 * d * Math.tan((35 / 2) * (Math.PI / 180)) * aspect
    expect(visibleWidth).toBeCloseTo(4.2, 5)
  })
})
```

`src/lib/quality.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { pickDpr } from './quality'

describe('pickDpr', () => {
  it('caps weak devices at 1.5', () => {
    expect(pickDpr({ devicePixelRatio: 3, hardwareConcurrency: 4 })).toEqual([1, 1.5])
  })
  it('allows 2 on strong devices', () => {
    expect(pickDpr({ devicePixelRatio: 3, hardwareConcurrency: 8 })).toEqual([1, 2])
  })
  it('never goes above the screen ratio', () => {
    expect(pickDpr({ devicePixelRatio: 1, hardwareConcurrency: 8 })).toEqual([1, 1])
  })
  it('treats unknown core count as weak', () => {
    expect(pickDpr({ devicePixelRatio: 2 })).toEqual([1, 1.5])
  })
})
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- src/lib`
Expected: FAIL. The three modules cannot be resolved.

- [ ] **Step 3: Implement**

`src/lib/spring.ts`:
```ts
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
```

`src/lib/camera.ts`:
```ts
/** Distance at which a perspective camera shows at least fitWidth × fitHeight world units. */
export function cameraDistance(fovDeg: number, aspect: number, fitWidth: number, fitHeight: number): number {
  const t = Math.tan((fovDeg / 2) * (Math.PI / 180))
  const byHeight = fitHeight / 2 / t
  const byWidth = fitWidth / 2 / (t * aspect)
  return Math.max(byHeight, byWidth)
}
```

`src/lib/quality.ts`:
```ts
export type DeviceInfo = { devicePixelRatio: number; hardwareConcurrency?: number }

/** [min, max] device pixel ratio for the canvas. Weak devices (≤ 4 cores or unknown) cap at 1.5. */
export function pickDpr(env: DeviceInfo): [number, number] {
  const cap = (env.hardwareConcurrency ?? 4) <= 4 ? 1.5 : 2
  return [1, Math.min(cap, Math.max(1, env.devicePixelRatio))]
}
```

- [ ] **Step 4: Run tests and make sure they pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add spring, camera fit and quality helpers"
```

---

### Task 4: Spinner physics

**Files:**
- Create: `src/lib/spinnerPhysics.ts`
- Test: `src/lib/spinnerPhysics.test.ts`

The model is `dω/dt = −(a + b·|ω|)·sign(ω)`, with constant friction a = 0.15 and linear drag b = 0.05. Spin-down time is `(1/b)·ln(1 + b·ω₀/a)`. That gives about 53 s from 40 rad/s (≈380 rpm) and about 41 s from 20 rad/s, both inside the spec's 30 to 60 s.

- [ ] **Step 1: Write the failing test**

```ts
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

  it('wraps angle deltas across ±π', () => {
    expect(angleDelta(-3.0, 3.0)).toBeCloseTo(6 - 2 * Math.PI, 6)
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
})
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm test -- src/lib/spinnerPhysics.test.ts`
Expected: FAIL. The module cannot be resolved.

- [ ] **Step 3: Implement `src/lib/spinnerPhysics.ts`**

```ts
export const SPIN = {
  constantFriction: 0.15,
  linearDrag: 0.05,
  maxOmega: 60,
  stopBelow: 0.05,
  /** Release counts as a flick only if the finger moved within this many seconds. */
  releaseWindow: 0.08,
  sampleWindow: 0.1,
}

export type AngleSample = { t: number; angle: number }

export function stepSpin(omega: number, dt: number): number {
  if (omega === 0) return 0
  const t = Math.min(Math.max(dt, 0), 0.1)
  const speed = Math.abs(omega)
  const next = speed - (SPIN.constantFriction + SPIN.linearDrag * speed) * t
  return next <= SPIN.stopBelow ? 0 : Math.sign(omega) * next
}

export function clampOmega(omega: number): number {
  return Math.max(-SPIN.maxOmega, Math.min(SPIN.maxOmega, omega))
}

export function omegaToRpm(omega: number): number {
  return Math.round((Math.abs(omega) * 60) / (2 * Math.PI))
}

/** Smallest signed difference to - from, in (−π, π]. */
export function angleDelta(from: number, to: number): number {
  let d = to - from
  while (d > Math.PI) d -= 2 * Math.PI
  while (d <= -Math.PI) d += 2 * Math.PI
  return d
}

/** Angular velocity (rad/s) of a flick from recent pointer angle samples. */
export function flickOmega(samples: AngleSample[], releaseT: number): number {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]
  if (releaseT - last.t > SPIN.releaseWindow) return 0
  const recent = samples.filter((s) => last.t - s.t <= SPIN.sampleWindow + 1e-9) // tolerance: 1.1 - 1.0 > 0.1 in floating point
  if (recent.length < 2) return 0
  let total = 0
  for (let i = 1; i < recent.length; i++) total += angleDelta(recent[i - 1].angle, recent[i].angle)
  const dt = last.t - recent[0].t
  return dt > 0 ? clampOmega(total / dt) : 0
}
```

- [ ] **Step 4: Run tests and make sure they pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add spinner physics"
```

---

### Task 5: Pop-it grid

**Files:**
- Create: `src/lib/popGrid.ts`
- Test: `src/lib/popGrid.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { allPopped, bubblePosition, createGrid, flip, nextUnpopped, pop } from './popGrid'

describe('popGrid', () => {
  it('starts with nothing popped on side 0', () => {
    const g = createGrid(5, 5)
    expect(g.popped).toHaveLength(25)
    expect(g.popped.every((p) => !p)).toBe(true)
    expect(g.side).toBe(0)
  })

  it('pops one bubble without changing the original', () => {
    const g = createGrid(2, 2)
    const next = pop(g, 3)
    expect(next.popped).toEqual([false, false, false, true])
    expect(g.popped).toEqual([false, false, false, false])
  })

  it('returns the same grid for an already popped or out-of-range bubble', () => {
    const g = pop(createGrid(2, 2), 0)
    expect(pop(g, 0)).toBe(g)
    expect(pop(g, 99)).toBe(g)
    expect(pop(g, -1)).toBe(g)
  })

  it('knows when all are popped', () => {
    let g = createGrid(1, 2)
    g = pop(g, 0)
    expect(allPopped(g)).toBe(false)
    g = pop(g, 1)
    expect(allPopped(g)).toBe(true)
  })

  it('flip gives a fresh grid on the other side', () => {
    const g = flip(pop(pop(createGrid(1, 2), 0), 1))
    expect(g.side).toBe(1)
    expect(g.popped).toEqual([false, false])
    expect(flip(g).side).toBe(0)
  })

  it('finds the next unpopped bubble', () => {
    const g = pop(createGrid(1, 3), 0)
    expect(nextUnpopped(g)).toBe(1)
    expect(nextUnpopped(pop(pop(g, 1), 2))).toBe(-1)
  })

  it('centres bubble positions on the origin', () => {
    const g = createGrid(5, 5)
    expect(bubblePosition(g, 12, 0.6)).toEqual([0, 0])
    expect(bubblePosition(g, 0, 0.6)).toEqual([-1.2, -1.2])
    const [x, z] = bubblePosition(g, 24, 0.6)
    expect(x).toBeCloseTo(1.2)
    expect(z).toBeCloseTo(1.2)
  })
})
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm test -- src/lib/popGrid.test.ts`
Expected: FAIL. The module cannot be resolved.

- [ ] **Step 3: Implement `src/lib/popGrid.ts`**

```ts
export type PopGrid = {
  rows: number
  cols: number
  popped: boolean[]
  side: 0 | 1
}

export function createGrid(rows: number, cols: number, side: 0 | 1 = 0): PopGrid {
  return { rows, cols, popped: new Array(rows * cols).fill(false), side }
}

export function pop(g: PopGrid, i: number): PopGrid {
  if (i < 0 || i >= g.popped.length || g.popped[i]) return g
  const popped = g.popped.slice()
  popped[i] = true
  return { ...g, popped }
}

export function allPopped(g: PopGrid): boolean {
  return g.popped.every(Boolean)
}

export function flip(g: PopGrid): PopGrid {
  return createGrid(g.rows, g.cols, g.side === 0 ? 1 : 0)
}

export function nextUnpopped(g: PopGrid): number {
  return g.popped.indexOf(false)
}

/** [x, z] of bubble i, with the grid centred on the origin. */
export function bubblePosition(g: PopGrid, i: number, spacing: number): [number, number] {
  const row = Math.floor(i / g.cols)
  const col = i % g.cols
  return [(col - (g.cols - 1) / 2) * spacing, (row - (g.rows - 1) / 2) * spacing]
}
```

- [ ] **Step 4: Run tests and make sure they pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add pop-it grid state"
```

---

### Task 6: Slime texture checks and sound variation

**Files:**
- Create: `src/lib/soundVariation.ts`
- Test: `src/lib/slimeTextures.test.ts`, `src/lib/soundVariation.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/lib/slimeTextures.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { SOUND_NAMES } from '../audio/soundNames'
import { dampingRatio, SLIME, SLIME_TEXTURES } from './slimeTextures'

describe('slime textures', () => {
  it('has glossy, butter and crunchy in that order', () => {
    expect(SLIME_TEXTURES).toEqual(['glossy', 'butter', 'crunchy'])
  })

  it('glossy jiggles more than butter (lower damping ratio)', () => {
    expect(dampingRatio(SLIME.glossy)).toBeLessThan(dampingRatio(SLIME.butter))
  })

  it('crunchy is the stiffest and the only crunchy one', () => {
    expect(SLIME.crunchy.stiffness).toBeGreaterThan(SLIME.glossy.stiffness)
    expect(SLIME.crunchy.stiffness).toBeGreaterThan(SLIME.butter.stiffness)
    expect(SLIME.crunchy.crunch).toBe(1)
    expect(SLIME.glossy.crunch).toBe(0)
    expect(SLIME.butter.crunch).toBe(0)
  })

  it('only crunchy makes sound while dragging', () => {
    expect(SLIME.crunchy.sounds.drag.length).toBeGreaterThan(0)
    expect(SLIME.glossy.sounds.drag).toEqual([])
    expect(SLIME.butter.sounds.drag).toEqual([])
  })

  it('every texture has a press sound that exists', () => {
    for (const t of SLIME_TEXTURES) {
      expect(SLIME[t].sounds.press.length).toBeGreaterThan(0)
      for (const s of SLIME[t].sounds.press) expect(SOUND_NAMES).toContain(s)
    }
  })
})
```

`src/lib/soundVariation.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { pickOne, spinLoopParams, variation } from './soundVariation'
import { SPIN } from './spinnerPhysics'

describe('variation', () => {
  it('stays within ±8% pitch and 85–100% volume', () => {
    expect(variation(() => 0)).toEqual({ rate: 0.92, volume: 0.85 })
    const hi = variation(() => 0.999999)
    expect(hi.rate).toBeCloseTo(1.08, 4)
    expect(hi.volume).toBeCloseTo(1.0, 4)
  })
})

describe('pickOne', () => {
  it('picks by the random value and never goes out of range', () => {
    expect(pickOne(['a', 'b', 'c'], () => 0)).toBe('a')
    expect(pickOne(['a', 'b', 'c'], () => 0.5)).toBe('b')
    expect(pickOne(['a', 'b', 'c'], () => 0.999999)).toBe('c')
  })
})

describe('spinLoopParams', () => {
  it('is silent at rest', () => {
    expect(spinLoopParams(0)).toEqual({ rate: 0.6, volume: 0 })
  })
  it('is fastest and loudest at max speed', () => {
    expect(spinLoopParams(SPIN.maxOmega)).toEqual({ rate: 1.4, volume: 0.75 })
    expect(spinLoopParams(-SPIN.maxOmega * 2)).toEqual({ rate: 1.4, volume: 0.75 })
  })
})
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- src/lib`
Expected: `slimeTextures.test.ts` PASSES (its module exists from Task 2). `soundVariation.test.ts` FAILS because the module cannot be resolved.

- [ ] **Step 3: Implement `src/lib/soundVariation.ts`**

```ts
import { SPIN } from './spinnerPhysics'

export type Rand = () => number

/** Small random pitch and volume change so repeated sounds don't feel mechanical. */
export function variation(rand: Rand = Math.random) {
  return { rate: 0.92 + rand() * 0.16, volume: 0.85 + rand() * 0.15 }
}

export function pickOne<T>(items: readonly T[], rand: Rand = Math.random): T {
  return items[Math.floor(rand() * items.length) % items.length]
}

/** Spinner whirr: pitch and volume follow speed. */
export function spinLoopParams(omega: number) {
  const s = Math.min(Math.abs(omega) / SPIN.maxOmega, 1)
  return { rate: 0.6 + 0.8 * s, volume: s === 0 ? 0 : 0.15 + 0.6 * s }
}
```

- [ ] **Step 4: Run tests and make sure they pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add slime texture checks and sound variation"
```

---

### Task 7: Keyboard mapping and live state

**Files:**
- Create: `src/lib/keyboard.ts`, `src/state/live.ts`
- Test: `src/lib/keyboard.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { keyToAction } from './keyboard'

describe('keyToAction', () => {
  it('1/2/3 pick toys', () => {
    expect(keyToAction('1', 'spinner')).toEqual({ type: 'select', toy: 'slime' })
    expect(keyToAction('2', 'slime')).toEqual({ type: 'select', toy: 'popit' })
    expect(keyToAction('3', 'slime')).toEqual({ type: 'select', toy: 'spinner' })
  })

  it('arrows cycle and wrap', () => {
    expect(keyToAction('ArrowRight', 'slime')).toEqual({ type: 'select', toy: 'popit' })
    expect(keyToAction('ArrowRight', 'spinner')).toEqual({ type: 'select', toy: 'slime' })
    expect(keyToAction('ArrowLeft', 'slime')).toEqual({ type: 'select', toy: 'spinner' })
  })

  it('space is the primary action', () => {
    expect(keyToAction(' ', 'popit')).toEqual({ type: 'primary' })
  })

  it('ignores other keys', () => {
    expect(keyToAction('a', 'popit')).toBeNull()
    expect(keyToAction('4', 'popit')).toBeNull()
  })
})
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm test -- src/lib/keyboard.test.ts`
Expected: FAIL. The module cannot be resolved.

- [ ] **Step 3: Implement**

`src/lib/keyboard.ts`:
```ts
import { TOYS, type Toy } from './toys'

export type KeyAction = { type: 'select'; toy: Toy } | { type: 'primary' } | null

export function keyToAction(key: string, current: Toy): KeyAction {
  const n = Number(key)
  if (Number.isInteger(n) && n >= 1 && n <= TOYS.length) return { type: 'select', toy: TOYS[n - 1] }
  const i = TOYS.indexOf(current)
  if (key === 'ArrowRight') return { type: 'select', toy: TOYS[(i + 1) % TOYS.length] }
  if (key === 'ArrowLeft') return { type: 'select', toy: TOYS[(i - 1 + TOYS.length) % TOYS.length] }
  if (key === ' ') return { type: 'primary' }
  return null
}
```

`src/state/live.ts`:
```ts
import { create } from 'zustand'

type LiveState = {
  rpm: number
  /** Increments on each keyboard primary action; toys react to changes. */
  primaryTick: number
  /** Set when the frame rate drops; heavy effects (slime see-through) turn off. */
  lowQuality: boolean
  setRpm: (rpm: number) => void
  firePrimary: () => void
  setLowQuality: (low: boolean) => void
}

export const useLive = create<LiveState>()((set) => ({
  rpm: 0,
  primaryTick: 0,
  lowQuality: false,
  setRpm: (rpm) => set({ rpm }),
  firePrimary: () => set((s) => ({ primaryTick: s.primaryTick + 1 })),
  setLowQuality: (lowQuality) => set({ lowQuality }),
}))
```

- [ ] **Step 4: Run tests and make sure they pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add keyboard mapping and live state"
```

---

### Task 8: Sound playback and hooks

**Files:**
- Create: `src/audio/sounds.ts`, `src/hooks/useReducedMotion.ts`, `src/hooks/useKeyboard.ts`, `src/lib/pointer.ts`

These are thin wrappers around browser and Howler APIs, with no logic worth unit testing. They're checked in the browser in later tasks.

- [ ] **Step 1: Create `src/audio/sounds.ts`**

A missing file only logs a Howler `loaderror`. It never throws, so the app works before the samples exist (Task 15).

```ts
import { Howl, Howler } from 'howler'
import { SOUND_NAMES, type SoundName } from './soundNames'
import { pickOne, spinLoopParams, variation } from '../lib/soundVariation'

const howls = new Map<SoundName, Howl>()

function get(name: SoundName): Howl {
  let h = howls.get(name)
  if (!h) {
    h = new Howl({ src: [`/sounds/${name}.mp3`], preload: true, loop: name === 'spin-loop' })
    howls.set(name, h)
  }
  return h
}

export function preloadAll() {
  SOUND_NAMES.forEach(get)
}

export function setMuted(muted: boolean) {
  Howler.mute(muted)
}

export function play(name: SoundName, baseVolume = 1) {
  const h = get(name)
  const v = variation()
  const id = h.play()
  h.rate(v.rate, id)
  h.volume(v.volume * baseVolume, id)
}

export function playAny(names: readonly SoundName[], baseVolume = 1) {
  if (names.length > 0) play(pickOne(names), baseVolume)
}

let spinId: number | null = null

/** Starts, adjusts or stops the spinner whirr for the current angular velocity. */
export function updateSpinLoop(omega: number) {
  const h = get('spin-loop')
  const p = spinLoopParams(omega)
  if (p.volume === 0) {
    if (spinId !== null) {
      h.stop(spinId)
      spinId = null
    }
    return
  }
  if (spinId === null) spinId = h.play()
  h.rate(p.rate, spinId)
  h.volume(p.volume, spinId)
}
```

- [ ] **Step 2: Create `src/hooks/useReducedMotion.ts`**

```ts
import { useEffect, useState } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(QUERY).matches,
  )
  useEffect(() => {
    if (!window.matchMedia) return
    const m = window.matchMedia(QUERY)
    const onChange = () => setReduced(m.matches)
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [])
  return reduced
}
```

- [ ] **Step 3: Create `src/hooks/useKeyboard.ts`**

Space on a focused button is left to the button, so the dock stays keyboard usable.

```ts
import { useEffect } from 'react'
import { keyToAction } from '../lib/keyboard'
import { useApp } from '../state/store'
import { useLive } from '../state/live'

export function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (e.key === ' ' && target?.closest?.('button')) return
      const action = keyToAction(e.key, useApp.getState().toy)
      if (!action) return
      e.preventDefault()
      if (action.type === 'select') useApp.getState().setToy(action.toy)
      else useLive.getState().firePrimary()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
```

- [ ] **Step 4: Create `src/lib/pointer.ts`**

In React Three Fiber, pointer capture is only available on `event.target`, and its type doesn't expose it.

```ts
import type { ThreeEvent } from '@react-three/fiber'

type Capturable = {
  setPointerCapture(id: number): void
  releasePointerCapture(id: number): void
}

export function capturePointer(e: ThreeEvent<PointerEvent>) {
  ;(e.target as unknown as Capturable).setPointerCapture(e.pointerId)
}

export function releasePointer(e: ThreeEvent<PointerEvent>) {
  ;(e.target as unknown as Capturable).releasePointerCapture(e.pointerId)
}
```

- [ ] **Step 5: Type-check**

Run: `npx tsc -p .`
Expected: no output (no errors).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add sound playback, reduced motion, keyboard and pointer helpers"
```

---

### Task 9: Overlay UI components

**Files:**
- Create: `src/ui/Dock.tsx`, `src/ui/SoundToggle.tsx`, `src/ui/Hint.tsx`, `src/ui/TextureSwatches.tsx`, `src/ui/Rpm.tsx`
- Test: `src/ui/ui.test.tsx`

- [ ] **Step 1: Write the failing test `src/ui/ui.test.tsx`**

```tsx
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from '../state/store'
import { useLive } from '../state/live'
import { Dock } from './Dock'
import { Hint } from './Hint'
import { Rpm } from './Rpm'
import { SoundToggle } from './SoundToggle'
import { TextureSwatches } from './TextureSwatches'

beforeEach(() => {
  localStorage.clear()
  useApp.setState(useApp.getInitialState())
  useLive.setState({ rpm: 0, primaryTick: 0 })
})

describe('Dock', () => {
  it('shows three toys and marks the current one', () => {
    render(<Dock />)
    expect(screen.getAllByRole('button')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Slime' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('switches toy on click', () => {
    render(<Dock />)
    fireEvent.click(screen.getByRole('button', { name: 'Pop-it' }))
    expect(useApp.getState().toy).toBe('popit')
    expect(screen.getByRole('button', { name: 'Pop-it' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('SoundToggle', () => {
  it('starts off and toggles on', () => {
    render(<SoundToggle />)
    const btn = screen.getByRole('button', { name: 'sound off' })
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(btn)
    expect(useApp.getState().soundOn).toBe(true)
    expect(screen.getByRole('button', { name: 'sound on' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Hint', () => {
  it('shows the current toy hint until it is seen', () => {
    render(<Hint />)
    const hint = screen.getByText('press and pull')
    expect(hint).toHaveAttribute('data-visible', 'true')
    act(() => useApp.getState().markHintSeen('slime'))
    expect(screen.getByText('press and pull')).toHaveAttribute('data-visible', 'false')
  })
})

describe('TextureSwatches', () => {
  it('shows three textures and switches on click', () => {
    render(<TextureSwatches />)
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByRole('radio', { name: 'Glossy' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Butter' }))
    expect(useApp.getState().slimeTexture).toBe('butter')
  })
})

describe('Rpm', () => {
  it('shows the live rpm', () => {
    render(<Rpm />)
    expect(screen.getByText('0 rpm')).toBeInTheDocument()
    act(() => useLive.getState().setRpm(312))
    expect(screen.getByText('312 rpm')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm test -- src/ui`
Expected: FAIL. The UI modules cannot be resolved.

- [ ] **Step 3: Implement the components**

`src/ui/Dock.tsx`:
```tsx
import type { ReactElement } from 'react'
import { TOY_META, TOYS, type Toy } from '../lib/toys'
import { useApp } from '../state/store'

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const }

const ICONS: Record<Toy, ReactElement> = {
  slime: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M4 16c0-4 3-7 8-7s8 3 8 7c0 2-2 3-8 3s-8-1-8-3z" />
    </svg>
  ),
  popit: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect {...stroke} x="4" y="4" width="16" height="16" rx="4" />
      {[8.5, 15.5].flatMap((x) => [8.5, 15.5].map((y) => <circle key={`${x}-${y}`} {...stroke} cx={x} cy={y} r="2" />))}
    </svg>
  ),
  spinner: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle {...stroke} cx="12" cy="12" r="2.2" />
      {[0, 120, 240].map((deg) => {
        const r = (deg - 90) * (Math.PI / 180)
        return <circle key={deg} {...stroke} cx={12 + Math.cos(r) * 6.5} cy={12 + Math.sin(r) * 6.5} r="3.2" />
      })}
    </svg>
  ),
}

export function Dock() {
  const toy = useApp((s) => s.toy)
  const setToy = useApp((s) => s.setToy)
  return (
    <nav className="dock" aria-label="Toys">
      {TOYS.map((t) => (
        <button
          key={t}
          type="button"
          className="dock-btn"
          aria-label={TOY_META[t].label}
          aria-pressed={t === toy}
          onClick={() => setToy(t)}
        >
          {ICONS[t]}
        </button>
      ))}
    </nav>
  )
}
```

`src/ui/SoundToggle.tsx`:
```tsx
import { useApp } from '../state/store'

export function SoundToggle() {
  const soundOn = useApp((s) => s.soundOn)
  const toggle = useApp((s) => s.toggleSound)
  return (
    <button type="button" className="sound-toggle" aria-pressed={soundOn} onClick={toggle}>
      {soundOn ? 'sound on' : 'sound off'}
    </button>
  )
}
```

`src/ui/Hint.tsx`:
```tsx
import { TOY_META } from '../lib/toys'
import { useApp } from '../state/store'

export function Hint() {
  const toy = useApp((s) => s.toy)
  const seen = useApp((s) => s.hintsSeen[toy])
  return (
    <p className="hint" data-visible={!seen} aria-hidden={seen}>
      {TOY_META[toy].hint}
    </p>
  )
}
```

`src/ui/TextureSwatches.tsx`:
```tsx
import { SLIME, SLIME_TEXTURES } from '../lib/slimeTextures'
import { useApp } from '../state/store'

export function TextureSwatches() {
  const current = useApp((s) => s.slimeTexture)
  const setTexture = useApp((s) => s.setSlimeTexture)
  return (
    <div className="swatches" role="radiogroup" aria-label="Slime texture">
      {SLIME_TEXTURES.map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={t === current}
          aria-label={SLIME[t].label}
          className="swatch"
          style={{ backgroundColor: SLIME[t].color }}
          onClick={() => setTexture(t)}
        />
      ))}
    </div>
  )
}
```

`src/ui/Rpm.tsx`:
```tsx
import { useLive } from '../state/live'

export function Rpm() {
  const rpm = useLive((s) => s.rpm)
  return <p className="rpm">{rpm} rpm</p>
}
```

- [ ] **Step 4: Run tests and make sure they pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add dock, sound toggle, hint, swatches and rpm"
```

---

### Task 10: Stage, app layout and styles

**Files:**
- Create: `src/scene/Stage.tsx`, `src/scene/ToyMount.tsx`, `src/scene/ToyView.tsx`
- Modify (replace): `src/App.tsx`, `src/styles.css`, `src/App.test.tsx`

`ToyView` renders nothing until Tasks 11 to 13 add each toy, so you can check the stage and UI first.

- [ ] **Step 1: Create `src/scene/Stage.tsx`**

All toys sit on the "desk" plane y = 0. The camera looks down at 50° and backs off far enough to fit 4.2 × 3.6 world units on any screen shape.

```tsx
import { useEffect, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { cameraDistance } from '../lib/camera'
import { pickDpr } from '../lib/quality'
import { TOY_META, type Toy } from '../lib/toys'
import { useLive } from '../state/live'

const FOV = 35
const ELEVATION = THREE.MathUtils.degToRad(50)
const FIT_W = 4.2
const FIT_H = 3.6
const LOOK_AT = new THREE.Vector3(0, 0.3, 0)

function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const d = cameraDistance(camera.fov, size.width / size.height, FIT_W, FIT_H)
    camera.position.set(0, LOOK_AT.y + Math.sin(ELEVATION) * d, Math.cos(ELEVATION) * d)
    camera.lookAt(LOOK_AT)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size, invalidate])
  return null
}

export function Stage({ toy, children }: { toy: Toy; children: ReactNode }) {
  const [dpr, setDpr] = useState(() =>
    pickDpr({ devicePixelRatio: window.devicePixelRatio, hardwareConcurrency: navigator.hardwareConcurrency }),
  )
  const setLowQuality = useLive((s) => s.setLowQuality)
  return (
    <Canvas
      className="stage"
      frameloop="demand"
      dpr={dpr}
      camera={{ fov: FOV, near: 0.1, far: 100, position: [0, 4, 4] }}
      gl={{ antialias: true }}
    >
      {/* A real scene background, not a transparent canvas: see-through materials sample it. */}
      <color attach="background" args={[TOY_META[toy].tint]} />
      <PerformanceMonitor
        onDecline={() => {
          setDpr([1, 1])
          setLowQuality(true)
        }}
      />
      <CameraRig />
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 6, 4]} intensity={1.1} />
      {/* Soft studio: a large key softbox, a fill, a rim, and a thin strip for crisp highlights on glossy and metal. */}
      <Environment resolution={512}>
        <Lightformer form="rect" intensity={2.2} position={[0, 5, 3]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[-5, 2, 1]} scale={[3, 5, 1]} />
        <Lightformer form="rect" intensity={0.6} position={[5, 2, -2]} scale={[3, 5, 1]} />
        <Lightformer form="rect" intensity={3} position={[2.5, 3, 3]} scale={[0.3, 4, 1]} />
        <Lightformer form="ring" intensity={0.6} position={[0, 6, -4]} scale={3} />
      </Environment>
      {children}
      <ContactShadows key={`shadow-${toy}`} position={[0, 0, 0]} opacity={0.32} blur={2.6} scale={9} far={2.5} resolution={256} frames={1} />
    </Canvas>
  )
}
```

- [ ] **Step 2: Create `src/scene/ToyMount.tsx`**

```tsx
import { useEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { isSettled, stepSpring, type Spring } from '../lib/spring'
import { useReducedMotion } from '../hooks/useReducedMotion'

/** Soft scale-in when a toy appears. No scaling with reduced motion. */
export function ToyMount({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const group = useRef<THREE.Group>(null)
  const spring = useRef<Spring>({ value: reduced ? 1 : 0.85, velocity: 0 })
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => invalidate(), [invalidate])

  useFrame((state, dt) => {
    if (!group.current) return
    if (isSettled(spring.current, 1)) {
      group.current.scale.setScalar(1)
      return
    }
    spring.current = stepSpring(spring.current, 1, 170, 22, dt)
    group.current.scale.setScalar(spring.current.value)
    state.invalidate()
  })

  return <group ref={group}>{children}</group>
}
```

- [ ] **Step 3: Create `src/scene/ToyView.tsx`**

```tsx
import type { Toy } from '../lib/toys'

/** Tasks 11–13 replace each null with the real toy. */
export function ToyView({ toy }: { toy: Toy }) {
  switch (toy) {
    case 'slime':
      return null
    case 'popit':
      return null
    case 'spinner':
      return null
  }
}
```

- [ ] **Step 4: Replace `src/App.tsx`**

```tsx
import { useEffect } from 'react'
import { Stage } from './scene/Stage'
import { ToyMount } from './scene/ToyMount'
import { ToyView } from './scene/ToyView'
import { TOY_META } from './lib/toys'
import { useApp } from './state/store'
import { preloadAll, setMuted } from './audio/sounds'
import { useKeyboard } from './hooks/useKeyboard'
import { Dock } from './ui/Dock'
import { Hint } from './ui/Hint'
import { Rpm } from './ui/Rpm'
import { SoundToggle } from './ui/SoundToggle'
import { TextureSwatches } from './ui/TextureSwatches'

export function App() {
  const toy = useApp((s) => s.toy)
  const soundOn = useApp((s) => s.soundOn)

  useKeyboard()

  useEffect(() => {
    setMuted(!soundOn)
    if (soundOn) preloadAll()
  }, [soundOn])

  useEffect(() => {
    document.body.style.backgroundColor = TOY_META[toy].tint
  }, [toy])

  return (
    <div className="app">
      <Stage toy={toy}>
        <ToyMount key={toy}>
          <ToyView toy={toy} />
        </ToyMount>
      </Stage>
      <header className="top">
        <span className="wordmark">still</span>
        <SoundToggle />
      </header>
      <Hint />
      {toy === 'spinner' && <Rpm />}
      <footer className="bottom">
        {toy === 'slime' && <TextureSwatches />}
        <Dock />
      </footer>
    </div>
  )
}
```

- [ ] **Step 5: Update `src/App.test.tsx`**

jsdom has no WebGL, so mock the stage in this test.

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./scene/Stage', () => ({ Stage: () => null }))
vi.mock('./audio/sounds', () => ({
  setMuted: vi.fn(),
  preloadAll: vi.fn(),
  play: vi.fn(),
  playAny: vi.fn(),
  updateSpinLoop: vi.fn(),
}))

import { App } from './App'

describe('App', () => {
  it('shows the wordmark, sound toggle and dock', () => {
    render(<App />)
    expect(screen.getByText('still')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sound' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Toys' })).toBeInTheDocument()
  })

  it('shows slime swatches only on slime', () => {
    render(<App />)
    expect(screen.getByRole('group', { name: 'Slime texture' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 6: Replace `src/styles.css`**

```css
:root {
  --ink: #3b3a36;
  --ink-soft: rgba(59, 58, 54, 0.55);
  --ink-faint: rgba(59, 58, 54, 0.18);
  --font: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

* { box-sizing: border-box; }

html, body, #root { height: 100%; margin: 0; }

body {
  background: #f3efe8;
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
  letter-spacing: 0.01em;
  overflow: hidden;
  overscroll-behavior: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 600ms ease;
}

.app { position: fixed; inset: 0; }

.stage {
  position: absolute !important;
  inset: 0;
  touch-action: none;
}

.top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: max(16px, env(safe-area-inset-top)) 20px 0;
  pointer-events: none;
}

.top > * { pointer-events: auto; }

.wordmark { font-weight: 500; letter-spacing: 0.04em; color: var(--ink-soft); }

button {
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
}

button:focus-visible { outline: 1.5px solid var(--ink); outline-offset: 3px; border-radius: 999px; }

.sound-toggle { color: var(--ink-soft); padding: 10px 0 10px 12px; }
.sound-toggle[aria-pressed='true'] { color: var(--ink); }

.hint {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(max(20px, env(safe-area-inset-bottom)) + 104px);
  margin: 0;
  text-align: center;
  color: var(--ink-soft);
  pointer-events: none;
  transition: opacity 600ms ease;
}
.hint[data-visible='false'] { opacity: 0; }

.rpm {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(max(16px, env(safe-area-inset-top)) + 44px);
  margin: 0;
  text-align: center;
  color: var(--ink-soft);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.bottom {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding-bottom: max(20px, env(safe-area-inset-bottom));
  pointer-events: none;
}
.bottom > * { pointer-events: auto; }

.dock { display: flex; gap: 8px; }

.dock-btn {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  color: var(--ink-soft);
  border-radius: 999px;
  position: relative;
}
.dock-btn svg { width: 24px; height: 24px; }
.dock-btn[aria-pressed='true'] { color: var(--ink); }
.dock-btn[aria-pressed='true']::after {
  content: '';
  position: absolute;
  bottom: 4px;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--ink);
}

.swatches { display: flex; gap: 2px; }

/* 44px touch target with a 22px colour dot drawn inside. */
.swatch {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 999px;
}
.swatch::before {
  content: '';
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--swatch);
  box-shadow: inset 0 0 0 1px var(--ink-faint);
}
.swatch[aria-pressed='true']::before { box-shadow: inset 0 0 0 1px var(--ink-faint), 0 0 0 1.5px #fff, 0 0 0 2.5px var(--ink); }

.sound-toggle { min-height: 44px; }

@media (prefers-reduced-motion: reduce) {
  body, .hint { transition: none; }
}
```

- [ ] **Step 7: Run tests and type-check**

Run: `npm test && npx tsc -p .`
Expected: all tests PASS and tsc prints nothing.

- [ ] **Step 8: Check it in the browser**

Run: `npm run dev`, then open http://localhost:5173.
Expected:
- An off-white page with "still" top left and "sound off" top right.
- Three thin dock icons at the bottom, with a dot under the current one.
- Glossy / butter / crunchy swatches above the dock on slime.
- Clicking dock icons changes the background tint slightly and swaps the hint text. On spinner, "0 rpm" appears.
- The browser console has no errors.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: add stage, toy mount and app layout"
```

---

### Task 11: Spinner toy

**Files:**
- Create: `src/toys/spinner/Spinner.tsx`
- Modify: `src/scene/ToyView.tsx`

- [ ] **Step 1: Create `src/toys/spinner/Spinner.tsx`**

The spinner lies flat on the desk and spins around Y.
- **Drag:** it follows your finger.
- **Release:** it keeps the flick's speed.
- **Grab:** it stops. A tap is a grab with no movement, so it stops too.
- **Space:** adds speed.

The faint disc fades in with speed, as a cheap motion-blur trail.

```tsx
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { angleDelta, clampOmega, flickOmega, omegaToRpm, stepSpin, type AngleSample } from '../../lib/spinnerPhysics'
import { capturePointer, releasePointer } from '../../lib/pointer'
import { updateSpinLoop } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'

const HEIGHT = 0.3
const LOBE_DIST = 0.85
const LOBE_ANGLES = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]
const TOP_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HEIGHT)
const KEY_BOOST = 15

const now = () => performance.now() / 1000

export function Spinner() {
  const group = useRef<THREE.Group>(null)
  const trail = useRef<THREE.MeshBasicMaterial>(null)
  const omega = useRef(0)
  const dragging = useRef(false)
  const samples = useRef<AngleSample[]>([])
  const lastRpm = useRef(-1)
  const hit = useMemo(() => new THREE.Vector3(), [])
  const invalidate = useThree((s) => s.invalidate)
  const setRpm = useLive((s) => s.setRpm)
  const primaryTick = useLive((s) => s.primaryTick)
  const markHintSeen = useApp((s) => s.markHintSeen)
  const firstTick = useRef(primaryTick)

  const angleAt = (e: ThreeEvent<PointerEvent>) =>
    e.ray.intersectPlane(TOP_PLANE, hit) ? Math.atan2(-hit.z, hit.x) : null

  const publishRpm = (o: number) => {
    const rpm = omegaToRpm(o)
    if (rpm !== lastRpm.current) {
      lastRpm.current = rpm
      setRpm(rpm)
    }
  }

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const a = angleAt(e)
    if (a === null) return
    capturePointer(e)
    dragging.current = true
    omega.current = 0
    samples.current = [{ t: now(), angle: a }]
    markHintSeen('spinner')
    updateSpinLoop(0)
    publishRpm(0)
    invalidate()
  }

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging.current || !group.current) return
    const a = angleAt(e)
    if (a === null) return
    const last = samples.current[samples.current.length - 1]
    group.current.rotation.y += angleDelta(last.angle, a)
    const t = now()
    samples.current.push({ t, angle: a })
    samples.current = samples.current.filter((s) => t - s.t <= 0.2)
    invalidate()
  }

  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging.current) return
    releasePointer(e)
    dragging.current = false
    omega.current = flickOmega(samples.current, now())
    invalidate()
  }

  useEffect(() => {
    if (primaryTick === firstTick.current) return
    omega.current = clampOmega(omega.current + KEY_BOOST * (Math.sign(omega.current) || 1))
    markHintSeen('spinner')
    invalidate()
  }, [primaryTick, invalidate, markHintSeen])

  useEffect(
    () => () => {
      updateSpinLoop(0)
      setRpm(0)
    },
    [setRpm],
  )

  useFrame((state, dt) => {
    if (!group.current || dragging.current) return
    if (omega.current === 0) {
      if (trail.current) trail.current.opacity = 0
      return
    }
    const t = Math.min(dt, 0.1)
    omega.current = stepSpin(omega.current, t)
    group.current.rotation.y += omega.current * t
    if (trail.current) trail.current.opacity = Math.min(Math.abs(omega.current) / 40, 1) * 0.22
    publishRpm(omega.current)
    updateSpinLoop(omega.current)
    state.invalidate()
  })

  return (
    <group onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <group ref={group} position={[0, HEIGHT / 2, 0]}>
        <mesh>
          <cylinderGeometry args={[0.5, 0.5, HEIGHT, 48]} />
          <meshPhysicalMaterial color="#9fb3c8" metalness={0.85} roughness={0.32} clearcoat={0.3} clearcoatRoughness={0.4} />
        </mesh>
        {LOBE_ANGLES.map((a) => (
          <group key={a} position={[Math.cos(a) * LOBE_DIST, 0, -Math.sin(a) * LOBE_DIST]}>
            <mesh>
              <cylinderGeometry args={[0.55, 0.55, HEIGHT, 48]} />
              <meshPhysicalMaterial color="#9fb3c8" metalness={0.85} roughness={0.32} clearcoat={0.3} clearcoatRoughness={0.4} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.3, 0.3, HEIGHT + 0.02, 40]} />
              <meshStandardMaterial color="#dfe3e7" roughness={0.12} metalness={1} />
            </mesh>
          </group>
        ))}
        {LOBE_ANGLES.map((a) => (
          <RoundedBox
            key={`arm-${a}`}
            args={[LOBE_DIST, HEIGHT * 0.9, 0.5]}
            radius={0.08}
            smoothness={3}
            position={[(Math.cos(a) * LOBE_DIST) / 2, 0, (-Math.sin(a) * LOBE_DIST) / 2]}
            rotation={[0, a, 0]}
          >
            <meshPhysicalMaterial color="#9fb3c8" metalness={0.85} roughness={0.32} clearcoat={0.3} clearcoatRoughness={0.4} />
          </RoundedBox>
        ))}
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.28, 0.28, HEIGHT + 0.06, 40]} />
          <meshPhysicalMaterial color="#e9e4dc" roughness={0.3} clearcoat={1} clearcoatRoughness={0.15} />
        </mesh>
      </group>
      <mesh position={[0, HEIGHT + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[LOBE_DIST + 0.55, 64]} />
        <meshBasicMaterial ref={trail} color="#9fb3c8" transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}
```

- [ ] **Step 2: Wire it into `src/scene/ToyView.tsx`**

```tsx
import type { Toy } from '../lib/toys'
import { Spinner } from '../toys/spinner/Spinner'

/** Tasks 12–13 replace the remaining nulls with the real toys. */
export function ToyView({ toy }: { toy: Toy }) {
  switch (toy) {
    case 'slime':
      return null
    case 'popit':
      return null
    case 'spinner':
      return <Spinner />
  }
}
```

- [ ] **Step 3: Type-check and run tests**

Run: `npx tsc -p . && npm test`
Expected: no tsc output, and all tests PASS.

- [ ] **Step 4: Check it in the browser**

With `npm run dev` running, open http://localhost:5173 and pick the spinner in the dock. Check:
- A three-lobed spinner in dusty-blue anodised metal sits on the desk with a soft shadow. Its chrome weights mirror the studio lights, and its cream centre cap has a glossy coat.
- Dragging rotates it with your finger or mouse. A flick keeps it spinning and the rpm counts down smoothly. It stops on its own after roughly 30 to 60 seconds for a strong flick.
- Pressing on it while it spins stops it.
- The "flick to spin" hint fades after the first touch and stays gone after reload.
- In Chrome DevTools → Performance, record 5 s with the spinner at rest. There are no animation frames, so rendering is idle.
- In DevTools device mode at 390×844, the whole spinner is visible above the dock.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add spinner toy"
```

---

### Task 12: Pop-it toy

**Files:**
- Create: `src/toys/popit/PopIt.tsx`
- Modify: `src/scene/ToyView.tsx`

- [ ] **Step 1: Create `src/toys/popit/PopIt.tsx`**

Each bubble has a dome on both faces. Popping flattens the top dome and pushes out the bottom one, like the real toy.

When everything is popped, the sheet lifts and rotates 180° on X. After that rotation, all the pushed-out domes face up, so it looks fresh. At that moment the grid resets to unpopped and the rotation goes back to 0, which looks identical. Bubbles are keyed by `grid.side`, so they remount without animating.

With reduced motion, it resets straight away without the flip animation.

```tsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { allPopped, bubblePosition, createGrid, flip, nextUnpopped, pop, type PopGrid } from '../../lib/popGrid'
import { isSettled, stepSpring, type Spring } from '../../lib/spring'
import { play, playAny } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'

const ROWS = 5
const COLS = 5
const SPACING = 0.6
const SIZE = 3.2
const THICK = 0.2
const DOME_UP = 0.7
const DOME_FLAT = 0.12
const FLIP_DELAY_MS = 350
const COLOR = '#a9bfa8'

const DOME = new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)

type BubbleProps = {
  x: number
  z: number
  popped: boolean
  material: THREE.Material
  onDown: () => void
  onEnter: () => void
}

function Bubble({ x, z, popped, material, onDown, onEnter }: BubbleProps) {
  const top = useRef<THREE.Mesh>(null)
  const bottom = useRef<THREE.Mesh>(null)
  const spring = useRef<Spring>({ value: popped ? 1 : 0, velocity: 0 })
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => invalidate(), [popped, invalidate])

  useFrame((state, dt) => {
    const target = popped ? 1 : 0
    if (isSettled(spring.current, target)) spring.current = { value: target, velocity: 0 }
    else {
      spring.current = stepSpring(spring.current, target, 420, 20, dt)
      state.invalidate()
    }
    const p = spring.current.value
    if (top.current) top.current.scale.y = DOME_UP + (DOME_FLAT - DOME_UP) * p
    if (bottom.current) bottom.current.scale.y = DOME_FLAT + (DOME_UP - DOME_FLAT) * p
  })

  const down = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    onDown()
  }

  return (
    <group position={[x, 0, z]}>
      <mesh ref={top} geometry={DOME} material={material} position={[0, THICK, 0]} onPointerDown={down} onPointerEnter={onEnter} />
      <mesh ref={bottom} geometry={DOME} material={material} rotation={[Math.PI, 0, 0]} />
    </group>
  )
}

export function PopIt() {
  const [grid, setGrid] = useState<PopGrid>(() => createGrid(ROWS, COLS))
  const gridRef = useRef(grid)
  gridRef.current = grid
  const pointerDown = useRef(false)
  const flipping = useRef(false)
  const flipSpring = useRef<Spring>({ value: 0, velocity: 0 })
  const flipTarget = useRef(0)
  const lift = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const timer = useRef<number | undefined>(undefined)
  const reduced = useReducedMotion()
  const invalidate = useThree((s) => s.invalidate)
  const markHintSeen = useApp((s) => s.markHintSeen)
  const primaryTick = useLive((s) => s.primaryTick)
  const lastTick = useRef(primaryTick)

  // Soft-touch silicone: mid roughness, a faint fabric-like sheen and a very soft clearcoat.
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: COLOR,
        roughness: 0.42,
        sheen: 0.6,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color('#ffffff'),
        clearcoat: 0.25,
        clearcoatRoughness: 0.6,
      }),
    [],
  )
  useEffect(() => () => material.dispose(), [material])

  const finishFlip = useCallback(() => {
    flipping.current = false
    flipSpring.current = { value: 0, velocity: 0 }
    flipTarget.current = 0
    if (spin.current) spin.current.rotation.x = 0
    if (lift.current) lift.current.position.y = 0
    const next = flip(gridRef.current)
    gridRef.current = next
    setGrid(next)
    invalidate()
  }, [invalidate])

  const startFlip = useCallback(() => {
    flipping.current = true
    timer.current = window.setTimeout(() => {
      play('flip')
      if (reduced) finishFlip()
      else {
        flipTarget.current = Math.PI
        invalidate()
      }
    }, FLIP_DELAY_MS)
  }, [reduced, finishFlip, invalidate])

  const doPop = useCallback(
    (i: number) => {
      if (flipping.current) return
      const g = gridRef.current
      const next = pop(g, i)
      if (next === g) return
      gridRef.current = next
      setGrid(next)
      playAny(['pop-1', 'pop-2', 'pop-3'])
      markHintSeen('popit')
      if (allPopped(next)) startFlip()
    },
    [markHintSeen, startFlip],
  )

  useEffect(() => {
    const up = () => {
      pointerDown.current = false
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    doPop(nextUnpopped(gridRef.current))
  }, [primaryTick, doPop])

  useFrame((state, dt) => {
    if (flipTarget.current === 0) return
    flipSpring.current = stepSpring(flipSpring.current, flipTarget.current, 60, 11, dt)
    const v = flipSpring.current.value
    if (spin.current) spin.current.rotation.x = v
    if (lift.current) lift.current.position.y = Math.sin(Math.min(Math.max(v / Math.PI, 0), 1) * Math.PI) * 0.8
    if (isSettled(flipSpring.current, flipTarget.current, 0.01)) finishFlip()
    else state.invalidate()
  })

  return (
    <group ref={lift} onPointerDown={() => (pointerDown.current = true)}>
      <group position={[0, THICK / 2, 0]}>
        <group ref={spin}>
          <group position={[0, -THICK / 2, 0]}>
            <RoundedBox args={[SIZE, THICK, SIZE]} radius={0.08} smoothness={4} position={[0, THICK / 2, 0]} material={material} />
            {grid.popped.map((popped, i) => {
              const [x, z] = bubblePosition(grid, i, SPACING)
              return (
                <Bubble
                  key={`${grid.side}-${i}`}
                  x={x}
                  z={z}
                  popped={popped}
                  material={material}
                  onDown={() => {
                    pointerDown.current = true
                    doPop(i)
                  }}
                  onEnter={() => {
                    if (pointerDown.current) doPop(i)
                  }}
                />
              )
            })}
          </group>
        </group>
      </group>
    </group>
  )
}
```

- [ ] **Step 2: Wire it into `src/scene/ToyView.tsx`**

```tsx
import type { Toy } from '../lib/toys'
import { PopIt } from '../toys/popit/PopIt'
import { Spinner } from '../toys/spinner/Spinner'

/** Task 13 replaces the slime null with the real toy. */
export function ToyView({ toy }: { toy: Toy }) {
  switch (toy) {
    case 'slime':
      return null
    case 'popit':
      return <PopIt />
    case 'spinner':
      return <Spinner />
  }
}
```

- [ ] **Step 3: Type-check and run tests**

Run: `npx tsc -p . && npm test`
Expected: no tsc output, and all tests PASS.

- [ ] **Step 4: Check it in the browser**

Pick the pop-it. Check:
- A sage 5×5 pop-it sits on the desk.
- Tapping a bubble flattens it with a tiny overshoot.
- Pressing and dragging across a row pops each bubble you pass over.
- After the last bubble, it pauses briefly, then lifts, turns over and settles. All bubbles look full again with no visible jump, and popping works again.
- Space pops the next bubble.
- With macOS "Reduce motion" on, finishing the grid resets it straight away with no flip.
- In DevTools device mode at 390×844, the whole pop-it is visible.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: add pop-it toy"
```

---

### Task 13: Slime toy

**Files:**
- Create: `src/toys/slime/slimeMaterial.ts`, `src/toys/slime/Slime.tsx`
- Modify: `src/lib/slimeTextures.ts`, `src/lib/slimeTextures.test.ts`, `src/scene/ToyView.tsx`

- [ ] **Step 0a: Add a test for how see-through each texture is**

Append this to `src/lib/slimeTextures.test.ts`, inside the existing `describe('slime textures', ...)` block:

```ts
  it('glossy is see-through, crunchy partly, butter opaque', () => {
    expect(SLIME.glossy.transmission).toBeGreaterThan(SLIME.crunchy.transmission)
    expect(SLIME.crunchy.transmission).toBeGreaterThan(0)
    expect(SLIME.butter.transmission).toBe(0)
    for (const t of SLIME_TEXTURES) {
      expect(SLIME[t].ior).toBeGreaterThanOrEqual(1)
      expect(SLIME[t].thickness).toBeGreaterThanOrEqual(0)
    }
  })
```

Run: `npm test -- src/lib/slimeTextures.test.ts`
Expected: FAIL. `transmission` is undefined, and TypeScript in the editor flags the unknown property.

- [ ] **Step 0b: Add see-through fields to `src/lib/slimeTextures.ts`**

Add these three fields to the `SlimeParams` type, right after `clearcoat: number`:
```ts
  /** 0 = opaque, 1 = fully see-through jelly. */
  transmission: number
  /** How thick the see-through body reads, in world units (affects tint and refraction). */
  thickness: number
  /** Index of refraction: 1.33 is water, 1.5 is glass. */
  ior: number
```

Then add the values to each texture, right after its `clearcoat` line:
- glossy: `transmission: 0.92, thickness: 1.2, ior: 1.38,`
- butter: `transmission: 0, thickness: 0, ior: 1.4,`
- crunchy: `transmission: 0.35, thickness: 0.8, ior: 1.4,`

Run: `npm test && npx tsc -p .`
Expected: all tests PASS, and tsc prints nothing.

- [ ] **Step 1: Create `src/toys/slime/slimeMaterial.ts`**

This patches `MeshPhysicalMaterial` so the vertex shader:
- dents the surface around the press point,
- pulls it toward the stretch vector, and
- adds small bumps for crunchy.

The normals are tilted to match the dent, so the lighting follows the deformation. With displacement `p' = p − n·D·f(p)`, the new normal is about `n + D·∇f` (tangential part).

```ts
import * as THREE from 'three'
import type { SlimeParams } from '../../lib/slimeTextures'

export type SlimeUniforms = {
  uPress: { value: THREE.Vector3 }
  uDepth: { value: number }
  uStretch: { value: THREE.Vector3 }
  uRadius: { value: number }
  uCrunch: { value: number }
}

export function createSlimeUniforms(): SlimeUniforms {
  return {
    uPress: { value: new THREE.Vector3(0, 100, 0) },
    uDepth: { value: 0 },
    uStretch: { value: new THREE.Vector3() },
    uRadius: { value: 0.55 },
    uCrunch: { value: 0 },
  }
}

const HEAD = /* glsl */ `
#include <common>
uniform vec3 uPress;
uniform float uDepth;
uniform vec3 uStretch;
uniform float uRadius;
uniform float uCrunch;
float slimeFalloff(vec3 p) {
  vec3 d = p - uPress;
  return exp(-dot(d, d) / (uRadius * uRadius));
}
`

const NORMAL = /* glsl */ `
#include <beginnormal_vertex>
float sF = slimeFalloff(position);
vec3 sG = (-2.0 / (uRadius * uRadius)) * sF * (position - uPress);
vec3 sGT = sG - dot(sG, objectNormal) * objectNormal;
objectNormal = normalize(objectNormal + uDepth * sGT);
`

const BEGIN = /* glsl */ `
#include <begin_vertex>
float sBump = sin(position.x * 23.0) * sin(position.y * 19.0) * sin(position.z * 21.0);
transformed += normal * sBump * 0.02 * uCrunch;
transformed -= normal * uDepth * sF;
transformed += uStretch * sF;
`

export function createSlimeMaterial(uniforms: SlimeUniforms, p: SlimeParams): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: p.color,
    roughness: p.roughness,
    clearcoat: p.clearcoat,
    clearcoatRoughness: 0.15,
    // See-through jelly: three's own transmission uses this same vertex shader, so the dent deforms it too.
    transmission: p.transmission,
    thickness: p.thickness,
    ior: p.ior,
    attenuationColor: new THREE.Color(p.color),
    attenuationDistance: 1.2,
  })
  uniforms.uRadius.value = p.radius
  uniforms.uCrunch.value = p.crunch
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', HEAD)
      .replace('#include <beginnormal_vertex>', NORMAL)
      .replace('#include <begin_vertex>', BEGIN)
  }
  return m
}
```

- [ ] **Step 2: Create `src/toys/slime/Slime.tsx`**

The slime is a flattened sphere sitting on the desk.
- **Hold:** the dent springs toward `maxDepth`.
- **Drag:** stretches across the desk plane and lifts a little, as if pulled.
- **Release:** the dent and stretch spring back, with the texture's stiffness and damping deciding the jiggle.
- **Quick tap (poke):** kicks the dent's velocity.
- **Texture switch:** colour, roughness, clearcoat, see-through amount, thickness, crunch and radius morph over 0.4 s.
- **Low quality:** when the frame rate drops, the see-through amount morphs to 0 and the slime stays shiny.

```tsx
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { SLIME, type SlimeParams } from '../../lib/slimeTextures'
import { isSettled, stepSpring, type Spring } from '../../lib/spring'
import { capturePointer, releasePointer } from '../../lib/pointer'
import { play, playAny } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import { createSlimeMaterial, createSlimeUniforms, type SlimeUniforms } from './slimeMaterial'

const RADIUS = 1.25
const SQUASH = 0.45
const POKE_MS = 180
const POKE_KICK = 3
const MORPH_S = 0.4
const LIFT = 0.4
const CRUNCH_GAP_MS = 110
const CRUNCH_DIST = 0.08
const UP = new THREE.Vector3(0, 1, 0)

type Look = {
  color: THREE.Color
  roughness: number
  clearcoat: number
  transmission: number
  thickness: number
  crunch: number
  radius: number
}

function lookOf(m: THREE.MeshPhysicalMaterial, u: SlimeUniforms): Look {
  return {
    color: m.color.clone(),
    roughness: m.roughness,
    clearcoat: m.clearcoat,
    transmission: m.transmission,
    thickness: m.thickness,
    crunch: u.uCrunch.value,
    radius: u.uRadius.value,
  }
}

/** Low quality drops the see-through effect (the costliest part) and keeps the rest. */
function lookFrom(p: SlimeParams, lowQuality: boolean): Look {
  return {
    color: new THREE.Color(p.color),
    roughness: p.roughness,
    clearcoat: p.clearcoat,
    transmission: lowQuality ? 0 : p.transmission,
    thickness: p.thickness,
    crunch: p.crunch,
    radius: p.radius,
  }
}

const zero = (): Spring => ({ value: 0, velocity: 0 })

export function Slime() {
  const texture = useApp((s) => s.slimeTexture)
  const markHintSeen = useApp((s) => s.markHintSeen)
  const primaryTick = useLive((s) => s.primaryTick)
  const lastTick = useRef(primaryTick)
  const reduced = useReducedMotion()
  const invalidate = useThree((s) => s.invalidate)
  const mesh = useRef<THREE.Mesh>(null)

  const uniforms = useMemo(createSlimeUniforms, [])
  const material = useMemo(() => createSlimeMaterial(uniforms, SLIME[useApp.getState().slimeTexture]), [uniforms])
  useEffect(() => () => material.dispose(), [material])

  const depth = useRef<Spring>(zero())
  const stretch = useRef<[Spring, Spring, Spring]>([zero(), zero(), zero()])
  const stretchTarget = useRef(new THREE.Vector3())
  const pressing = useRef(false)
  const dragStart = useRef(new THREE.Vector3())
  const dragPlane = useRef(new THREE.Plane())
  const down = useRef({ t: 0, moved: 0 })
  const lastCrunch = useRef({ t: 0, pos: new THREE.Vector3() })
  const hit = useMemo(() => new THREE.Vector3(), [])

  const lowQuality = useLive((s) => s.lowQuality)
  const morph = useRef({ t: 1, from: lookOf(material, uniforms), to: lookFrom(SLIME[texture], lowQuality) })
  const isFirstLook = useRef(true)

  useEffect(() => {
    if (isFirstLook.current && !lowQuality) {
      isFirstLook.current = false
      return
    }
    isFirstLook.current = false
    morph.current = { t: 0, from: lookOf(material, uniforms), to: lookFrom(SLIME[texture], lowQuality) }
    invalidate()
  }, [texture, lowQuality, material, uniforms, invalidate])

  const params = () => SLIME[useApp.getState().slimeTexture]

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (!mesh.current) return
    e.stopPropagation()
    capturePointer(e)
    pressing.current = true
    uniforms.uPress.value.copy(mesh.current.worldToLocal(e.point.clone()))
    dragStart.current.copy(e.point)
    dragPlane.current.setFromNormalAndCoplanarPoint(UP, e.point)
    down.current = { t: performance.now(), moved: 0 }
    lastCrunch.current = { t: performance.now(), pos: e.point.clone() }
    stretchTarget.current.set(0, 0, 0)
    markHintSeen('slime')
    playAny(params().sounds.press)
    invalidate()
  }

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!pressing.current || !e.ray.intersectPlane(dragPlane.current, hit)) return
    const p = params()
    const d = hit.clone().sub(dragStart.current)
    d.y = 0
    const len = d.length()
    down.current.moved = Math.max(down.current.moved, len)
    if (len > p.stretchLimit) d.multiplyScalar(p.stretchLimit / len)
    d.y = d.length() * LIFT
    stretchTarget.current.set(d.x, d.y / SQUASH, d.z)

    const nowMs = performance.now()
    if (
      p.sounds.drag.length > 0 &&
      nowMs - lastCrunch.current.t > CRUNCH_GAP_MS &&
      hit.distanceTo(lastCrunch.current.pos) > CRUNCH_DIST
    ) {
      playAny(p.sounds.drag, 0.8)
      lastCrunch.current = { t: nowMs, pos: hit.clone() }
    }
    invalidate()
  }

  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!pressing.current) return
    releasePointer(e)
    pressing.current = false
    stretchTarget.current.set(0, 0, 0)
    const quick = performance.now() - down.current.t < POKE_MS && down.current.moved < 0.05
    if (quick) {
      depth.current.velocity += POKE_KICK
      play('poke')
    } else playAny(params().sounds.release)
    invalidate()
  }

  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    uniforms.uPress.value.set(0, RADIUS, 0)
    depth.current.velocity += POKE_KICK
    play('poke')
    markHintSeen('slime')
    invalidate()
  }, [primaryTick, uniforms, invalidate, markHintSeen])

  useFrame((state, dt) => {
    const p = params()

    depth.current = stepSpring(depth.current, pressing.current ? p.maxDepth : 0, p.stiffness, p.damping, dt)
    const target = stretchTarget.current
    const [sx, sy, sz] = stretch.current
    stretch.current = [
      stepSpring(sx, target.x, p.stiffness, p.damping, dt),
      stepSpring(sy, target.y, p.stiffness, p.damping, dt),
      stepSpring(sz, target.z, p.stiffness, p.damping, dt),
    ]
    uniforms.uDepth.value = depth.current.value
    uniforms.uStretch.value.set(stretch.current[0].value, stretch.current[1].value, stretch.current[2].value)

    const m = morph.current
    if (m.t < 1) {
      m.t = reduced ? 1 : Math.min(1, m.t + dt / MORPH_S)
      const k = m.t * m.t * (3 - 2 * m.t)
      material.color.copy(m.from.color).lerp(m.to.color, k)
      material.roughness = THREE.MathUtils.lerp(m.from.roughness, m.to.roughness, k)
      material.clearcoat = THREE.MathUtils.lerp(m.from.clearcoat, m.to.clearcoat, k)
      material.transmission = THREE.MathUtils.lerp(m.from.transmission, m.to.transmission, k)
      material.thickness = THREE.MathUtils.lerp(m.from.thickness, m.to.thickness, k)
      material.attenuationColor.copy(material.color)
      uniforms.uCrunch.value = THREE.MathUtils.lerp(m.from.crunch, m.to.crunch, k)
      uniforms.uRadius.value = THREE.MathUtils.lerp(m.from.radius, m.to.radius, k)
    }

    const moving =
      pressing.current ||
      m.t < 1 ||
      !isSettled(depth.current, 0) ||
      stretch.current.some((s) => !isSettled(s, 0))
    if (moving) state.invalidate()
  })

  return (
    <mesh
      ref={mesh}
      position={[0, RADIUS * SQUASH, 0]}
      scale={[1, SQUASH, 1]}
      material={material}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <sphereGeometry args={[RADIUS, 128, 64]} />
    </mesh>
  )
}
```

- [ ] **Step 3: Wire it into `src/scene/ToyView.tsx` (final version)**

```tsx
import type { Toy } from '../lib/toys'
import { PopIt } from '../toys/popit/PopIt'
import { Slime } from '../toys/slime/Slime'
import { Spinner } from '../toys/spinner/Spinner'

export function ToyView({ toy }: { toy: Toy }) {
  switch (toy) {
    case 'slime':
      return <Slime />
    case 'popit':
      return <PopIt />
    case 'spinner':
      return <Spinner />
  }
}
```

- [ ] **Step 4: Type-check and run tests**

Run: `npx tsc -p . && npm test`
Expected: no tsc output, and all tests PASS.

- [ ] **Step 5: Check it in the browser and tune**

Pick slime. Check each of these:
- **Glossy:** a see-through pale-blue jelly. The desk and its shadow show through it, tinted blue and slightly bent, with crisp highlights from the studio lights.
  - Holding a press sinks in, and the dent is lit correctly: the walls are shaded, not flat.
  - Dragging pulls a lobe outward and slightly up.
  - Letting go wobbles back a few times.
- **Butter:** an oat-coloured matte blob. It dents wider, and settles back slowly with almost no wobble.
- **Crunchy:** a bumpy surface that is stiffer. Dragging plays crunch sounds once Task 15 adds the samples.
- **Switching swatches:** the colour and finish morph smoothly instead of cutting.
- **Quick tap:** a small poke that bounces.
- **Space:** pokes the centre.
- **Idle:** after the slime settles, a DevTools Performance recording shows no frames.

If the feel is off, tune only the numbers in `SLIME` in `src/lib/slimeTextures.ts`, then re-run `npm test` so the texture rules (glossy jigglier than butter, crunchy stiffest) still hold.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: add slime toy with three textures"
```

---

### Task 14: Keyboard and accessibility check

**Files:**
- Modify: none, unless a check fails.

The keyboard hook was wired into `App` in Task 10, and each toy reacts to `primaryTick`. This task checks it all end to end.

- [ ] **Step 1: Keyboard**

With `npm run dev` open on desktop, check:
- 1, 2 and 3 switch to slime, pop-it and spinner.
- The left and right arrows cycle and wrap.
- Space pokes the slime, pops the next bubble and spins the spinner, with each press adding speed.
- Tab focuses the sound toggle, the swatches and the dock buttons, each with a visible outline. Space or Enter on a focused button activates that button, and does not also fire the toy action.

- [ ] **Step 2: Reduced motion**

Turn on macOS System Settings → Accessibility → Display → Reduce motion, then reload. Check:
- Switching toys pops in with no scale animation.
- The background tint changes instantly.
- Slime texture changes are instant.
- The pop-it resets without the flip.
- All interactions still work.

Turn Reduce motion off again afterwards.

- [ ] **Step 3: Contrast**

In DevTools, inspect the "sound off" text and the hint text. Check their contrast against the backgrounds (`#f3efe8`, `#eef1ec`, `#edf0f3`).
Expected: at least 4.5:1. If not, change `--ink-soft` in `src/styles.css` to `rgba(59, 58, 54, 0.72)` and check again.

- [ ] **Step 4: Commit any fixes**

```bash
git add -A
git commit -m "fix: accessibility pass"
```
(Skip this if nothing changed.)

---

### Task 15: Add the sound samples

**Files:**
- Create: `public/sounds/*.mp3` (13 files, named exactly as in `src/audio/soundNames.ts`), `public/sounds/ATTRIBUTION.md`

Downloading from Freesound needs the user's account and their OK. Ask the user before downloading anything. Use only CC0 samples, or CC-BY with attribution.

- [ ] **Step 1: Source one sample per name**

| File | Freesound search |
|---|---|
| `pop-1.mp3`, `pop-2.mp3`, `pop-3.mp3` | "pop it fidget pop", "bubble pop silicone" |
| `flip.mp3` | "silicone flip", "rubber flap soft" |
| `spin-loop.mp3` | "fidget spinner loop", "bearing whirr loop" (must loop cleanly) |
| `squish-glossy-1.mp3`, `squish-glossy-2.mp3` | "slime squish glossy", "wet slime" |
| `squish-butter-1.mp3`, `squish-butter-2.mp3` | "butter slime", "soft clay squish" |
| `crunch-1.mp3`, `crunch-2.mp3`, `crunch-3.mp3` | "crunchy slime", "foam crunch", "cereal crunch soft" |
| `poke.mp3` | "slime poke", "soft tap squish" |

Trim each one tight. Make them mono at 44.1 kHz, peak at −3 dB, and keep each under 100 KB. Fade the loop's ends so it loops without a click.

- [ ] **Step 2: Write `public/sounds/ATTRIBUTION.md`**

Add one line per file with the file name, Freesound URL, author and licence. For example:
```
pop-1.mp3: https://freesound.org/s/000000/ by author: CC0
```

- [ ] **Step 3: Check it in the browser**

Turn on "sound on" and play each toy. Check:
- Pops vary slightly in pitch.
- The spinner whirr rises and falls with the rpm and stops at 0.
- Each slime texture sounds different, and crunchy crunches while you drag.
- "sound off" mutes everything.
- After a reload, the sound setting is remembered.
- The console has no `loaderror` messages.

- [ ] **Step 4: Commit**

```bash
git add public/sounds
git commit -m "feat: add sound samples"
```

---

### Task 16: Performance check on phones

**Files:**
- Modify: only if a check fails.

- [ ] **Step 1: Production build**

Run: `npm run build && npm run preview -- --host`
Expected: the build succeeds and the preview prints a LAN URL.

- [ ] **Step 2: Phone checks**

Open the LAN URL on an iPhone from about 3 years ago and on a mid-range Android phone, if you have them. Otherwise use Chrome DevTools with 4× CPU throttling and the 390×844 viewport. Check:
- Interactions feel smooth. In the DevTools Performance panel, frames take about 16 ms or less while dragging the slime.
- Every toy fits above the dock in portrait and landscape.
- Nothing scrolls or zooms when you drag on the canvas.
- After 10 seconds idle, the Performance panel shows no rendering.

- [ ] **Step 3: Check the low-quality fallback**

In DevTools, set CPU throttling to 6× and drag the glossy slime for about 10 seconds.
Expected: once `PerformanceMonitor` declines, the slime smoothly stops being see-through but stays shiny, and dragging feels smoother afterwards.

- [ ] **Step 4: If the slime still drops frames**

In `src/toys/slime/Slime.tsx`, change `args={[RADIUS, 128, 64]}` to `args={[RADIUS, 96, 48]}` and check again.

- [ ] **Step 5: Commit any fixes**

```bash
git add -A
git commit -m "perf: tune for phones"
```
(Skip this if nothing changed.)

---

### Task 17: Deploy to Vercel

**Files:**
- None.

Deploying publishes the site. Ask the user before running these commands.

- [ ] **Step 1: Preview deploy**

Run: `npx vercel deploy`
Expected: Vercel detects Vite (build `npm run build`, output `dist`) and prints a preview URL.

- [ ] **Step 2: Check the preview URL on a phone**

Repeat the Task 16 phone checks on the preview URL.

- [ ] **Step 3: Production deploy, only on the user's go-ahead**

Run: `npx vercel deploy --prod`
Expected: it prints the production URL.

---

## Spec coverage

| Spec section | Task |
|---|---|
| Pure play, no faces, calm look, palette, minimal UI | 9, 10, 11–13 (colours and materials) |
| Realistic materials (see-through jelly, silicone, metal), studio reflections, low-quality fallback | 7, 10, 11, 12, 13, 16 |
| Warm off-white backdrop with tint and contact shadow | 10 |
| One toy at a time with a dock and soft transition | 9, 10 |
| Slime: three textures, swatches only on slime, morph | 2, 6, 9, 13 |
| Slime: press, drag, poke; texture changes feel and sound | 13 |
| Pop-it: tap, drag-pop, auto flip | 5, 12 |
| Spinner: flick, 30–60 s spin-down, tap stop, trail, RPM | 4, 11 |
| Sound core, muted by default, varied pitch and volume | 2, 6, 8, 10, 15 |
| One-line hint that fades and never returns | 2, 9, 11–13 |
| Saved: last toy, sound, texture; pop-it fresh | 2 |
| Reduced motion, keyboard, contrast | 7, 8, 10, 14 |
| 60 fps target, lower DPR on weak GPUs, idle rendering | 3, 10, 16 |
| Vite + React + R3F + drei, shaders, Howler, Vercel | 1, 8, 13, 17 |
