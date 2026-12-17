import { Fragment } from 'react'
import { SURFACES, useApp } from '../state/store'

/** Quiet two-option switch for what the toys sit on: a plaster table or a faux-fur rug. */
export function SurfaceToggle() {
  const surface = useApp((s) => s.surface)
  const setSurface = useApp((s) => s.setSurface)
  return (
    <div className="surface-toggle" role="group" aria-label="Surface">
      {SURFACES.map((s, i) => (
        <Fragment key={s}>
          {i > 0 && (
            <span className="sep" aria-hidden="true">
              ·
            </span>
          )}
          <button
            type="button"
            aria-pressed={s === surface}
            onClick={(e) => {
              setSurface(s)
              if (e.detail > 0) e.currentTarget.blur()
            }}
          >
            {s}
          </button>
        </Fragment>
      ))}
    </div>
  )
}
