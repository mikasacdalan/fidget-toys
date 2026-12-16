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
