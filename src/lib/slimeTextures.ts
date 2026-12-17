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
  sounds: { press: SoundName[]; release: SoundName[]; drag: SoundName[] }
}

export const SLIME: Record<SlimeTexture, SlimeParams> = {
  glossy: {
    label: 'Glossy',
    color: '#9fe3ef',
    roughness: 0.03,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    transmission: 1,
    crunch: 0,
    finger: 0.27,
    maxDepth: 0.55,
    sinkTime: 0.8,
    ahead: 1.6,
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
    transmission: 0,
    crunch: 0,
    finger: 0.3,
    maxDepth: 0.45,
    sinkTime: 1.5,
    ahead: 1.1,
    sounds: { press: ['squish-butter-1', 'squish-butter-2'], release: ['release-butter'], drag: [] },
  },
  crunchy: {
    label: 'Crunchy',
    color: '#f5b0c8',
    roughness: 0.5,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    transmission: 0,
    crunch: 1,
    finger: 0.25,
    maxDepth: 0.3,
    sinkTime: 0.8,
    ahead: 0.8,
    sounds: {
      press: ['crunch-1', 'crunch-2', 'crunch-3'],
      release: [],
      drag: ['crunch-1', 'crunch-2', 'crunch-3'],
    },
  },
}
