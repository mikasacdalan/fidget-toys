import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { TOYS, type Toy } from '../lib/toys'
import { SLIME_TEXTURES, type SlimeTexture } from '../lib/slimeTextures'

export const STORAGE_KEY = 'fidget-toys:v1'

const isToy = (v: unknown): v is Toy => (TOYS as readonly unknown[]).includes(v)
const isTexture = (v: unknown): v is SlimeTexture =>
  (SLIME_TEXTURES as readonly unknown[]).includes(v)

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
      // v3: the table surface is gone and the toys always sit on the fur, so a saved surface
      // (v1 and v2 kept one) is dropped. merge still validates what is left.
      version: 3,
      migrate: (persisted) => {
        const rest = { ...((persisted ?? {}) as Record<string, unknown>) }
        delete rest.surface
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
          slimeTexture: isTexture(p.slimeTexture) ? p.slimeTexture : current.slimeTexture,
          soundOn: typeof p.soundOn === 'boolean' ? p.soundOn : current.soundOn,
          hintsSeen,
        }
      },
      partialize: (s) => ({
        toy: s.toy,
        soundOn: s.soundOn,
        slimeTexture: s.slimeTexture,
        hintsSeen: s.hintsSeen,
      }),
    },
  ),
)
