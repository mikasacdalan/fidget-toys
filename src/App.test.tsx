import { act, fireEvent, render, screen } from '@testing-library/react'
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

beforeEach(() => {
  localStorage.clear()
  useApp.setState(useApp.getInitialState())
  useBuild.setState({ build: createBuild(1), tool: 'charms' })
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

  it('shows the pop-it shapes and reset only on the pop-it', () => {
    render(<App />)
    expect(screen.queryByRole('group', { name: 'Pop-it shape' })).toBeNull()
    act(() => useApp.getState().setToy('popit'))
    expect(screen.getByRole('group', { name: 'Pop-it shape' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'reset' })).toBeInTheDocument()
  })

  it('Enter moves the slime build on once the step allows it', () => {
    render(<App />)
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(useBuild.getState().build.step).toBe('charms')
    act(() => useBuild.getState().send({ type: 'dispense', kind: 'pearl' }))
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(useBuild.getState().build.step).toBe('material')
  })
})
