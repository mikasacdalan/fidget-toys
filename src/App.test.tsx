import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
import { useApp } from './state/store'
import { useBuild } from './state/build'
import { createBuild } from './lib/diySlime'
import { useScene } from './state/scene'
import { createTransition } from './lib/transition'

beforeEach(() => {
  localStorage.clear()
  useApp.setState(useApp.getInitialState())
  useBuild.setState({ build: createBuild(1), tool: 'charms' })
  useScene.setState({ tr: createTransition('slime:charms', true), queue: [] })
})

describe('App', () => {
  it('shows the wordmark, sound toggle and dock', () => {
    render(<App />)
    expect(screen.getByText('fidget room')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sound' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Surface' })).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Toys' })).toBeInTheDocument()
  })

  it('shows the slime build steps only on slime', () => {
    render(<App />)
    expect(screen.getByRole('list', { name: 'Slime steps' })).toBeInTheDocument()
  })

  it('hides the slime build steps on other toys', () => {
    act(() => useApp.getState().setToy('popit'))
    render(<App />)
    expect(screen.queryByRole('list', { name: 'Slime steps' })).toBeNull()
  })

  it('shows the shape chevrons and reset only on the pop-it, and no second row of tabs', () => {
    render(<App />)
    expect(screen.queryByRole('button', { name: 'next shape' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'reset' })).toBeNull()
    act(() => useApp.getState().setToy('popit'))
    expect(screen.getByRole('button', { name: 'next shape' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'previous shape' })).toBeInTheDocument()
    // Reset sits in the right-hand column, not in the header or beside the dock.
    expect(screen.getByRole('button', { name: 'reset' }).closest('.rail')).not.toBeNull()
    expect(screen.getByRole('banner')).not.toContainElement(screen.getByRole('button', { name: 'reset' }))
    // The dock is alone in the footer: three toys and nothing else.
    expect(screen.getByRole('contentinfo').querySelectorAll('button')).toHaveLength(3)
    // The instruction card names the shape.
    expect(within(screen.getByRole('region', { name: 'Instructions' })).getByText('round')).toBeInTheDocument()
  })

  it('lays the slime out with the card bottom left and the steps on the right, apart from the dock', () => {
    render(<App />)
    const card = screen.getByRole('region', { name: 'Instructions' })
    expect(within(card).getByRole('button', { name: 'next' })).toBeInTheDocument()
    const steps = screen.getByRole('list', { name: 'Slime steps' })
    expect(steps.closest('.rail')).not.toBeNull()
    expect(screen.getByRole('contentinfo')).not.toContainElement(card)
    expect(screen.getByRole('contentinfo')).not.toContainElement(steps)
    expect(screen.queryByRole('button', { name: 'reset' })).toBeNull()
  })

  it('shows neither steps nor reset on the spinner', () => {
    act(() => useApp.getState().setToy('spinner'))
    render(<App />)
    expect(screen.queryByRole('list', { name: 'Slime steps' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'reset' })).toBeNull()
    expect(screen.getByText('flick to spin')).toBeInTheDocument()
  })

  it('asks the canvas for the scene the controls point at', () => {
    render(<App />)
    act(() => useApp.getState().setToy('popit'))
    expect(useScene.getState().tr.target).toBe('popit:round')
    fireEvent.keyDown(window, { key: ']' })
    expect(useApp.getState().popitVariant).toBe('popsicle')
    expect(useScene.getState().tr.target).toBe('popit:popsicle')
  })

  it('Enter moves the slime build on once the step allows it', () => {
    render(<App />)
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(useBuild.getState().build.step).toBe('charms')
    act(() => useBuild.getState().send({ type: 'dispense', kind: 'bead' }))
    // The step's little finish first; Enter again skips straight on.
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(useBuild.getState().beat?.from).toBe('charms')
    expect(useBuild.getState().build.step).toBe('charms')
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(useBuild.getState().build.step).toBe('material')
  })
})
