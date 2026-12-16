/** Distance at which a perspective camera shows at least fitWidth × fitHeight world units. */
export function cameraDistance(fovDeg: number, aspect: number, fitWidth: number, fitHeight: number): number {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1
  const t = Math.tan((fovDeg / 2) * (Math.PI / 180))
  const byHeight = fitHeight / 2 / t
  const byWidth = fitWidth / 2 / (t * a)
  return Math.max(byHeight, byWidth)
}
