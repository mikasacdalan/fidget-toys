import type { SoundName } from '../audio/soundNames'

export const SLIME_TEXTURES = ['glossy', 'butter', 'crunchy'] as const
export type SlimeTexture = (typeof SLIME_TEXTURES)[number]

export type SlimeParams = {
  label: string
  /** Swatch and base colour. */
  color: string
  roughness: number
  clearcoat: number
  /** 0 = opaque, 1 = fully see-through jelly. */
  transmission: number
  /** How thick the see-through body reads, in world units (affects tint and refraction). */
  thickness: number
  /** Index of refraction: 1.33 is water, 1.5 is glass. */
  ior: number
  /** Spring stiffness: higher settles back faster. */
  stiffness: number
  /** Spring damping: lower jiggles more. */
  damping: number
  /** How deep a held press sinks, in world units. */
  maxDepth: number
  /** Furthest a drag stretches, in world units. */
  stretchLimit: number
  /** Size of the dent / pull area. */
  radius: number
  /** 0 = smooth, 1 = crunchy bumps. */
  crunch: number
  sounds: { press: SoundName[]; release: SoundName[]; drag: SoundName[] }
}

export const SLIME: Record<SlimeTexture, SlimeParams> = {
  glossy: {
    label: 'Glossy',
    color: '#b9cfd6',
    roughness: 0.15,
    clearcoat: 1,
    transmission: 0.92,
    thickness: 1.2,
    ior: 1.38,
    stiffness: 60,
    damping: 5,
    maxDepth: 0.25,
    stretchLimit: 1.1,
    radius: 0.55,
    crunch: 0,
    sounds: { press: ['squish-glossy-1', 'squish-glossy-2'], release: ['squish-glossy-2'], drag: [] },
  },
  butter: {
    label: 'Butter',
    color: '#ead9b8',
    roughness: 0.75,
    clearcoat: 0,
    transmission: 0,
    thickness: 0,
    ior: 1.4,
    stiffness: 35,
    damping: 9,
    maxDepth: 0.28,
    stretchLimit: 0.5,
    radius: 0.7,
    crunch: 0,
    sounds: { press: ['squish-butter-1', 'squish-butter-2'], release: [], drag: [] },
  },
  crunchy: {
    label: 'Crunchy',
    color: '#d9c3b0',
    roughness: 0.6,
    clearcoat: 0.2,
    transmission: 0.35,
    thickness: 0.8,
    ior: 1.4,
    stiffness: 90,
    damping: 12,
    maxDepth: 0.18,
    stretchLimit: 0.35,
    radius: 0.5,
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
