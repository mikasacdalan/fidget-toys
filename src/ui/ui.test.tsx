import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from '../state/store'
import { useLive } from '../state/live'
import { Dock } from './Dock'
import { Hint } from './Hint'
import { ResetButton } from './ResetButton'
import { PopItControls } from './PopItControls'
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
    expect(screen.getByText('turn a knob')).toHaveAttribute('data-visible', 'true')
    act(() => useBuild.getState().send({ type: 'dispense', kind: 'star' }))
    expect(screen.getByText('turn a knob')).toHaveAttribute('data-visible', 'false')
    act(() => useBuild.getState().send({ type: 'next' }))
    expect(screen.getByText('pick a base')).toHaveAttribute('data-visible', 'true')
  })
})

describe('SlimeSteps', () => {
  const steps = () => within(screen.getByRole('list', { name: 'Slime steps' }))

  const current = () => steps().getAllByRole('listitem').findIndex((li) => li.getAttribute('aria-current') === 'step')

  it('walks the four steps with few, one-word controls', () => {
    render(<SlimeSteps />)
    // Four dots; only the current step is named.
    expect(steps().getAllByRole('listitem')).toHaveLength(4)
    expect(current()).toBe(0)
    expect(screen.getByText('charms', { selector: '.step-name' })).toBeInTheDocument()
    expect(screen.getByText('0/12')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'next' })).toBeDisabled()

    act(() => useBuild.getState().send({ type: 'dispense', kind: 'heart' }))
    expect(screen.getByText('2/12')).toBeInTheDocument()
    expect(screen.queryByText(/hearts/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'next' }))
    expect(current()).toBe(1)
    expect(screen.getByText('material', { selector: '.step-name' })).toBeInTheDocument()

    const bases = within(screen.getByRole('group', { name: 'Slime base' }))
    expect(bases.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Butter', 'Clear', 'Crunchy'])
    expect(screen.getByRole('button', { name: 'next' })).toBeDisabled()
    fireEvent.click(bases.getByRole('button', { name: 'Butter' }))
    expect(useBuild.getState().build.material).toBe('butter')
    fireEvent.click(screen.getByRole('button', { name: 'next' }))

    const tools = within(screen.getByRole('group', { name: 'Topping' }))
    expect(tools.getAllByRole('button').map((b) => b.textContent)).toEqual(['glitter', 'drizzle', 'charms'])
    expect(tools.getByRole('button', { name: 'charms' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(tools.getByRole('button', { name: 'glitter' }))
    expect(useBuild.getState().tool).toBe('glitter')
    fireEvent.click(screen.getByRole('button', { name: 'done' }))
    expect(current()).toBe(3)
    expect(useApp.getState().lastSlime?.material).toBe('butter')

    fireEvent.click(screen.getByRole('button', { name: 'again' }))
    expect(current()).toBe(0)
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

describe('PopItControls', () => {
  it('offers three shapes, marks the current one and remembers a pick', () => {
    render(<PopItControls />)
    const shapes = within(screen.getByRole('group', { name: 'Pop-it shape' }))
    expect(shapes.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Round', 'Popsicle', 'Watermelon'])
    expect(shapes.getByRole('button', { name: 'Round' })).toHaveAttribute('aria-pressed', 'true')
    const popsicle = shapes.getByRole('button', { name: 'Popsicle' })
    popsicle.focus()
    fireEvent.click(popsicle, { detail: 1 })
    expect(useApp.getState().popitVariant).toBe('popsicle')
    expect(popsicle).toHaveAttribute('aria-pressed', 'true')
    expect(popsicle).not.toBe(document.activeElement)
    expect(screen.getByRole('button', { name: 'reset' })).toBeInTheDocument()
  })
})
