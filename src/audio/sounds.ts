import { Howl, Howler } from 'howler'
import { LOOP_NAMES, SOUND_NAMES, type LoopName, type SoundName } from './soundNames'
import { pickOne, spinLoopParams, variation } from '../lib/soundVariation'

type LoadState = 'loading' | 'loaded' | 'failed'

const MIN_GAP_MS = 35

const howls = new Map<SoundName, Howl>()
const states = new Map<SoundName, LoadState>()
const lastPlayed = new Map<SoundName, number>()
let muted = true
let spinId: number | null = null
/** Playing loop voices (other than the spinner's), by name. */
const loopIds = new Map<LoopName, number>()

function get(name: SoundName): Howl {
  let h = howls.get(name)
  if (!h) {
    states.set(name, 'loading')
    h = new Howl({
      src: [`${import.meta.env.BASE_URL}sounds/${name}.wav`],
      preload: true,
      loop: (LOOP_NAMES as readonly string[]).includes(name),
      onload: () => states.set(name, 'loaded'),
      onloaderror: () => {
        states.set(name, 'failed')
        if (name === 'spin-loop') spinId = null
        loopIds.delete(name as LoopName)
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
  if (value) stopAllLoops()
}

/**
 * Plays a one-shot with a little random pitch and loudness. `pan` (-1..1) places it left or right;
 * `rate` scales its pitch on top of the random variation.
 */
export function play(name: SoundName, baseVolume = 1, pan = 0, rate = 1) {
  if (muted) return
  const h = get(name)
  if (states.get(name) !== 'loaded') return
  const now = performance.now()
  if (now - (lastPlayed.get(name) ?? -Infinity) < MIN_GAP_MS) return
  lastPlayed.set(name, now)
  const v = variation()
  const id = h.play()
  h.rate(v.rate * rate, id)
  h.volume(v.volume * baseVolume, id)
  if (pan !== 0) h.stereo(Math.max(-1, Math.min(1, pan)), id)
}

export function playAny(names: readonly SoundName[], baseVolume = 1, pan = 0, rate = 1) {
  if (names.length > 0) play(pickOne(names), baseVolume, pan, rate)
}

export function stopSpinLoop() {
  if (spinId !== null) {
    get('spin-loop').stop(spinId)
    spinId = null
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopSpinLoop()
      stopAllLoops()
    }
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

/**
 * Holds a looping sound at this volume and playback rate: starts it if needed, adjusts it while it
 * plays, and stops it at volume 0. Called every frame while something drives it.
 */
export function setLoop(name: LoopName, volume: number, rate = 1) {
  const id = loopIds.get(name)
  if (muted || volume <= 0) {
    if (id !== undefined) {
      get(name).stop(id)
      loopIds.delete(name)
    }
    return
  }
  const h = get(name)
  if (states.get(name) !== 'loaded') return
  let playing = id
  if (playing === undefined) {
    playing = h.play()
    // Start somewhere new in the loop each time, so drags do not all open the same way.
    h.seek(Math.random() * h.duration(), playing)
    loopIds.set(name, playing)
  }
  h.rate(rate, playing)
  h.volume(volume, playing)
}

export function stopAllLoops() {
  for (const [name, id] of loopIds) get(name).stop(id)
  loopIds.clear()
}
