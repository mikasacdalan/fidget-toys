import { create } from 'zustand'

type LiveState = {
  /** Increments on each keyboard primary action; toys react to changes. */
  primaryTick: number
  /** Increments when the pop-it should put every bubble back up. */
  resetTick: number
  /** Pop-it state, so the footer reset can disable itself. */
  poppedCount: number
  popitFlipping: boolean
  /** Set when the frame rate drops; heavy effects (slime see-through) turn off. */
  lowQuality: boolean
  firePrimary: () => void
  requestReset: () => void
  setPopState: (poppedCount: number, flipping: boolean) => void
  setLowQuality: (low: boolean) => void
}

export const useLive = create<LiveState>()((set) => ({
  primaryTick: 0,
  resetTick: 0,
  poppedCount: 0,
  popitFlipping: false,
  lowQuality: false,
  firePrimary: () => set((s) => ({ primaryTick: s.primaryTick + 1 })),
  requestReset: () => set((s) => ({ resetTick: s.resetTick + 1 })),
  setPopState: (poppedCount, popitFlipping) =>
    set((s) => (s.poppedCount === poppedCount && s.popitFlipping === popitFlipping ? s : { poppedCount, popitFlipping })),
  setLowQuality: (lowQuality) => set({ lowQuality }),
}))

/**
 * Whether the pointer that is down now went down on the pop-it (set by the pop-it, cleared on
 * every new press), so a swipe across the rug can change shape without a drag-to-pop doing so.
 */
export const popGrab = { active: false }
