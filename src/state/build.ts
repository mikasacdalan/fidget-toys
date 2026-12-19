import { create } from 'zustand'
import { beatEnds, pressNext, tickBeat, type Beat } from '../lib/stepBeat'
import { AUTO_ADVANCE_MS, buildFromSaved, canAdvance, charmsLeft, createBuild, cupFull, DISPENSE_SETTLE_MS, justFilled, reduceBuild, saveOf, type Build, type BuildAction } from '../lib/diySlime'
import { useApp } from './store'

export const TOOLS = ['glitter', 'drizzle', 'charms'] as const
export type Tool = (typeof TOOLS)[number]

const newSeed = () => Math.floor(Math.random() * 1e9)

type BuildState = {
  build: Build
  /** What a tap on the slime adds during the toppings step. */
  tool: Tool
  send: (a: BuildAction) => void
  setTool: (tool: Tool) => void
  /**
   * The step's finish, running between pressing next and moving on (see stepBeat). Scenes and the
   * rail read it for their little celebration.
   */
  beat: Beat
  /** Next (the button, Enter, full cups): starts the step's finish, or skips one under way. */
  next: () => void
}

/** Pending move on to the material once the cups are full. */
let autoAdvance: ReturnType<typeof setTimeout> | null = null
/** The end of the finish beat under way. */
let beatTimer: ReturnType<typeof setTimeout> | null = null
const clearBeatTimer = () => {
  if (beatTimer !== null) clearTimeout(beatTimer)
  beatTimer = null
}

/** The slime being built. Not saved itself; a finished one is kept in the app store. */
export const useBuild = create<BuildState>()((set, get) => {
  const saved = useApp.getState().lastSlime
  return {
    build: saved ? buildFromSaved(saved) : createBuild(newSeed()),
    tool: 'charms',
    beat: null,
    next: () => {
      const { beat, build } = get()
      const r = pressNext(beat, build.step, Date.now(), canAdvance(build))
      clearBeatTimer()
      set({ beat: r.beat })
      if (r.advance) get().send({ type: 'next' })
      else if (r.beat) {
        beatTimer = setTimeout(() => {
          beatTimer = null
          const t = tickBeat(get().beat, Math.max(Date.now(), beatEnds(r.beat!)))
          set({ beat: t.beat })
          if (t.advance) get().send({ type: 'next' })
        }, beatEnds(r.beat) - Date.now())
      }
    },
    send: (a) => {
      const prev = get().build
      const next = reduceBuild(prev, a)
      if (next === prev) return
      const patch: Partial<BuildState> = { build: next }
      // Any change of step (on, back, starting over) ends a finish beat still running.
      if ((next.step !== prev.step || a.type === 'restart') && get().beat) {
        clearBeatTimer()
        patch.beat = null
      }
      // On to the toppings: start with the charms if there are any, else the glitter. And once
      // the last charm is on, move to the glitter.
      if (next.step === 'toppings' && (prev.step !== 'toppings' || get().tool === 'charms')) {
        patch.tool = charmsLeft(next).length > 0 ? 'charms' : 'glitter'
      }
      set(patch)
      if (next.step === 'play' && prev.step !== 'play') useApp.getState().setLastSlime(saveOf(next))
      // Full cups: once the last charms have settled, and a short beat more, on to the material.
      if (autoAdvance !== null && (next.step !== 'charms' || !cupFull(next))) {
        clearTimeout(autoAdvance)
        autoAdvance = null
      }
      if (justFilled(prev, next)) {
        autoAdvance = setTimeout(() => {
          autoAdvance = null
          if (get().build.step === 'charms' && !get().beat) get().next()
        }, DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS)
      }
    },
    setTool: (tool) => set({ tool }),
  }
})

export const restartBuild = () => useBuild.getState().send({ type: 'restart', seed: newSeed() })
