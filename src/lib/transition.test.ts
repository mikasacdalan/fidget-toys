import { describe, expect, it } from 'vitest'
import { advance, createTransition, DURATIONS, look, parseScene, request, sceneKey, slimeStage, type Transition } from './transition'

const run = (s: Transition, seconds: number, reduced = false) => {
  for (let t = 0; t < seconds; t += 1 / 60) s = advance(s, 1 / 60, reduced)
  return s
}

describe('scene keys', () => {
  it('names a scene by toy, pop-it shape and slime stage', () => {
    expect(sceneKey('spinner', 'round', 'charms')).toBe('spinner')
    expect(sceneKey('popit', 'watermelon', 'charms')).toBe('popit:watermelon')
    expect(sceneKey('slime', 'round', 'material')).toBe('slime:material')
    // Toppings and play share the tub: no transition between them.
    expect(slimeStage('toppings')).toBe('tub')
    expect(sceneKey('slime', 'round', 'play')).toBe(sceneKey('slime', 'round', 'toppings'))
    expect(parseScene('popit:popsicle')).toEqual({ toy: 'popit', part: 'popsicle' })
    expect(parseScene('spinner')).toEqual({ toy: 'spinner', part: '' })
  })
})

describe('transition', () => {
  it('fades the first scene in, then rests', () => {
    let s = createTransition('spinner')
    expect(s.phase).toBe('in')
    expect(look(s).alpha).toBe(0)
    s = run(s, 1)
    expect(s.phase).toBe('idle')
    expect(look(s)).toEqual({ alpha: 1, x: 0, y: 0, scale: 1 })
    expect(advance(s, 0.1)).toBe(s)
  })

  it('eases the old toy out, then shows the new one and eases it in', () => {
    let s = request(createTransition('spinner', true), 'popit:round')
    expect(s).toMatchObject({ shown: 'spinner', target: 'popit:round', phase: 'out', style: 'toy' })
    s = advance(s, DURATIONS.toy.out / 2)
    const mid = look(s)
    expect(mid.alpha).toBeGreaterThan(0)
    expect(mid.alpha).toBeLessThan(1)
    expect(mid.y).toBeLessThan(0) // sinking
    s = advance(s, DURATIONS.toy.out / 2 + 0.001)
    expect(s).toMatchObject({ shown: 'popit:round', phase: 'in' })
    expect(look(s).alpha).toBeLessThan(0.05)
    s = run(s, DURATIONS.toy.in + 0.05)
    expect(s.phase).toBe('idle')
  })

  it('takes about 120 ms out and 220 ms in for a toy', () => {
    let s = request(createTransition('spinner', true), 'slime:charms')
    s = advance(s, 0.11)
    expect(s.phase).toBe('out')
    s = advance(s, 0.02)
    expect(s.phase).toBe('in')
    s = advance(s, 0.2)
    expect(s.phase).toBe('in')
    s = advance(s, 0.03)
    expect(s.phase).toBe('idle')
  })

  it('slides pop-it shapes the way of the chevron', () => {
    let s = request(createTransition('popit:round', true), 'popit:popsicle', 1)
    expect(s.style).toBe('shape')
    s = advance(s, DURATIONS.shape.out / 2)
    expect(look(s).x).toBeLessThan(0) // the old one leaves to the left
    s = run(s, DURATIONS.shape.out)
    expect(s.shown).toBe('popit:popsicle')
    expect(look(s).x).toBeGreaterThan(0) // the new one comes in from the right
    let back = request(createTransition('popit:popsicle', true), 'popit:round', -1)
    back = advance(back, 0.05)
    expect(look(back).x).toBeGreaterThan(0)
  })

  it('crossfades slime steps', () => {
    const s = request(createTransition('slime:charms', true), 'slime:material')
    expect(s.style).toBe('step')
  })

  it('only fades with reduced motion, and quickly', () => {
    let s = request(createTransition('popit:round', true), 'popit:popsicle', 1)
    s = advance(s, 0.05, true)
    expect(look(s, true).x).toBe(0)
    expect(look(s, true).y).toBe(0)
    s = run(s, 0.3, true)
    expect(s.phase).toBe('idle')
  })

  it('goes to the latest choice when asked again while easing out', () => {
    let s = request(createTransition('spinner', true), 'popit:round')
    s = advance(s, 0.1)
    s = request(s, 'slime:charms')
    expect(s).toMatchObject({ phase: 'out', target: 'slime:charms' })
    s = run(s, 1)
    expect(s).toMatchObject({ shown: 'slime:charms', phase: 'idle' })
  })

  it('turns round, without a jump, when the shown scene is asked for again', () => {
    let s = request(createTransition('spinner', true), 'popit:round')
    s = advance(s, 0.1)
    const before = look(s).alpha
    s = request(s, 'spinner')
    expect(s.phase).toBe('in')
    expect(look(s).alpha).toBeCloseTo(before, 6)
    s = run(s, 1)
    expect(s).toMatchObject({ shown: 'spinner', phase: 'idle' })
  })

  it('turns round from easing in to easing out for another change', () => {
    let s = request(createTransition('spinner', true), 'popit:round')
    s = run(s, DURATIONS.toy.out + 0.1)
    expect(s.phase).toBe('in')
    const before = look(s).alpha
    s = request(s, 'spinner')
    expect(s).toMatchObject({ phase: 'out', shown: 'popit:round', target: 'spinner' })
    expect(look(s).alpha).toBeCloseTo(before, 6)
    s = run(s, 1)
    expect(s).toMatchObject({ shown: 'spinner', phase: 'idle' })
  })

  it('ignores a repeat request and bad time steps', () => {
    const s = createTransition('spinner', true)
    expect(request(s, 'spinner')).toBe(s)
    const moving = request(s, 'popit:round')
    expect(advance(moving, NaN)).toBe(moving)
    expect(advance(moving, -1)).toBe(moving)
    expect(request(moving, 'popit:round')).toBe(moving)
  })

  it('never gets stuck, whatever is asked in between', () => {
    const keys = ['spinner', 'popit:round', 'popit:popsicle', 'slime:charms', 'slime:tub']
    let s = createTransition('spinner')
    for (let i = 0; i < 200; i++) {
      if (i % 3 === 0) s = request(s, keys[(i * 7) % keys.length], i % 2 ? 1 : -1)
      s = advance(s, 0.03)
      const l = look(s)
      expect(l.alpha).toBeGreaterThanOrEqual(0)
      expect(l.alpha).toBeLessThanOrEqual(1)
    }
    s = run(s, 2)
    expect(s.phase).toBe('idle')
    expect(s.shown).toBe(s.target)
  })

  it('a slime step hands over slower and softer than a toy switch, settling in from a touch small', () => {
    expect(DURATIONS.step.out).toBeGreaterThanOrEqual(0.3)
    expect(DURATIONS.step.in).toBeGreaterThanOrEqual(0.4)
    expect(DURATIONS.toy.out + DURATIONS.toy.in).toBeLessThan(0.4)
    let s = request(createTransition('slime:charms', true), 'slime:material')
    expect(s.style).toBe('step')
    s = advance(s, DURATIONS.step.out + 0.01)
    expect(s.shown).toBe('slime:material')
    const early = look(s)
    expect(early.scale).toBeLessThan(1)
    s = advance(s, DURATIONS.step.in)
    expect(look(s)).toEqual({ alpha: 1, x: 0, y: 0, scale: 1 })
    expect(look(request(createTransition('slime:charms', true), 'slime:material'), true).scale).toBe(1)
  })
})
