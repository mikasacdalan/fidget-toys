import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { TOYS, type Toy } from '../lib/toys'
import { SLIME_TEXTURES, type SlimeTexture } from '../lib/slimeTextures'

export const STORAGE_KEY = 'fidget-toys:v1'

export const SURFACES = ['table', 'fur'] as const
export type Surface = (typeof SURFACES)[number]

const isToy = (v: unknown): v is Toy => (TOYS as readonly unknown[]).includes(v)
const isTexture = (v: unknown): v is SlimeTexture =>
  (SLIME_TEXTURES as readonly unknown[]).includes(v)
const isSurface = (v: unknown): v is Surface => (SURFACES as readonly unknown[]).includes(v)

export type AppState = {
  toy: Toy
  soundOn: boolean
  slimeTexture: SlimeTexture
  surface: Surface
  hintsSeen: Record<Toy, boolean>
  setToy: (toy: Toy) => void
  toggleSound: () => void
  setSlimeTexture: (texture: SlimeTexture) => void
  setSurface: (surface: Surface) => void
  markHintSeen: (toy: Toy) => void
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      toy: 'slime',
      soundOn: false,
      slimeTexture: 'glossy',
      surface: 'fur',
      hintsSeen: { slime: false, popit: false, spinner: false },
      setToy: (toy) => set({ toy }),
      toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
      setSlimeTexture: (slimeTexture) => set({ slimeTexture }),
      setSurface: (surface) => set({ surface }),
      markHintSeen: (toy) =>
        set((s) => (s.hintsSeen[toy] ? s : { hintsSeen: { ...s.hintsSeen, [toy]: true } })),
    }),
    {
      name: STORAGE_KEY,
      // v2: fur became the default surface. Everyone saved under v1 (where table was the default)
      // lands on fur once; after that their own choice is kept. merge still validates the result.
      version: 2,
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Record<string, unknown>
        return version < 2 ? { ...p, surface: 'fur' } : p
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
          surface: isSurface(p.surface) ? p.surface : current.surface,
          soundOn: typeof p.soundOn === 'boolean' ? p.soundOn : current.soundOn,
          hintsSeen,
        }
      },
      partialize: (s) => ({
        toy: s.toy,
        soundOn: s.soundOn,
        slimeTexture: s.slimeTexture,
        surface: s.surface,
        hintsSeen: s.hintsSeen,
      }),
    },
  ),
)
