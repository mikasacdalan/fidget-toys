import { useEffect, useState } from 'react'
import { toyOnScreen } from '../lib/camera'
import { POP_LAYOUTS, POP_VARIANTS } from '../lib/popLayout'
import { popGrab } from '../state/live'
import { stepShape } from '../state/scene'

/** The widest shape's half width on screen, so the chevrons stay put whichever shape shows. */
const WIDEST = Math.max(...POP_VARIANTS.map((v) => POP_LAYOUTS[v].half[0] * POP_LAYOUTS[v].scale))
/** Gap between the toy's edge and a chevron's centre, in pixels. */
const GAP = 44
const MIN_SWIPE = 50

function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight })
  const [v, setV] = useState(read)
  useEffect(() => {
    const on = () => setV(read())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return v
}

/** A horizontal swipe on touch that did not start on the pop-it steps through the shapes. */
function useSwipe() {
  useEffect(() => {
    let start: { x: number; y: number; t: number; id: number } | null = null
    const down = (e: PointerEvent) => {
      popGrab.active = false
      start = e.pointerType === 'mouse' || !e.isPrimary ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }
    }
    const up = (e: PointerEvent) => {
      const s = start
      start = null
      if (!s || e.pointerId !== s.id || popGrab.active) return
      const dx = e.clientX - s.x
      const dy = e.clientY - s.y
      if (Math.abs(dx) < MIN_SWIPE || Math.abs(dx) < 1.5 * Math.abs(dy) || e.timeStamp - s.t > 700) return
      // Swiping left brings the next shape in from the right.
      stepShape(dx < 0 ? 1 : -1)
    }
    const cancel = () => (start = null)
    // Capture, so the flag is cleared before the pop-it sees the same press.
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [])
}

/** Quiet chevrons either side of the pop-it to change its shape. */
export function PopItNav() {
  const { w, h } = useViewport()
  useSwipe()
  const { cy, halfPx } = toyOnScreen('popit', w, h, WIDEST)
  const offset = Math.min(w / 2 - 24, halfPx + GAP)
  const btn = (d: 1 | -1, label: string, glyph: string) => (
    <button
      type="button"
      className="shape-nav"
      aria-label={label}
      style={{ top: cy, left: w / 2 + d * offset }}
      onClick={(e) => {
        stepShape(d)
        if (e.detail > 0) e.currentTarget.blur()
      }}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d={glyph} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
  return (
    <>
      {btn(-1, 'previous shape', 'M12.5 4.5 7 10l5.5 5.5')}
      {btn(1, 'next shape', 'M7.5 4.5 13 10l-5.5 5.5')}
    </>
  )
}
