import { TOY_META } from '../lib/toys'
import { useApp } from '../state/store'

export function Hint() {
  const toy = useApp((s) => s.toy)
  const seen = useApp((s) => s.hintsSeen[toy])
  return (
    <p className="hint" data-visible={!seen} aria-hidden={seen || undefined}>
      {TOY_META[toy].hint}
    </p>
  )
}
