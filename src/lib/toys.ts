export const TOYS = ['slime', 'popit', 'spinner'] as const
export type Toy = (typeof TOYS)[number]

export type ToyMeta = {
  label: string
  hint: string
  tint: string
  /** Radius of the toy's round base on the floor, so the fur rug presses flat under it. */
  footprint: number
  /** How strongly the fur darkens where the base meets it (contact occlusion), 0..1. */
  contact: number
}

export const TOY_META: Record<Toy, ToyMeta> = {
  slime: { label: 'Slime', hint: 'press and pull', tint: '#f3efe8', footprint: 1.8, contact: 0.7 },
  popit: { label: 'Pop-it', hint: 'tap or drag to pop', tint: '#eef1ec', footprint: 1.95, contact: 0.6 },
  // The tri-lobe body only touches the round footprint at its lobe tips, so its ring stays faint.
  spinner: { label: 'Spinner', hint: 'flick to spin', tint: '#edf0f3', footprint: 1.38, contact: 0.2 },
}
