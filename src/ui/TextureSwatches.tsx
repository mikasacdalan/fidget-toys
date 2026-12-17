import type { CSSProperties } from 'react'
import { SLIME, SLIME_TEXTURES } from '../lib/slimeTextures'
import { useApp } from '../state/store'

export function TextureSwatches() {
  const current = useApp((s) => s.slimeTexture)
  const setTexture = useApp((s) => s.setSlimeTexture)
  return (
    <div className="swatches" role="group" aria-label="Slime texture">
      {SLIME_TEXTURES.map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={t === current}
          aria-label={SLIME[t].label}
          className="swatch"
          style={{ '--swatch': SLIME[t].color } as CSSProperties}
          onClick={(e) => {
            setTexture(t)
            if (e.detail > 0) e.currentTarget.blur()
          }}
        />
      ))}
    </div>
  )
}
