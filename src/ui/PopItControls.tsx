import type { ReactElement } from 'react'
import { POP_LAYOUTS, POP_VARIANTS, type PopVariant } from '../lib/popLayout'
import { useApp } from '../state/store'
import { ResetButton } from './ResetButton'

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

/** Small outline icons of each shape. */
const SHAPES: Record<PopVariant, ReactElement> = {
  round: (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <circle {...stroke} cx="10" cy="10" r="6.5" />
    </svg>
  ),
  popsicle: (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path {...stroke} d="M8.6 3.2a2.2 2.2 0 0 1-2.4 2.4V13c0 .6.4 1 1 1h1.8v2.2a1 1 0 0 0 2 0V14h1.8c.6 0 1-.4 1-1V7.2a4 4 0 0 0-4-4z" />
    </svg>
  ),
  watermelon: (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path {...stroke} d="M10 3.5 4.2 13.2a8.6 8.6 0 0 0 11.6 0z" />
      <path {...stroke} d="M5.6 11.6a7 7 0 0 0 8.8 0" />
    </svg>
  ),
}

/** The pop-it's footer: three quiet shape icons, then "reset". */
export function PopItControls() {
  const variant = useApp((s) => s.popitVariant)
  const setVariant = useApp((s) => s.setPopitVariant)
  return (
    <div className="popit-controls">
      <div className="shapes" role="group" aria-label="Pop-it shape">
        {POP_VARIANTS.map((v) => (
          <button
            key={v}
            type="button"
            className="shape-btn"
            aria-label={POP_LAYOUTS[v].label}
            title={POP_LAYOUTS[v].label}
            aria-pressed={v === variant}
            onClick={(e) => {
              setVariant(v)
              if (e.detail > 0) e.currentTarget.blur()
            }}
          >
            {SHAPES[v]}
          </button>
        ))}
      </div>
      <ResetButton />
    </div>
  )
}
