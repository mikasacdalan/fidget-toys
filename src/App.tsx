import { useEffect } from 'react'
import { Stage } from './scene/Stage'
import { ToyMount } from './scene/ToyMount'
import { ToyView } from './scene/ToyView'
import { floorFor, TOY_META } from './lib/toys'
import { useApp } from './state/store'
import { useBuild } from './state/build'
import { preloadAll, setMuted } from './audio/sounds'
import { useKeyboard } from './hooks/useKeyboard'
import { useAspect } from './hooks/useAspect'
import { Dock } from './ui/Dock'
import { Hint } from './ui/Hint'
import { PopItControls } from './ui/PopItControls'
import { popFloor, POP_LAYOUTS } from './lib/popLayout'
import { SoundToggle } from './ui/SoundToggle'
import { SlimeSteps } from './ui/SlimeSteps'

export function App() {
  const toy = useApp((s) => s.toy)
  const soundOn = useApp((s) => s.soundOn)
  const step = useBuild((s) => s.build.step)
  const aspect = useAspect()
  const popitVariant = useApp((s) => s.popitVariant)
  const floor = toy === 'popit' ? popFloor(POP_LAYOUTS[popitVariant]) : floorFor(toy, step, aspect)

  useKeyboard()

  useEffect(() => {
    setMuted(!soundOn)
    if (soundOn) preloadAll()
  }, [soundOn])

  useEffect(() => {
    document.body.style.backgroundColor = TOY_META[toy].tint
  }, [toy])

  return (
    <div className="app" data-toy={toy}>
      <Stage toy={toy} floor={floor}>
        <ToyMount key={toy}>
          <ToyView toy={toy} />
        </ToyMount>
      </Stage>
      <header className="top">
        <span className="wordmark">fidget room</span>
        <div className="top-controls">
          <SoundToggle />
        </div>
      </header>
      <Hint />
      <footer className="bottom">
        {toy === 'slime' && <SlimeSteps />}
        {toy === 'popit' && <PopItControls />}
        <Dock />
      </footer>
    </div>
  )
}
