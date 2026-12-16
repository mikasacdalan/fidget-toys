export const SOUND_NAMES = [
  'pop-1',
  'pop-2',
  'pop-3',
  'flip',
  'spin-loop',
  'squish-glossy-1',
  'squish-glossy-2',
  'squish-butter-1',
  'squish-butter-2',
  'crunch-1',
  'crunch-2',
  'crunch-3',
  'poke',
] as const
export type SoundName = (typeof SOUND_NAMES)[number]
