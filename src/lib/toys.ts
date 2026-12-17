export const TOYS = ['slime', 'popit', 'spinner'] as const
export type Toy = (typeof TOYS)[number]

/** footprint: radius of the toy's round base on the floor, so a fur rug can press down under it. */
export const TOY_META: Record<Toy, { label: string; hint: string; tint: string; footprint: number }> = {
  slime: { label: 'Slime', hint: 'press and pull', tint: '#f3efe8', footprint: 1.8 },
  popit: { label: 'Pop-it', hint: 'tap or drag to pop', tint: '#eef1ec', footprint: 1.95 },
  spinner: { label: 'Spinner', hint: 'flick to spin', tint: '#edf0f3', footprint: 1.38 },
}
