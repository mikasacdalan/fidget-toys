import { canDrizzle, charmsLeft, MAX_SPRINKLES, STEPS } from '../lib/diySlime'
import { TOOLS, useBuild } from '../state/build'
import { STEP_ICONS, TOOL_ICONS } from './icons'

/** Blur after a pointer click, so the focus ring only shows for keyboard use. */
const blurAfterClick = (e: React.MouseEvent<HTMLButtonElement>) => {
  if (e.detail > 0) e.currentTarget.blur()
}

/**
 * The slime's steps as a column of small round icons on the right: the current one filled, the
 * ones done outlined (tap one to go back to it), the ones ahead faint. On the toppings step its
 * tools hang under it.
 */
export function StepRail() {
  const build = useBuild((s) => s.build)
  const tool = useBuild((s) => s.tool)
  const send = useBuild((s) => s.send)
  const setTool = useBuild((s) => s.setTool)
  const current = STEPS.indexOf(build.step)
  const used = { glitter: build.sprinkles.length >= MAX_SPRINKLES, drizzle: !canDrizzle(build), charms: charmsLeft(build).length === 0 }
  return (
    <nav className="rail" aria-label="Slime">
      <ol className="rail-list" aria-label="Slime steps">
        {STEPS.map((step, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'ahead'
          return (
            <li key={step} className="rail-step">
              <div className="rail-item">
                {state === 'current' && <span className="rail-label">{step}</span>}
                <button
                  type="button"
                  className="rail-btn"
                  data-state={state}
                  aria-current={state === 'current' ? 'step' : undefined}
                  aria-label={state === 'done' ? `back to ${step}` : step}
                  title={state === 'done' ? `back to ${step}` : undefined}
                  disabled={state === 'ahead'}
                  onClick={(e) => {
                    if (state === 'done') send({ type: 'goto', step })
                    blurAfterClick(e)
                  }}
                >
                  {STEP_ICONS[step]}
                </button>
              </div>
              {state === 'current' && step === 'toppings' && (
                <div className="rail-tools" role="group" aria-label="Topping">
                  {TOOLS.map((t) => (
                    <div key={t} className="rail-item">
                      {t === tool && <span className="rail-label">{t}</span>}
                      <button
                        type="button"
                        className="rail-btn rail-btn--tool"
                        aria-label={t}
                        aria-pressed={t === tool}
                        disabled={used[t]}
                        onClick={(e) => {
                          setTool(t)
                          blurAfterClick(e)
                        }}
                      >
                        {TOOL_ICONS[t]}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
