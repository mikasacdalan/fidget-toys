import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from '../state/store'
import { useLive } from '../state/live'
import { Dock } from './Dock'
import { Hint } from './Hint'
import { Rpm } from './Rpm'
import { SoundToggle } from './SoundToggle'
import { TextureSwatches } from './TextureSwatches'

beforeEach(() => {
  localStorage.clear()
  useApp.setState(useApp.getInitialState())
  useLive.setState({ rpm: 0, primaryTick: 0 })
})

describe('Dock', () => {
  it('shows three toys and marks the current one', () => {
    render(<Dock />)
    expect(screen.getAllByRole('button')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Slime' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('switches toy on click', () => {
    render(<Dock />)
    fireEvent.click(screen.getByRole('button', { name: 'Pop-it' }))
    expect(useApp.getState().toy).toBe('popit')
    expect(screen.getByRole('button', { name: 'Pop-it' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('SoundToggle', () => {
  it('starts off and toggles on', () => {
    render(<SoundToggle />)
    const btn = screen.getByRole('button', { name: 'sound off' })
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(btn)
    expect(useApp.getState().soundOn).toBe(true)
    expect(screen.getByRole('button', { name: 'sound on' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Hint', () => {
  it('shows the current toy hint until it is seen', () => {
    render(<Hint />)
    const hint = screen.getByText('press and pull')
    expect(hint).toHaveAttribute('data-visible', 'true')
    act(() => useApp.getState().markHintSeen('slime'))
    expect(screen.getByText('press and pull')).toHaveAttribute('data-visible', 'false')
  })
})

describe('TextureSwatches', () => {
  it('shows three textures and switches on click', () => {
    render(<TextureSwatches />)
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByRole('radio', { name: 'Glossy' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Butter' }))
    expect(useApp.getState().slimeTexture).toBe('butter')
  })
})

describe('Rpm', () => {
  it('shows the live rpm', () => {
    render(<Rpm />)
    expect(screen.getByText('0 rpm')).toBeInTheDocument()
    act(() => useLive.getState().setRpm(312))
    expect(screen.getByText('312 rpm')).toBeInTheDocument()
  })
})
