import { useEffect } from 'react'
import { Stage } from './scene/Stage'
import { ToyMount } from './scene/ToyMount'
import { ToyView } from './scene/ToyView'
import { TOY_META } from './lib/toys'
import { useApp } from './state/store'
import { preloadAll, setMuted } from './audio/sounds'
import { useKeyboard } from './hooks/useKeyboard'
import { Dock } from './ui/Dock'
import { Hint } from './ui/Hint'
import { ResetButton } from './ui/ResetButton'
import { Rpm } from './ui/Rpm'
import { SoundToggle } from './ui/SoundToggle'
import { SurfaceToggle } from './ui/SurfaceToggle'
import { TextureSwatches } from './ui/TextureSwatches'

export function App() {
  const toy = useApp((s) => s.toy)
  const soundOn = useApp((s) => s.soundOn)
  const surface = useApp((s) => s.surface)

  useKeyboard()

  useEffect(() => {
    setMuted(!soundOn)
    if (soundOn) preloadAll()
  }, [soundOn])

  useEffect(() => {
    document.body.style.backgroundColor = TOY_META[toy].tint
  }, [toy])

  return (
    <div className="app">
      <Stage toy={toy} surface={surface}>
        <ToyMount key={toy}>
          <ToyView toy={toy} />
        </ToyMount>
      </Stage>
      <header className="top">
        <span className="wordmark">still</span>
        <div className="top-controls">
          <SurfaceToggle />
          <SoundToggle />
        </div>
      </header>
      <Hint />
      {toy === 'spinner' && <Rpm />}
      <footer className="bottom">
        {toy === 'slime' && <TextureSwatches />}
        {toy === 'popit' && <ResetButton />}
        <Dock />
      </footer>
    </div>
  )
}
