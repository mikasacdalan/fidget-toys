import { Howl, Howler } from 'howler'
import { SOUND_NAMES, type SoundName } from './soundNames'
import { pickOne, spinLoopParams, variation } from '../lib/soundVariation'

type LoadState = 'loading' | 'loaded' | 'failed'

const MIN_GAP_MS = 35

const howls = new Map<SoundName, Howl>()
const states = new Map<SoundName, LoadState>()
const lastPlayed = new Map<SoundName, number>()
let muted = true
let spinId: number | null = null

function get(name: SoundName): Howl {
  let h = howls.get(name)
  if (!h) {
    states.set(name, 'loading')
    h = new Howl({
      src: [`${import.meta.env.BASE_URL}sounds/${name}.wav`],
      preload: true,
      loop: name === 'spin-loop',
      onload: () => states.set(name, 'loaded'),
      onloaderror: () => {
        states.set(name, 'failed')
        if (name === 'spin-loop') spinId = null
      },
    })
    howls.set(name, h)
  }
  return h
}

export function preloadAll() {
  SOUND_NAMES.forEach(get)
}

export function setMuted(value: boolean) {
  muted = value
  Howler.mute(value)
}

export function play(name: SoundName, baseVolume = 1) {
  if (muted) return
  const h = get(name)
  if (states.get(name) !== 'loaded') return
  const now = performance.now()
  if (now - (lastPlayed.get(name) ?? -Infinity) < MIN_GAP_MS) return
  lastPlayed.set(name, now)
  const v = variation()
  const id = h.play()
  h.rate(v.rate, id)
  h.volume(v.volume * baseVolume, id)
}

export function playAny(names: readonly SoundName[], baseVolume = 1) {
  if (names.length > 0) play(pickOne(names), baseVolume)
}

export function stopSpinLoop() {
  if (spinId !== null) {
    get('spin-loop').stop(spinId)
    spinId = null
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSpinLoop()
  })
}

/** Starts, adjusts or stops the spinner whirr for the current angular velocity. */
export function updateSpinLoop(omega: number) {
  if (muted) return stopSpinLoop()
  const h = get('spin-loop')
  if (states.get('spin-loop') !== 'loaded') return
  const p = spinLoopParams(omega)
  if (p.volume === 0) return stopSpinLoop()
  if (spinId === null) spinId = h.play()
  h.rate(p.rate, spinId)
  h.volume(p.volume, spinId)
}
