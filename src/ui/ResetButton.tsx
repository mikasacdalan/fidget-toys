import { useLive } from '../state/live'
import { RESET_ICON } from './icons'

/** The pop-it's reset in the right-hand column: a circular arrow; R does the same. */
export function ResetButton() {
  const poppedCount = useLive((s) => s.poppedCount)
  const flipping = useLive((s) => s.popitFlipping)
  const requestReset = useLive((s) => s.requestReset)
  return (
    <div className="rail" role="group" aria-label="Pop-it">
      <div className="rail-item rail-item--hover-label">
        <span className="rail-label" aria-hidden="true">
          <kbd>R</kbd> reset
        </span>
        <button
          type="button"
          className="rail-btn"
          aria-label="reset"
          disabled={poppedCount === 0 || flipping}
          onClick={(e) => {
            requestReset()
            if (e.detail > 0) e.currentTarget.blur()
          }}
        >
          {RESET_ICON}
        </button>
      </div>
    </div>
  )
}
