import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { TOYS, type Toy } from '../lib/toys'
import { parseSavedSlime, type SavedSlime } from '../lib/diySlime'
import { isPopVariant, type PopVariant } from '../lib/popLayout'

export const STORAGE_KEY = 'fidget-toys:v1'

const isToy = (v: unknown): v is Toy => (TOYS as readonly unknown[]).includes(v)

export type AppState = {
  toy: Toy
  soundOn: boolean
  /** The last slime built to the end, shown again on the play step next visit. */
  lastSlime: SavedSlime | null
  hintsSeen: Record<Toy, boolean>
  /** The pop-it's shape. */
  popitVariant: PopVariant
  setToy: (toy: Toy) => void
  toggleSound: () => void
  setLastSlime: (slime: SavedSlime | null) => void
  markHintSeen: (toy: Toy) => void
  setPopitVariant: (v: PopVariant) => void
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      toy: 'slime',
      soundOn: false,
      lastSlime: null,
      hintsSeen: { slime: false, popit: false, spinner: false },
      popitVariant: 'round',
      setToy: (toy) => set({ toy }),
      toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
      setLastSlime: (lastSlime) => set({ lastSlime }),
      markHintSeen: (toy) =>
        set((s) => (s.hintsSeen[toy] ? s : { hintsSeen: { ...s.hintsSeen, [toy]: true } })),
      setPopitVariant: (popitVariant) => set({ popitVariant }),
    }),
    {
      name: STORAGE_KEY,
      // v3: the table surface is gone and the toys always sit on the fur, so a saved surface
      // (v1 and v2 kept one) is dropped.
      // v4: the slime is built step by step; the old texture choice is dropped, and the slime hint
      // shows again since the slime now starts differently. merge still validates what is left.
      // v5: the pop-it's shape is kept (round when missing); nothing older needs changing.
      version: 5,
      migrate: (persisted, version) => {
        const rest = { ...((persisted ?? {}) as Record<string, unknown>) }
        delete rest.surface
        delete rest.slimeTexture
        if (version < 4 && rest.hintsSeen && typeof rest.hintsSeen === 'object') {
          rest.hintsSeen = { ...(rest.hintsSeen as Record<string, unknown>), slime: false }
        }
        return rest
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Record<keyof AppState, unknown>>
        const savedHints = (p.hintsSeen ?? {}) as Record<string, unknown>
        const hintsSeen = { ...current.hintsSeen }
        for (const toy of TOYS) {
          if (typeof savedHints[toy] === 'boolean') hintsSeen[toy] = savedHints[toy]
        }
        return {
          ...current,
          toy: isToy(p.toy) ? p.toy : current.toy,
          soundOn: typeof p.soundOn === 'boolean' ? p.soundOn : current.soundOn,
          lastSlime: parseSavedSlime(p.lastSlime),
          hintsSeen,
          popitVariant: isPopVariant(p.popitVariant) ? p.popitVariant : current.popitVariant,
        }
      },
      partialize: (s) => ({
        toy: s.toy,
        soundOn: s.soundOn,
        lastSlime: s.lastSlime,
        hintsSeen: s.hintsSeen,
        popitVariant: s.popitVariant,
      }),
    },
  ),
)
