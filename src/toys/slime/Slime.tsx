import { useRef } from 'react'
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
export function Slime() {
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
