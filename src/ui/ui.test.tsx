import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from '../state/store'
import { useLive } from '../state/live'
import { Dock } from './Dock'
import { Hint } from './Hint'
import { ResetButton } from './ResetButton'
import { SoundToggle } from './SoundToggle'
import { SlimeSteps } from './SlimeSteps'
import { useBuild } from '../state/build'
import { createBuild } from '../lib/diySlime'

beforeEach(() => {
  localStorage.clear()
  useApp.setState(useApp.getInitialState())
  useLive.setState({ primaryTick: 0, resetTick: 0, poppedCount: 0, popitFlipping: false })
  useBuild.setState({ build: createBuild(1), tool: 'charms' })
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

describe('Hint', () => {
  it('shows the current toy hint until it is seen', () => {
    act(() => useApp.getState().setToy('popit'))
    render(<Hint />)
    expect(screen.getByText('tap or drag to pop')).toHaveAttribute('data-visible', 'true')
    act(() => useApp.getState().markHintSeen('popit'))
    expect(screen.getByText('tap or drag to pop')).toHaveAttribute('data-visible', 'false')
    expect(screen.getByText('tap or drag to pop')).toHaveAttribute('aria-hidden', 'true')
  })

  it('follows the slime build step', () => {
    render(<Hint />)
    expect(screen.getByText('turn a knob for charms')).toHaveAttribute('data-visible', 'true')
    act(() => useBuild.getState().send({ type: 'dispense', kind: 'star' }))
    expect(screen.getByText('turn a knob for charms')).toHaveAttribute('data-visible', 'false')
    act(() => useBuild.getState().send({ type: 'next' }))
    expect(screen.getByText('choose a base')).toHaveAttribute('data-visible', 'true')
  })
})

describe('SlimeSteps', () => {
  const steps = () => within(screen.getByRole('list', { name: 'Slime steps' }))

  it('walks the four steps with quiet controls', () => {
    render(<SlimeSteps />)
    expect(steps().getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1 charms', '2 material', '3 toppings', '4 play'])
    expect(steps().getByText('1 charms')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByText('cup empty')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'next' })).toBeDisabled()

    act(() => useBuild.getState().send({ type: 'dispense', kind: 'heart' }))
    expect(screen.getByText('3 hearts')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'next' }))
    expect(steps().getByText('2 material')).toHaveAttribute('aria-current', 'step')

    const bases = within(screen.getByRole('group', { name: 'Slime base' }))
    expect(bases.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Clear', 'Butter', 'Cloud'])
    expect(screen.getByRole('button', { name: 'next' })).toBeDisabled()
    fireEvent.click(bases.getByRole('button', { name: 'Butter' }))
    expect(useBuild.getState().build.material).toBe('butter')
    fireEvent.click(screen.getByRole('button', { name: 'next' }))

    const tools = within(screen.getByRole('group', { name: 'Topping' }))
    expect(tools.getByRole('button', { name: 'charms 3' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(tools.getByRole('button', { name: 'glitter' }))
    expect(useBuild.getState().tool).toBe('glitter')
    fireEvent.click(screen.getByRole('button', { name: 'done' }))
    expect(steps().getByText('4 play')).toHaveAttribute('aria-current', 'step')
    expect(useApp.getState().lastSlime?.material).toBe('butter')

    fireEvent.click(screen.getByRole('button', { name: 'start over' }))
    expect(steps().getByText('1 charms')).toHaveAttribute('aria-current', 'step')
    expect(useBuild.getState().build.cup).toEqual([])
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
