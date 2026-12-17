import type { ReactElement } from 'react'
import { TOY_META, TOYS, type Toy } from '../lib/toys'
import { useApp } from '../state/store'

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const }

const ICONS: Record<Toy, ReactElement> = {
  slime: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M4 16c0-4 3-7 8-7s8 3 8 7c0 2-2 3-8 3s-8-1-8-3z" />
    </svg>
  ),
  popit: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect {...stroke} x="4" y="4" width="16" height="16" rx="4" />
      {[8.5, 15.5].flatMap((x) => [8.5, 15.5].map((y) => <circle key={`${x}-${y}`} {...stroke} cx={x} cy={y} r="2" />))}
    </svg>
  ),
  spinner: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle {...stroke} cx="12" cy="12" r="2.2" />
      {[0, 120, 240].map((deg) => {
        const r = (deg - 90) * (Math.PI / 180)
        return <circle key={deg} {...stroke} cx={12 + Math.cos(r) * 6.5} cy={12 + Math.sin(r) * 6.5} r="3.2" />
      })}
    </svg>
  ),
}

export function Dock() {
  const toy = useApp((s) => s.toy)
  const setToy = useApp((s) => s.setToy)
  return (
    <nav className="dock" aria-label="Toys">
      {TOYS.map((t) => (
        <button
          key={t}
          type="button"
          className="dock-btn"
          aria-label={TOY_META[t].label}
          aria-pressed={t === toy}
          onClick={(e) => {
            setToy(t)
            if (e.detail > 0) e.currentTarget.blur()
          }}
        >
          {ICONS[t]}
        </button>
      ))}
    </nav>
  )
}
