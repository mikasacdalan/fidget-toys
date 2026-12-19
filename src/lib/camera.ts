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
