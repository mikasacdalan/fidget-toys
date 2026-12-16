export const TOYS = ['slime', 'popit', 'spinner'] as const
export type Toy = (typeof TOYS)[number]

export const TOY_META: Record<Toy, { label: string; hint: string; tint: string }> = {
  slime: { label: 'Slime', hint: 'press and pull', tint: '#f3efe8' },
  popit: { label: 'Pop-it', hint: 'tap or drag to pop', tint: '#eef1ec' },
  spinner: { label: 'Spinner', hint: 'flick to spin', tint: '#edf0f3' },
}
