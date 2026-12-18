import type { CSSProperties } from 'react'
import { canAdvance, charmsLeft, cupSummary, MATERIALS, MAX_DRIZZLES, MAX_SPRINKLES, STEPS } from '../lib/diySlime'
import { SLIME } from '../lib/slimeTextures'
import { restartBuild, TOOLS, useBuild } from '../state/build'

/** Blur after a pointer click, so the focus ring only shows for keyboard use. */
const blurAfterClick = (e: React.MouseEvent<HTMLButtonElement>) => {
  if (e.detail > 0) e.currentTarget.blur()
}

/** The quiet footer for building a slime: which step you are on, and what you can do there. */
export function SlimeSteps() {
  const build = useBuild((s) => s.build)
  const tool = useBuild((s) => s.tool)
  const send = useBuild((s) => s.send)
  const setTool = useBuild((s) => s.setTool)
  const next = (e: React.MouseEvent<HTMLButtonElement>) => {
    send({ type: 'next' })
    blurAfterClick(e)
  }
  const nextButton = (label: string) => (
    <button type="button" className="quiet-btn" disabled={!canAdvance(build)} onClick={next}>
      {label}
    </button>
  )

  let controls
  switch (build.step) {
    case 'charms':
      controls = (
        <>
          <span className="cup-summary" aria-live="polite">
            {cupSummary(build.cup) || 'cup empty'}
          </span>
          {nextButton('next')}
        </>
      )
      break
    case 'material':
      controls = (
        <>
          <div className="swatches" role="group" aria-label="Slime base">
            {MATERIALS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={m === build.material}
                aria-label={SLIME[m].label}
                title={SLIME[m].label}
                className="swatch"
                style={{ '--swatch': SLIME[m].color } as CSSProperties}
                onClick={(e) => {
                  send({ type: 'chooseMaterial', material: m })
                  blurAfterClick(e)
                }}
              />
            ))}
          </div>
          {nextButton('next')}
        </>
      )
      break
    case 'toppings': {
      const left = charmsLeft(build).length
      const used = { glitter: build.sprinkles.length >= MAX_SPRINKLES, drizzle: build.drizzles.length >= MAX_DRIZZLES, charms: left === 0 }
      controls = (
        <>
          <div className="tools" role="group" aria-label="Topping">
            {TOOLS.map((t) => (
              <button
                key={t}
                type="button"
                className="quiet-btn"
                aria-pressed={t === tool}
                disabled={used[t]}
                onClick={(e) => {
                  setTool(t)
                  blurAfterClick(e)
                }}
              >
                {t === 'charms' ? `charms ${left}` : t}
              </button>
            ))}
          </div>
          {nextButton('done')}
        </>
      )
      break
    }
    case 'play':
      controls = (
        <button
          type="button"
          className="quiet-btn"
          onClick={(e) => {
            restartBuild()
            blurAfterClick(e)
          }}
        >
          start over
        </button>
      )
      break
  }

  return (
    <div className="slime-steps">
      <ol className="steps" aria-label="Slime steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={s === build.step ? 'step' : undefined} data-done={i < STEPS.indexOf(build.step) || undefined}>
            {i + 1} {s}
          </li>
        ))}
      </ol>
      <div className="step-controls">{controls}</div>
    </div>
  )
}
