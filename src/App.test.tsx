import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('./scene/Stage', () => ({ Stage: () => null }))
vi.mock('./audio/sounds', () => ({
  setMuted: vi.fn(),
  preloadAll: vi.fn(),
  play: vi.fn(),
  playAny: vi.fn(),
  updateSpinLoop: vi.fn(),
  stopSpinLoop: vi.fn(),
}))

import { App } from './App'

describe('App', () => {
  it('shows the wordmark, sound toggle and dock', () => {
    render(<App />)
    expect(screen.getByText('still')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sound' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Toys' })).toBeInTheDocument()
  })

  it('shows slime swatches only on slime', () => {
    render(<App />)
    expect(screen.getByRole('group', { name: 'Slime texture' })).toBeInTheDocument()
  })
})
