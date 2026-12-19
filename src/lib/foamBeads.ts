import { rng } from './diySlime'

/*
  Crunchy slime's foam beads: tiny round beads packed over the top, as a jittered hex grid in the
  disc. Pure, so the scene and the tests agree. Each bead: position, radius and a tone (0..1).
*/

export type Bead = { x: number; z: number; r: number; tone: number }

export function beadLayout(radius: number, spacing: number, seed = 7): Bead[] {
  const rand = rng(seed)
  const out: Bead[] = []
  const row = spacing * Math.sqrt(3) / 2
  for (let j = -Math.ceil(radius / row); j <= Math.ceil(radius / row); j++) {
    for (let i = -Math.ceil(radius / spacing) - 1; i <= Math.ceil(radius / spacing) + 1; i++) {
      const x = (i + (j % 2 === 0 ? 0 : 0.5)) * spacing + (rand() - 0.5) * spacing * 0.2
      const z = j * row + (rand() - 0.5) * spacing * 0.2
      const r = spacing * (0.32 + rand() * 0.1)
      if (Math.hypot(x, z) > radius - r) continue
      out.push({ x, z, r, tone: rand() })
    }
  }
  return out
}
