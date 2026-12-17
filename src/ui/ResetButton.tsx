import { useLive } from '../state/live'

export function ResetButton() {
  const poppedCount = useLive((s) => s.poppedCount)
  const flipping = useLive((s) => s.popitFlipping)
  const requestReset = useLive((s) => s.requestReset)
  return (
    <button
      type="button"
      className="reset-btn"
      disabled={poppedCount === 0 || flipping}
      onClick={(e) => {
        requestReset()
        if (e.detail > 0) e.currentTarget.blur()
      }}
    >
      reset
    </button>
  )
}
