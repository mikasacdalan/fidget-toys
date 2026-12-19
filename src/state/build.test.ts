import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTO_ADVANCE_MS, DISPENSE_SETTLE_MS, MAX_CHARMS } from '../lib/diySlime'
import { BEAT_MS } from '../lib/stepBeat'
import { restartBuild, useBuild } from './build'

describe('build store: full cups move on by themselves', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    restartBuild()
  })
  afterEach(() => vi.useRealTimers())

  const fill = () => {
    const { send } = useBuild.getState()
    while (useBuild.getState().build.cup.length < MAX_CHARMS) send({ type: 'dispense', kind: 'star' })
  }

  it('moves on to the material after the last charms settle and the cups\' little finish', () => {
    fill()
    expect(useBuild.getState().build.step).toBe('charms')
    vi.advanceTimersByTime(DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS - 50)
    expect(useBuild.getState().build.step).toBe('charms')
    expect(useBuild.getState().beat).toBeNull()
    vi.advanceTimersByTime(100)
    // The finish beat runs first...
    expect(useBuild.getState().beat?.from).toBe('charms')
    expect(useBuild.getState().build.step).toBe('charms')
    vi.advanceTimersByTime(BEAT_MS.charms)
    // ...then on.
    expect(useBuild.getState().build.step).toBe('material')
    expect(useBuild.getState().beat).toBeNull()
  })

  it('does not move on twice if "next" was pressed first, nor after start over', () => {
    fill()
    useBuild.getState().send({ type: 'next' })
    vi.advanceTimersByTime(DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS + BEAT_MS.charms + 100)
    expect(useBuild.getState().build.step).toBe('material')
    restartBuild()
    fill()
    restartBuild()
    vi.advanceTimersByTime(DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS + BEAT_MS.charms + 100)
    expect(useBuild.getState().build.step).toBe('charms')
  })

  it('a part-filled cup waits for "next"', () => {
    useBuild.getState().send({ type: 'dispense', kind: 'heart' })
    vi.advanceTimersByTime(10_000)
    expect(useBuild.getState().build.step).toBe('charms')
  })
})

describe('build store: the finish beat between steps', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    restartBuild()
    useBuild.getState().send({ type: 'dispense', kind: 'star' })
  })
  afterEach(() => vi.useRealTimers())

  it('next plays the step\'s finish, then moves on once', () => {
    useBuild.getState().next()
    expect(useBuild.getState().build.step).toBe('charms')
    expect(useBuild.getState().beat?.from).toBe('charms')
    vi.advanceTimersByTime(BEAT_MS.charms + 10)
    expect(useBuild.getState().build.step).toBe('material')
    vi.advanceTimersByTime(5000)
    expect(useBuild.getState().build.step).toBe('material')
  })

  it('next again during the finish skips straight ahead, with no second move later', () => {
    useBuild.getState().next()
    vi.advanceTimersByTime(100)
    useBuild.getState().next()
    expect(useBuild.getState().build.step).toBe('material')
    expect(useBuild.getState().beat).toBeNull()
    vi.advanceTimersByTime(BEAT_MS.charms + 100)
    expect(useBuild.getState().build.step).toBe('material')
  })

  it('starting over during the finish cancels it', () => {
    useBuild.getState().next()
    restartBuild()
    expect(useBuild.getState().beat).toBeNull()
    vi.advanceTimersByTime(BEAT_MS.charms + 100)
    expect(useBuild.getState().build.step).toBe('charms')
  })
})
