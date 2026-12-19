import { create } from 'zustand'
import { advance, createTransition, request, sceneKey, type Transition } from '../lib/transition'
import { POP_VARIANTS } from '../lib/popLayout'
import { useApp } from './store'
import { useBuild } from './build'

type SceneState = {
  tr: Transition
  /** Toy actions (a pop, a reset) asked for mid-transition, run once it has settled. */
  queue: (() => void)[]
  request: (key: string, dir?: number) => void
  tick: (dt: number, reduced: boolean) => void
  /** Runs `fn` now, or once the transition on screen has finished. */
  defer: (fn: () => void) => void
}

const initialKey = () => {
  const app = useApp.getState()
  return sceneKey(app.toy, app.popitVariant, useBuild.getState().build.step)
}

/** What the canvas shows, and the transition between scenes. Not saved. */
export const useScene = create<SceneState>()((set, get) => ({
  tr: createTransition(initialKey()),
  queue: [],
  request: (key, dir = 0) => set((s) => ({ tr: request(s.tr, key, dir) })),
  tick: (dt, reduced) => {
    const tr = advance(get().tr, dt, reduced)
    if (tr === get().tr) return
    set({ tr })
    if (tr.phase === 'idle' && get().queue.length) {
      const q = get().queue
      set({ queue: [] })
      q.forEach((fn) => fn())
    }
  },
  defer: (fn) => {
    if (get().tr.phase === 'idle') fn()
    else set((s) => ({ queue: [...s.queue, fn] }))
  },
}))

/** Moves the pop-it to the next (+1) or previous (-1) shape, sliding that way. */
export function stepShape(d: 1 | -1) {
  const app = useApp.getState()
  const i = POP_VARIANTS.indexOf(app.popitVariant)
  const next = POP_VARIANTS[(i + d + POP_VARIANTS.length) % POP_VARIANTS.length]
  useScene.getState().request(sceneKey('popit', next, useBuild.getState().build.step), d)
  app.setPopitVariant(next)
}
