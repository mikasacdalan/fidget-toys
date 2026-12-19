import { useEffect, useRef } from 'react'
import { play, playAny } from '../../audio/sounds'
import { SLIME } from '../../lib/slimeTextures'
import { useBuild } from '../../state/build'
import { useScene } from '../../state/scene'
import { parseScene, slimeStage } from '../../lib/transition'
import { Dispensers } from './Dispensers'
import { MixBowl } from './MixBowl'
import { SlimeTub } from './SlimeTub'

/**
 * Build your own slime: each step has its own scene. The stage follows the scene transition, so
 * the last one eases out before the next eases in.
 */
/**
 * The sound of each step's finish (with or without motion): a small glassy glint as the cups
 * settle; a soft plop and squish as the spatula's last fold lands; a light shimmer over the
 * toppings, then a gentle "ready" chime.
 */
function useBeatSounds() {
  useEffect(
    () =>
      useBuild.subscribe((s, prev) => {
        const beat = s.beat
        if (!beat || beat === prev.beat) return
        const later = (ms: number, fn: () => void) => window.setTimeout(fn, ms)
        if (beat.from === 'charms') {
          play('chime-glint', 0.32)
          later(90, () => play('charm-drop-2', 0.22, 0, 1.25))
        } else if (beat.from === 'material') {
          const m = s.build.material
          later(120, () => play('base-plop', 0.38, 0, 0.95))
          if (m) later(260, () => playAny(SLIME[m].sounds.press, 0.28, 0, 1.05))
        } else {
          play('glitter-shake', 0.18, 0, 1.15)
          later(260, () => play('chime-ready', 0.3))
        }
      }),
    [],
  )
}

export function Slime() {
  useBeatSounds()
  const step = useBuild((s) => s.build.step)
  const material = useBuild((s) => s.build.material)
  const shown = useScene((s) => s.tr.shown)
  const { toy, part } = parseScene(shown)
  const stage = toy === 'slime' && part ? part : slimeStage(step)
  // The tub may still be easing out after "again" has cleared the base: keep showing the old one.
  const lastMaterial = useRef(material)
  if (material) lastMaterial.current = material
  const base = material ?? lastMaterial.current
  if (stage === 'charms') return <Dispensers />
  if (stage === 'material' || !base) return <MixBowl />
  // Toppings and play share the tub, so the slime is not rebuilt when play starts.
  return <SlimeTub texture={base} mode={step === 'play' ? 'play' : 'toppings'} />
}
