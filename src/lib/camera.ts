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

/** Below this window width the controls take their compact layout (see styles.css). */
export const COMPACT_MAX_W = 640
const windowWidth = () => (typeof window === 'undefined' ? 1280 : window.innerWidth)
export const isCompact = (width = windowWidth()) => width < COMPACT_MAX_W

/**
 * Pixels the UI takes above and below the toy. Wide: only the header above and the dock below
 * (the instruction card sits bottom-left and the step column on the right, both beside the toy).
 * Compact: the step row sits under the header and the card spans the screen above the dock.
 */
export function uiMargins(toy: 'slime' | 'popit' | 'spinner', width = windowWidth()): { top: number; bottom: number } {
  if (!isCompact(width)) return { top: 56, bottom: 100 }
  // The slime's step row sits under the header on a phone, so it leaves the slime more room at the top.
  return { top: { slime: 150, popit: 104, spinner: 104 }[toy], bottom: { slime: 204, popit: 150, spinner: 140 }[toy] }
}

/**
 * The stage's camera and the screen space the UI leaves it, per toy. The margins are read when
 * the camera is placed (on every resize), so they follow the layout.
 */
export const STAGE = {
  fov: 35,
  fitH: 4.0,
  /** Width to fit. The pop-it leaves room at its sides for the shape chevrons. */
  fitW: { slime: 5.0, popit: 5.6, spinner: 5.0 },
  uiTop: {
    get slime() {
      return uiMargins('slime').top
    },
    get popit() {
      return uiMargins('popit').top
    },
    get spinner() {
      return uiMargins('spinner').top
    },
  },
  uiBottom: {
    get slime() {
      return uiMargins('slime').bottom
    },
    get popit() {
      return uiMargins('popit').bottom
    },
    get spinner() {
      return uiMargins('spinner').bottom
    },
  },
}

/**
 * Where a toy of half width `halfW` (world units, at the origin) sits on screen: its centre's
 * height and its half width, in pixels. Matches the stage's framing.
 */
export function toyOnScreen(toy: keyof typeof STAGE.fitW, width: number, height: number, halfW: number): { cy: number; halfPx: number } {
  const { distance, offsetY } = framing(STAGE.fov, width, height, STAGE.uiTop[toy], STAGE.uiBottom[toy], STAGE.fitW[toy], STAGE.fitH)
  const visibleH = 2 * distance * Math.tan((STAGE.fov / 2) * (Math.PI / 180))
  return { cy: height / 2 - offsetY, halfPx: (halfW / visibleH) * height }
}
