/** Distance at which a perspective camera shows at least fitWidth × fitHeight world units. */
export function cameraDistance(fovDeg: number, aspect: number, fitWidth: number, fitHeight: number): number {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1
  const t = Math.tan((fovDeg / 2) * (Math.PI / 180))
  const byHeight = fitHeight / 2 / t
  const byWidth = fitWidth / 2 / (t * a)
  return Math.max(byHeight, byWidth)
}

/**
 * Frames the toy in the part of the screen the UI leaves free (between `top` and `bottom` pixels
 * of controls): the distance that fits fitWidth × fitHeight into that band, and how far (pixels)
 * to shift the view so the toy sits centred in it rather than behind the footer.
 */
export function framing(
  fovDeg: number,
  width: number,
  height: number,
  top: number,
  bottom: number,
  fitWidth: number,
  fitHeight: number,
): { distance: number; offsetY: number } {
  const free = Math.max(height * 0.4, height - top - bottom)
  const distance = cameraDistance(fovDeg, width / height, fitWidth, (fitHeight * height) / free)
  return { distance, offsetY: (height - free) / 2 - top }
}

/** The stage's camera and the screen space the UI leaves it, per toy (pixels at top and bottom). */
export const STAGE = {
  fov: 35,
  fitH: 4.0,
  /** Width to fit. The pop-it leaves room at its sides for the shape chevrons. */
  fitW: { slime: 5.0, popit: 5.6, spinner: 5.0 },
  uiTop: 56,
  uiBottom: { slime: 182, popit: 108, spinner: 108 },
} as const

/**
 * Where a toy of half width `halfW` (world units, at the origin) sits on screen: its centre's
 * height and its half width, in pixels. Matches the stage's framing.
 */
export function toyOnScreen(toy: keyof typeof STAGE.fitW, width: number, height: number, halfW: number): { cy: number; halfPx: number } {
  const { distance, offsetY } = framing(STAGE.fov, width, height, STAGE.uiTop, STAGE.uiBottom[toy], STAGE.fitW[toy], STAGE.fitH)
  const visibleH = 2 * distance * Math.tan((STAGE.fov / 2) * (Math.PI / 180))
  return { cy: height / 2 - offsetY, halfPx: (halfW / visibleH) * height }
}
