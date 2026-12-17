import { Howl, Howler } from 'howler'
import { SOUND_NAMES, type SoundName } from './soundNames'
import { pickOne, spinLoopParams, variation } from '../lib/soundVariation'

const howls = new Map<SoundName, Howl>()

function get(name: SoundName): Howl {
  let h = howls.get(name)
  if (!h) {
    h = new Howl({ src: [`/sounds/${name}.mp3`], preload: true, loop: name === 'spin-loop' })
    howls.set(name, h)
  }
  return h
}

export function preloadAll() {
  SOUND_NAMES.forEach(get)
}

export function setMuted(muted: boolean) {
  Howler.mute(muted)
}

export function play(name: SoundName, baseVolume = 1) {
  const h = get(name)
  const v = variation()
  const id = h.play()
  h.rate(v.rate, id)
  h.volume(v.volume * baseVolume, id)
}

export function playAny(names: readonly SoundName[], baseVolume = 1) {
  if (names.length > 0) play(pickOne(names), baseVolume)
}

let spinId: number | null = null

/** Starts, adjusts or stops the spinner whirr for the current angular velocity. */
export function updateSpinLoop(omega: number) {
  const h = get('spin-loop')
  const p = spinLoopParams(omega)
  if (p.volume === 0) {
    if (spinId !== null) {
      h.stop(spinId)
      spinId = null
    }
    return
  }
  if (spinId === null) spinId = h.play()
  h.rate(p.rate, spinId)
  h.volume(p.volume, spinId)
}
