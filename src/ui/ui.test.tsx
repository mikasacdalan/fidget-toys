import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from '../state/store'
import { useLive } from '../state/live'
import { Dock } from './Dock'
import { Hint } from './Hint'
import { ResetButton } from './ResetButton'
import { Rpm } from './Rpm'
import { SoundToggle } from './SoundToggle'
import { SurfaceToggle } from './SurfaceToggle'
import { TextureSwatches } from './TextureSwatches'

beforeEach(() => {
  localStorage.clear()
  useApp.setState(useApp.getInitialState())
  useLive.setState({ rpm: 0, primaryTick: 0, resetTick: 0, poppedCount: 0, popitFlipping: false })
})

describe('Dock', () => {
  it('shows three toys and marks the current one', () => {
    render(<Dock />)
    expect(within(screen.getByRole('navigation', { name: 'Toys' })).getAllByRole('button')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Slime' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('blurs the button after a pointer click', () => {
    render(<Dock />)
    const button = screen.getByRole('button', { name: 'Pop-it' })
    button.focus()
    fireEvent.click(button, { detail: 1 })
    expect(button).not.toBe(document.activeElement)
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
    const btn = screen.getByRole('button', { name: 'Sound' })
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    expect(btn).toHaveTextContent('sound off')
    fireEvent.click(btn)
    expect(useApp.getState().soundOn).toBe(true)
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveTextContent('sound on')
  })
})

describe('SurfaceToggle', () => {
  it('starts on table, switches to fur and back, and blurs after a pointer click', () => {
    render(<SurfaceToggle />)
    const group = within(screen.getByRole('group', { name: 'Surface' }))
    expect(group.getByRole('button', { name: 'table' })).toHaveAttribute('aria-pressed', 'true')
    expect(group.getByRole('button', { name: 'fur' })).toHaveAttribute('aria-pressed', 'false')
    const fur = group.getByRole('button', { name: 'fur' })
    fur.focus()
    fireEvent.click(fur, { detail: 1 })
    expect(useApp.getState().surface).toBe('fur')
    expect(fur).toHaveAttribute('aria-pressed', 'true')
    expect(fur).not.toBe(document.activeElement)
    fireEvent.click(group.getByRole('button', { name: 'table' }))
    expect(useApp.getState().surface).toBe('table')
  })
})

describe('Hint', () => {
  it('shows the current toy hint until it is seen', () => {
    render(<Hint />)
    const hint = screen.getByText('press and pull')
    expect(hint).toHaveAttribute('data-visible', 'true')
    act(() => useApp.getState().markHintSeen('slime'))
    expect(screen.getByText('press and pull')).toHaveAttribute('data-visible', 'false')
    expect(screen.getByText('press and pull')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('TextureSwatches', () => {
  it('shows three textures and switches on click', () => {
    render(<TextureSwatches />)
    const group = within(screen.getByRole('group', { name: 'Slime texture' }))
    expect(group.getAllByRole('button')).toHaveLength(3)
    expect(group.getByRole('button', { name: 'Glossy' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(group.getByRole('button', { name: 'Butter' }))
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

describe('ResetButton', () => {
  it('is inert until something is popped, then requests a reset', () => {
    render(<ResetButton />)
    const btn = screen.getByRole('button', { name: 'reset' })
    expect(btn).toHaveAttribute('type', 'button')
    expect(btn).toBeDisabled()
    act(() => useLive.getState().setPopState(2, false))
    expect(btn).toBeEnabled()
    fireEvent.click(btn, { detail: 1 })
    expect(useLive.getState().resetTick).toBe(1)
    expect(btn).not.toBe(document.activeElement)
  })

  it('is disabled during a flip', () => {
    render(<ResetButton />)
    act(() => useLive.getState().setPopState(18, true))
    expect(screen.getByRole('button', { name: 'reset' })).toBeDisabled()
  })
})
