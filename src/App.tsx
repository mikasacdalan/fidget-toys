import { useEffect } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { Stage } from './scene/Stage'
import { ToyView } from './scene/ToyView'
import { floorFor, TOY_META } from './lib/toys'
import { isPopVariant, popFloor, POP_LAYOUTS } from './lib/popLayout'
import { parseScene, sceneKey } from './lib/transition'
import type { Step } from './lib/diySlime'
import { useApp } from './state/store'
import { useBuild } from './state/build'
import { useScene } from './state/scene'
import { preloadAll, setMuted } from './audio/sounds'
import { useKeyboard } from './hooks/useKeyboard'
import { useAspect } from './hooks/useAspect'
import { Dock } from './ui/Dock'
import { InfoCard } from './ui/InfoCard'
import { StepRail } from './ui/StepRail'
import { PopItNav } from './ui/PopItNav'
import { ResetButton } from './ui/ResetButton'
import { SoundToggle } from './ui/SoundToggle'
import { warmDispensers } from './toys/slime/Dispensers'

/** The slime step whose floor a shown slime stage stands on. */
const STAGE_STEP: Record<string, Step> = { charms: 'charms', material: 'material', tub: 'toppings' }

export function App() {
  const toy = useApp((s) => s.toy)
  const soundOn = useApp((s) => s.soundOn)
  const popitVariant = useApp((s) => s.popitVariant)
  const step = useBuild((s) => s.build.step)
  const aspect = useAspect()
  const shownKey = useScene((s) => s.tr.shown)
  const phase = useScene((s) => s.tr.phase)

  useKeyboard()

  // Ask the canvas for the scene the controls now point at; it eases over to it.
  const target = sceneKey(toy, popitVariant, step)
  useEffect(() => useScene.getState().request(target), [target])

  // Do the shelf's one costly bit of setup while the page is idle, so switching to it is instant.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 600))
    const cancel = window.cancelIdleCallback ?? window.clearTimeout
    const id = idle(() => warmDispensers())
    return () => cancel(id)
  }, [])

  // The canvas (camera, rug, toy) follows the scene shown, which lags the controls by a fade.
  const shown = parseScene(shownKey)
  const floor =
    shown.toy === 'popit'
      ? popFloor(POP_LAYOUTS[isPopVariant(shown.part) ? shown.part : popitVariant])
      : floorFor(shown.toy, shown.toy === 'slime' ? (STAGE_STEP[shown.part] ?? step) : step, aspect)

  useEffect(() => {
    setMuted(!soundOn)
    if (soundOn) preloadAll()
  }, [soundOn])

  useEffect(() => {
    document.body.style.backgroundColor = TOY_META[toy].tint
  }, [toy])

  return (
    <div className="app" data-toy={toy} data-phase={phase}>
      <Stage toy={shown.toy} floor={floor}>
        <ToyView toy={shown.toy} />
      </Stage>
      <header className="top">
        <span className="wordmark">fidget room</span>
        <div className="top-controls">
          <SoundToggle />
        </div>
      </header>
      {toy === 'popit' && <PopItNav />}
      {/* Instructions bottom left, steps (or the pop-it's reset) down the right, toys bottom centre. */}
      <InfoCard />
      {toy === 'slime' && <StepRail />}
      {toy === 'popit' && <ResetButton />}
      <footer className="bottom">
        <Dock />
      </footer>
      {/* Vercel Web Analytics: cookieless page views, only sent from the deployed site. */}
      <Analytics />
    </div>
  )
}
