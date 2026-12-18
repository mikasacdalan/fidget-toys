import { slimeHint } from '../lib/diySlime'
import { TOY_META } from '../lib/toys'
import { useBuild } from '../state/build'
import { useApp } from '../state/store'

export function Hint() {
  const toy = useApp((s) => s.toy)
  const seen = useApp((s) => s.hintsSeen[toy])
  const build = useBuild((s) => s.build)
  // The slime's hint follows its build step.
  const { text, visible } = toy === 'slime' ? slimeHint(build, seen) : { text: TOY_META[toy].hint, visible: !seen }
  return (
    <p className="hint" data-visible={visible} aria-hidden={!visible || undefined}>
      {text}
    </p>
  )
}
