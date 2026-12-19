import { create } from 'zustand'
import { AUTO_ADVANCE_MS, buildFromSaved, charmsLeft, createBuild, cupFull, DISPENSE_SETTLE_MS, justFilled, reduceBuild, saveOf, type Build, type BuildAction } from '../lib/diySlime'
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
}

/** Pending move on to the material once the cups are full. */
let autoAdvance: ReturnType<typeof setTimeout> | null = null

/** The slime being built. Not saved itself; a finished one is kept in the app store. */
export const useBuild = create<BuildState>()((set, get) => {
  const saved = useApp.getState().lastSlime
  return {
    build: saved ? buildFromSaved(saved) : createBuild(newSeed()),
    tool: 'charms',
    send: (a) => {
      const prev = get().build
      const next = reduceBuild(prev, a)
      if (next === prev) return
      const patch: Partial<BuildState> = { build: next }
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
          if (get().build.step === 'charms') get().send({ type: 'next' })
        }, DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS)
      }
    },
    setTool: (tool) => set({ tool }),
  }
})

export const restartBuild = () => useBuild.getState().send({ type: 'restart', seed: newSeed() })
