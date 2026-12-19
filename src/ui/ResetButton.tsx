import { useLive } from '../state/live'

/** A small circular-arrow button under the sound toggle: puts every pop-it bubble back up. */
export function ResetButton() {
  const poppedCount = useLive((s) => s.poppedCount)
  const flipping = useLive((s) => s.popitFlipping)
  const requestReset = useLive((s) => s.requestReset)
  return (
    <button
      type="button"
      className="reset-btn"
      aria-label="reset"
      title="reset (r)"
      disabled={poppedCount === 0 || flipping}
      onClick={(e) => {
        requestReset()
        if (e.detail > 0) e.currentTarget.blur()
      }}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M15.2 11.2a5.4 5.4 0 1 1-1.6-5.1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M14.2 2.9v3.6h-3.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}
