import type { Step } from './diySlime'
import { shelfLayout } from './shelf'

export const TOYS = ['slime', 'popit', 'spinner'] as const
export type Toy = (typeof TOYS)[number]

/**
 * What a toy stands on, for the fur rug to press flat under it: a rounded rectangle on the floor
 * (half size hx × hz and corner radius r; a circle of radius r when hx and hz are zero), and how
 * strongly the fur darkens where its base meets it (contact occlusion, 0..1).
 */
export type Floor = { hx: number; hz: number; r: number; contact: number }

export type ToyMeta = { label: string; hint: string; tint: string; floor: Floor }

export const TOY_META: Record<Toy, ToyMeta> = {
  slime: { label: 'Slime', hint: 'press and pull', tint: '#f3efe8', floor: { hx: 0, hz: 0, r: 1.8, contact: 0.7 } },
  popit: { label: 'Pop-it', hint: 'tap or drag to pop', tint: '#eef1ec', floor: { hx: 0, hz: 0, r: 1.95, contact: 0.6 } },
  // The tri-lobe body only touches the round footprint at its lobe tips, so its ring stays faint.
  spinner: { label: 'Spinner', hint: 'flick to spin', tint: '#edf0f3', floor: { hx: 0, hz: 0, r: 1.38, contact: 0.2 } },
}

/** The slime's scene changes with its step: a shelf of dispensers, a mixing bowl, then the tub. */
export const SLIME_FLOORS: Record<Exclude<Step, 'charms'>, Floor> = {
  material: { hx: 0, hz: 0, r: 1.2, contact: 0.55 },
  toppings: TOY_META.slime.floor,
  play: TOY_META.slime.floor,
}

/** What presses into the rug now. The dispenser shelf's shape depends on the view's aspect. */
export function floorFor(toy: Toy, step: Step, aspect: number): Floor {
  if (toy !== 'slime') return TOY_META[toy].floor
  return step === 'charms' ? { ...shelfLayout(aspect).floor, contact: 0.6 } : SLIME_FLOORS[step]
}
