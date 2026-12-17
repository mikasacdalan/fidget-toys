import { useApp } from '../state/store'

export function SoundToggle() {
  const soundOn = useApp((s) => s.soundOn)
  const toggle = useApp((s) => s.toggleSound)
  return (
    <button type="button" className="sound-toggle" aria-label="Sound" aria-pressed={soundOn} onClick={toggle}>
      {soundOn ? 'sound on' : 'sound off'}
    </button>
  )
}
