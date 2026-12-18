import { useEffect } from 'react'
import { keyToAction } from '../lib/keyboard'
import { useApp } from '../state/store'
import { useLive } from '../state/live'
import { useBuild } from '../state/build'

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
      else if (action.type === 'reset') useLive.getState().requestReset()
      else if (action.type === 'advance') useBuild.getState().send({ type: 'next' })
      else useLive.getState().firePrimary()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
