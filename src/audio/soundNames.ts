export const SOUND_NAMES = [
  'pop-1',
  'pop-2',
  'pop-3',
  'pop-4',
  'pop-5',
  'pop-6',
  'flip',
  'spin-loop',
  'squish-glossy-1',
  'squish-glossy-2',
  'release-glossy',
  'click-glossy-1',
  'click-glossy-2',
  'click-glossy-3',
  'squish-butter-1',
  'squish-butter-2',
  'release-butter',
  'crunch-1',
  'crunch-2',
  'crunch-3',
  'poke',
  'knob-click',
  'charm-clatter-1',
  'charm-clatter-2',
  'glitter-shake',
  'drag-glossy',
  'drag-butter',
  'drag-crunchy',
  'base-plop',
  'stir',
] as const

/** Sounds that play as seamless loops, held and adjusted while something moves. */
export const LOOP_NAMES = ['spin-loop', 'drag-glossy', 'drag-butter', 'drag-crunchy'] as const
export type LoopName = (typeof LOOP_NAMES)[number]
export type SoundName = (typeof SOUND_NAMES)[number]
