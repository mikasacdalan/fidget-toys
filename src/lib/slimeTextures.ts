import type { SoundName } from '../audio/soundNames'

export const SLIME_TEXTURES = ['glossy', 'butter', 'crunchy'] as const
export type SlimeTexture = (typeof SLIME_TEXTURES)[number]

export type SlimeParams = {
  label: string
  /** Swatch and base colour. */
  color: string
  roughness: number
  clearcoat: number
  /** Roughness of the clear top coat: low gives crisp, glassy highlights. */
  clearcoatRoughness: number
  /** Spring stiffness for springing back after a press: higher settles faster. */
  stiffness: number
  /** Spring damping: lower jiggles more. */
  damping: number
  /** How deep a held thumb sinks, in world units. */
  maxDepth: number
  /** Share of the dent that lingers after release and slowly fades (0 = none). */
  linger: number
  /** Furthest a drag stretches the slime before the thumbs slide through it, in world units. */
  stretchLimit: number
  /** Half-width of a thumb dent, in world units (the dent is 1.5 times as long). */
  thumb: number
  /** 0 = smooth, 1 = foam-bead bumps. */
  crunch: number
  sounds: { press: SoundName[]; release: SoundName[]; drag: SoundName[] }
}

export const SLIME: Record<SlimeTexture, SlimeParams> = {
  glossy: {
    label: 'Glossy',
    color: '#adc6e8',
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    stiffness: 14,
    damping: 6,
    maxDepth: 0.42,
    linger: 0.22,
    stretchLimit: 0.55,
    thumb: 0.24,
    crunch: 0,
    sounds: {
      press: ['squish-glossy-1', 'squish-glossy-2'],
      release: ['release-glossy'],
      drag: ['click-glossy-1', 'click-glossy-2', 'click-glossy-3'],
    },
  },
  butter: {
    label: 'Butter',
    color: '#f0dcbd',
    roughness: 0.82,
    clearcoat: 0,
    clearcoatRoughness: 0.4,
    stiffness: 10,
    damping: 8,
    maxDepth: 0.36,
    linger: 0,
    stretchLimit: 0.3,
    thumb: 0.26,
    crunch: 0,
    sounds: { press: ['squish-butter-1', 'squish-butter-2'], release: ['release-butter'], drag: [] },
  },
  crunchy: {
    label: 'Crunchy',
    color: '#f5b0c8',
    roughness: 0.5,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    stiffness: 40,
    damping: 12,
    maxDepth: 0.26,
    linger: 0,
    stretchLimit: 0.2,
    thumb: 0.23,
    crunch: 1,
    sounds: {
      press: ['crunch-1', 'crunch-2', 'crunch-3'],
      release: [],
      drag: ['crunch-1', 'crunch-2', 'crunch-3'],
    },
  },
}

/** Damping ratio: below 1 overshoots (jiggles), 1 or more settles without overshoot. */
export function dampingRatio(p: SlimeParams): number {
  return p.damping / (2 * Math.sqrt(p.stiffness))
}
