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
