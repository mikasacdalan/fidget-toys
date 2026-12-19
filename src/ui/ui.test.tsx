import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useApp } from '../state/store'
import { useLive } from '../state/live'
import { Dock } from './Dock'
import { InfoCard } from './InfoCard'
import { StepRail } from './StepRail'
import { ResetButton } from './ResetButton'
import { PopItNav } from './PopItNav'
import { useScene } from '../state/scene'
import { createTransition } from '../lib/transition'
import { SoundToggle } from './SoundToggle'
import { useBuild } from '../state/build'
import { createBuild } from '../lib/diySlime'

beforeEach(() => {
  localStorage.clear()
  useApp.setState(useApp.getInitialState())
  useLive.setState({ primaryTick: 0, resetTick: 0, poppedCount: 0, popitFlipping: false })
  useBuild.setState({ build: createBuild(1), tool: 'charms', beat: null })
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

describe('InfoCard', () => {
  const card = () => within(screen.getByRole('region', { name: 'Instructions' }))

  it('names the pop-it shape and how to play it, and keeps it there', () => {
    act(() => useApp.getState().setToy('popit'))
    render(<InfoCard />)
    expect(card().getByText('round')).toBeInTheDocument()
    expect(card().getByText('tap or drag to pop')).toBeInTheDocument()
    act(() => useApp.getState().markHintSeen('popit'))
    expect(card().getByText('tap or drag to pop')).toBeVisible()
    act(() => useApp.getState().setPopitVariant('watermelon'))
    expect(card().getByText('watermelon')).toBeInTheDocument()
  })

  it('tells the spinner to flick, with no action', () => {
    act(() => useApp.getState().setToy('spinner'))
    render(<InfoCard />)
    expect(card().getByText('flick to spin')).toBeInTheDocument()
    expect(card().queryAllByRole('button')).toHaveLength(0)
  })
})

describe('slime card and steps', () => {
  const steps = () => within(screen.getByRole('list', { name: 'Slime steps' }))
  const current = () => steps().getAllByRole('button').findIndex((b) => b.getAttribute('aria-current') === 'step')

  it('the card has a back button from the second step on, keeping what was made', () => {
    render(<InfoCard />)
    expect(screen.queryByRole('button', { name: /^back to/ })).toBeNull()
    act(() => useBuild.getState().send({ type: 'dispense', kind: 'star' }))
    act(() => useBuild.getState().send({ type: 'next' }))
    expect(screen.getByText('pick your material')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'back to charms' }))
    expect(screen.getByText('pick your charms')).toBeInTheDocument()
    expect(useBuild.getState().build.cup.length).toBeGreaterThan(0)
  })

  /** Next plays the step's little finish; pressing it again skips straight on. */
  const advance = (name: string) => {
    fireEvent.click(screen.getByRole('button', { name }))
    expect(useBuild.getState().beat).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name }))
  }

  it('a finishing step shows its check drawing in, then the next one is current', () => {
    render(<StepRail />)
    act(() => useBuild.getState().send({ type: 'dispense', kind: 'star' }))
    act(() => useBuild.getState().next())
    const first = steps().getAllByRole('button')[0]
    expect(first).toHaveAttribute('data-state', 'finishing')
    expect(first.querySelector('.rail-check')).not.toBeNull()
    act(() => useBuild.getState().next())
    expect(current()).toBe(1)
    expect(steps().getAllByRole('button')[0].querySelector('.rail-check')).not.toBeNull()
  })

  it('walks the four steps: the card holds the instruction and action, the column the steps', () => {
    render(
      <>
        <InfoCard />
        <StepRail />
      </>,
    )
    // Four round step buttons; the current one is named beside it, the ones ahead can't be pressed.
    expect(steps().getAllByRole('listitem')).toHaveLength(4)
    expect(current()).toBe(0)
    expect(screen.getByText('charms', { selector: '.rail-label' })).toBeInTheDocument()
    expect(steps().getByRole('button', { name: 'material' })).toBeDisabled()
    expect(screen.getByText('0/12')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'next' })).toBeDisabled()

    act(() => useBuild.getState().send({ type: 'dispense', kind: 'heart' }))
    expect(screen.getByText('2/12')).toBeInTheDocument()
    advance('next')
    expect(current()).toBe(1)
    expect(screen.getByText('pick your material')).toBeInTheDocument()

    const bases = within(screen.getByRole('group', { name: 'Slime base' }))
    expect(bases.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Butter', 'Clear', 'Crunchy'])
    expect(screen.getByRole('button', { name: 'next' })).toBeDisabled()
    fireEvent.click(bases.getByRole('button', { name: 'Butter' }))
    expect(useBuild.getState().build.material).toBe('butter')
    // Only the chosen base's name shows in the card, no description.
    expect(screen.queryByText('soft and spreadable')).toBeNull()
    expect(screen.getByText('butter')).toBeInTheDocument()
    advance('next')

    // The toppings tools hang under their step in the column.
    const tools = within(screen.getByRole('group', { name: 'Topping' }))
    expect(tools.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['glitter', 'drizzle', 'charms'])
    expect(tools.getByRole('button', { name: 'charms' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(tools.getByRole('button', { name: 'glitter' }))
    expect(useBuild.getState().tool).toBe('glitter')
    expect(screen.getByText('glitter', { selector: '.rail-label' })).toBeInTheDocument()

    // A done step takes you back to it, keeping what was made.
    fireEvent.click(steps().getByRole('button', { name: 'back to material' }))
    expect(useBuild.getState().build.step).toBe('material')
    expect(useBuild.getState().build.material).toBe('butter')
    expect(screen.queryByRole('group', { name: 'Topping' })).toBeNull()
    advance('next')

    advance('done')
    expect(current()).toBe(3)
    expect(screen.getByText('butter · press and pull')).toBeInTheDocument()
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
    // A round icon in the right-hand column, its label only on hover or focus.
    expect(btn).toHaveClass('rail-btn')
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

describe('PopItNav', () => {
  beforeEach(() => useScene.setState({ tr: createTransition('popit:round', true), queue: [] }))

  it('steps through the shapes either way, wrapping round, and slides the scene that way', () => {
    render(<PopItNav />)
    fireEvent.click(screen.getByRole('button', { name: 'next shape' }), { detail: 1 })
    expect(useApp.getState().popitVariant).toBe('popsicle')
    expect(useScene.getState().tr).toMatchObject({ target: 'popit:popsicle', phase: 'out', style: 'shape', dir: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'previous shape' }))
    fireEvent.click(screen.getByRole('button', { name: 'previous shape' }))
    expect(useApp.getState().popitVariant).toBe('watermelon')
  })

  it('changes shape on a horizontal touch swipe off the toy, not on a mouse drag', () => {
    render(<PopItNav />)
    const swipe = (pointerType: string, dx: number, dy = 0) => {
      fireEvent.pointerDown(window, { pointerType, isPrimary: true, pointerId: 1, clientX: 200, clientY: 300 })
      fireEvent.pointerUp(window, { pointerType, isPrimary: true, pointerId: 1, clientX: 200 + dx, clientY: 300 + dy })
    }
    swipe('touch', -120)
    expect(useApp.getState().popitVariant).toBe('popsicle')
    swipe('touch', 120)
    expect(useApp.getState().popitVariant).toBe('round')
    swipe('mouse', -120)
    swipe('touch', -30)
    swipe('touch', -80, 120)
    expect(useApp.getState().popitVariant).toBe('round')
  })
})
