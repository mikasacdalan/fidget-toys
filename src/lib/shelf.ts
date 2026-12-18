/*
  Where the charm dispensers stand: one row on a wide screen, two rows of two on a tall, narrow
  one (a phone held upright), so the shelf always fits the view. Pure, so the scene and the rug
  under it agree.
*/

/** Below this width-to-height ratio the shelf is laid out in two rows. */
export const NARROW_ASPECT = 0.9

export type ShelfLayout = {
  /** How much bigger than life the whole shelf is drawn. */
  scale: number
  /** Tray size (unscaled). */
  trayW: number
  trayD: number
  /** Each dispenser's spot on the tray (unscaled), in charm order. */
  spots: [number, number][]
  /** What presses into the rug, in world units: half size and corner radius of the tray. */
  floor: { hx: number; hz: number; r: number }
}

export function shelfLayout(aspect: number): ShelfLayout {
  if (aspect >= NARROW_ASPECT) {
    const scale = 1.1
    return {
      scale,
      trayW: 4.9,
      trayD: 1.05,
      spots: [-1.8, -0.6, 0.6, 1.8].map((x) => [x, 0]),
      floor: { hx: 2.35 * scale, hz: 0.42 * scale, r: 0.12 },
    }
  }
  const scale = 1.55
  return {
    scale,
    trayW: 2.5,
    trayD: 2.95,
    // The back row stands well back, so the front globes do not hide its knobs and cups.
    spots: [
      [-0.6, -1.0],
      [0.6, -1.0],
      [-0.6, 0.7],
      [0.6, 0.7],
    ],
    floor: { hx: 1.15 * scale, hz: 1.37 * scale, r: 0.12 },
  }
}
