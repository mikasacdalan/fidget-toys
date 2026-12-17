import { SLIME, SLIME_TEXTURES } from '../lib/slimeTextures'
import { useApp } from '../state/store'

export function TextureSwatches() {
  const current = useApp((s) => s.slimeTexture)
  const setTexture = useApp((s) => s.setSlimeTexture)
  return (
    <div className="swatches" role="radiogroup" aria-label="Slime texture">
      {SLIME_TEXTURES.map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={t === current}
          aria-label={SLIME[t].label}
          className="swatch"
          style={{ backgroundColor: SLIME[t].color }}
          onClick={() => setTexture(t)}
        />
      ))}
    </div>
  )
}
