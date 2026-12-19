import type { LoopName, SoundName } from '../audio/soundNames'
import type { LoopVoice } from './dragSound'

export const SLIME_TEXTURES = ['butter', 'clear', 'crunchy'] as const
export type SlimeTexture = (typeof SLIME_TEXTURES)[number]

export type SlimeParams = {
  label: string
  /** A few quiet words on how it feels, shown under the name on the material step. */
  note: string
  /** Swatch and base colour. */
  color: string
  roughness: number
  clearcoat: number
  /** Roughness of the clear top coat: low gives crisp, glassy highlights. */
  clearcoatRoughness: number
  /** Soft velvety sheen (0..1): butter's creamy look. */
  sheen: number
  /** 1 = clear, see-through jelly; 0 = opaque. */
  transmission: number
  /** 0 = smooth, 1 = foam-bead bumps. */
  crunch: number
  /** Fingertip radius, in world units. */
  finger: number
  /** How deep a held finger can sink below the surface, in world units. */
  maxDepth: number
  /** Time constant of a held finger sinking deeper, in seconds: higher is slower, firmer. */
  sinkTime: number
  /** How much more of the pushed-out slime a moving finger shoves ahead of it than to the sides. */
  ahead: number
  sounds: {
    press: SoundName[]
    release: SoundName[]
    /** The seamless loop held while dragging, and how it follows the finger's speed. */
    drag: LoopName
    voice: LoopVoice
    /** Sparse one-shots that ride on the drag now and then: bubble pops, squelches or crackles. */
    pops: SoundName[]
    /** A fold collapsing over itself. */
    fold: SoundName[]
    /** The spatula stirring it in the bowl (a loop, held while the spatula moves). */
    stir: LoopName
  }
}

export const SLIME: Record<SlimeTexture, SlimeParams> = {
  butter: {
    label: 'Butter',
    note: 'soft and spreadable',
    color: '#f1d8b2',
    roughness: 0.82,
    clearcoat: 0,
    clearcoatRoughness: 0.4,
    sheen: 0.45,
    transmission: 0,
    crunch: 0,
    finger: 0.3,
    maxDepth: 0.45,
    sinkTime: 1.5,
    ahead: 1.1,
    sounds: {
      press: ['squish-butter-1', 'squish-butter-2'],
      release: ['release-butter'],
      drag: 'drag-butter',
      voice: { gain: 0.5, rateSlow: 0.8, rateFast: 1, popsPerS: 0.6 },
      pops: ['squish-butter-1', 'squish-butter-2'],
      fold: ['fold-butter'],
      stir: 'stir-butter',
    },
  },
  clear: {
    label: 'Clear',
    note: 'glassy, slow jelly',
    color: '#9fe3ef',
    roughness: 0.03,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    sheen: 0,
    transmission: 1,
    crunch: 0,
    finger: 0.27,
    maxDepth: 0.55,
    sinkTime: 0.8,
    ahead: 1.6,
    sounds: {
      press: ['press-clear-1', 'press-clear-2', 'press-clear-3'],
      release: ['release-glossy'],
      drag: 'drag-clear',
      voice: { gain: 0.55, rateSlow: 0.85, rateFast: 1.08, popsPerS: 1.4 },
      pops: ['click-glossy-1', 'click-glossy-2', 'click-glossy-3'],
      fold: ['fold-clear-1', 'fold-clear-2'],
      stir: 'stir-clear',
    },
  },
  crunchy: {
    label: 'Crunchy',
    note: 'packed with foam beads',
    color: '#f5b0c8',
    roughness: 0.5,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    sheen: 0,
    transmission: 0,
    crunch: 1,
    finger: 0.25,
    maxDepth: 0.3,
    sinkTime: 0.8,
    ahead: 0.8,
    sounds: {
      press: ['crunch-1', 'crunch-2', 'crunch-3'],
      release: [],
      drag: 'drag-crunchy',
      voice: { gain: 0.5, rateSlow: 0.9, rateFast: 1.1, popsPerS: 1.2 },
      pops: ['crunch-1', 'crunch-2', 'crunch-3'],
      fold: ['fold-crunchy'],
      stir: 'stir-crunchy',
    },
  },
}

/** Reads a base from storage: the old name for clear ('glossy') still counts. */
export function parseTexture(v: unknown): SlimeTexture | null {
  if (v === 'glossy') return 'clear'
  return (SLIME_TEXTURES as readonly unknown[]).includes(v) ? (v as SlimeTexture) : null
}
