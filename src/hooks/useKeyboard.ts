import { useEffect } from 'react'
import { keyToAction } from '../lib/keyboard'
import { useApp } from '../state/store'
import { useLive } from '../state/live'
import { useBuild } from '../state/build'
import { stepShape, useScene } from '../state/scene'

export function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return
      if ((e.key === ' ' || e.key === 'Enter') && target?.closest?.('button')) return
      const action = keyToAction(e.key, useApp.getState().toy)
      if (!action) return
      e.preventDefault()
      if (action.type === 'select') useApp.getState().setToy(action.toy)
      else if (action.type === 'shape') stepShape(action.dir)
      else if (action.type === 'advance') useBuild.getState().send({ type: 'next' })
      // Toy actions wait for a scene change on screen to finish, then go to the toy shown.
      else if (action.type === 'reset') useScene.getState().defer(() => useLive.getState().requestReset())
      else useScene.getState().defer(() => useLive.getState().firePrimary())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
