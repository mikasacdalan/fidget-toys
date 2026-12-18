import { ToyMount } from '../../scene/ToyMount'
import { useBuild } from '../../state/build'
import { Dispensers } from './Dispensers'
import { MixBowl } from './MixBowl'
import { SlimeTub } from './SlimeTub'

/** Build your own slime: each step has its own scene, with a soft scale-in between them. */
export function Slime() {
  const step = useBuild((s) => s.build.step)
  const material = useBuild((s) => s.build.material)
  if (step === 'charms')
    return (
      <ToyMount key="charms">
        <Dispensers />
      </ToyMount>
    )
  if (step === 'material' || !material)
    return (
      <ToyMount key="material">
        <MixBowl />
      </ToyMount>
    )
  // Toppings and play share the tub, so the slime is not rebuilt when play starts.
  return (
    <ToyMount key="tub">
      <SlimeTub texture={material} mode={step === 'play' ? 'play' : 'toppings'} />
    </ToyMount>
  )
}
