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
    // Wider screens have room to spare at the sides: the shelf grows into it a little, but leaves
    // the bottom-left card and the step column on the right clear.
    const scale = Math.min(1.2, 1.1 * Math.max(1, aspect / 1.1))
    const trayW = 4.9
    const trayD = 1.4
    return {
      scale,
      trayW,
      trayD,
      spots: [-1.8, -0.6, 0.6, 1.8].map((x) => [x, -0.05]),
      floor: { hx: (trayW / 2) * scale - 0.12, hz: (trayD / 2) * scale - 0.12, r: 0.12 },
    }
  }
  const scale = 1.38
  const trayW = 2.5
  const trayD = 3.98
  return {
    scale,
    trayW,
    trayD,
    // The back row stands well back, so seen from above each back cup is clear of the front
    // globe, with board showing between them. The tray's margins round the four are even.
    spots: [
      [-0.6, -1.17],
      [0.6, -1.17],
      [-0.6, 1.17],
      [0.6, 1.17],
    ],
    floor: { hx: (trayW / 2) * scale - 0.12, hz: (trayD / 2) * scale - 0.12, r: 0.12 },
  }
}
