import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTO_ADVANCE_MS, DISPENSE_SETTLE_MS, MAX_CHARMS } from '../lib/diySlime'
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

  it('moves on to the material a short beat after the last charms settle', () => {
    fill()
    expect(useBuild.getState().build.step).toBe('charms')
    vi.advanceTimersByTime(DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS - 50)
    expect(useBuild.getState().build.step).toBe('charms')
    vi.advanceTimersByTime(100)
    expect(useBuild.getState().build.step).toBe('material')
  })

  it('does not move on twice if "next" was pressed first, nor after start over', () => {
    fill()
    useBuild.getState().send({ type: 'next' })
    vi.advanceTimersByTime(DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS + 100)
    expect(useBuild.getState().build.step).toBe('material')
    restartBuild()
    fill()
    restartBuild()
    vi.advanceTimersByTime(DISPENSE_SETTLE_MS + AUTO_ADVANCE_MS + 100)
    expect(useBuild.getState().build.step).toBe('charms')
  })

  it('a part-filled cup waits for "next"', () => {
    useBuild.getState().send({ type: 'dispense', kind: 'heart' })
    vi.advanceTimersByTime(10_000)
    expect(useBuild.getState().build.step).toBe('charms')
  })
})
