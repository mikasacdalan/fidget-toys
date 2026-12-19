import { useEffect, useRef, useState } from 'react'
import { slimeHint } from '../lib/diySlime'
import { POP_LAYOUTS } from '../lib/popLayout'
import { TOY_META } from '../lib/toys'
import { useBuild } from '../state/build'
import { useApp } from '../state/store'

/** How long the pop-it's shape name shows after a change, in ms. */
export const CAPTION_MS = 1500

/** The shape's name for a moment after it changes (not on first showing). */
function useShapeCaption(): { text: string; on: boolean } | null {
  const variant = useApp((s) => s.popitVariant)
  const [cap, setCap] = useState<{ text: string; on: boolean } | null>(null)
  const first = useRef(variant)
  useEffect(() => {
    if (variant === first.current) return
    first.current = variant
    setCap({ text: POP_LAYOUTS[variant].label.toLowerCase(), on: true })
    const id = window.setTimeout(() => setCap((c) => c && { ...c, on: false }), CAPTION_MS)
    return () => window.clearTimeout(id)
  }, [variant])
  return cap
}

/** One quiet line under the toy: the first-use hint, or the pop-it shape's name after a change. */
export function Hint() {
  const toy = useApp((s) => s.toy)
  const seen = useApp((s) => s.hintsSeen[toy])
  const build = useBuild((s) => s.build)
  const caption = useShapeCaption()
  // The slime's hint follows its build step.
  let { text, visible } = toy === 'slime' ? slimeHint(build, seen) : { text: TOY_META[toy].hint, visible: !seen }
  // The caption keeps its words while it fades, unless the hint takes the line back.
  if (toy === 'popit' && caption && (caption.on || !visible)) {
    text = caption.text
    visible = caption.on
  }
  return (
    <p className="hint" data-visible={visible} aria-hidden={!visible || undefined}>
      {text}
    </p>
  )
}
