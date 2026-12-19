import type { CSSProperties } from 'react'
import { canAdvance, canDrizzle, charmsLeft, MATERIALS, MAX_CHARMS, MAX_SPRINKLES, STEPS } from '../lib/diySlime'
import { SLIME } from '../lib/slimeTextures'
import { restartBuild, TOOLS, useBuild } from '../state/build'

/** Blur after a pointer click, so the focus ring only shows for keyboard use. */
const blurAfterClick = (e: React.MouseEvent<HTMLButtonElement>) => {
  if (e.detail > 0) e.currentTarget.blur()
}

/**
 * The quiet footer for building a slime: four small dots for the steps with only the current
 * step's name, and that step's few controls, each a word.
 */
export function SlimeSteps() {
  const build = useBuild((s) => s.build)
  const tool = useBuild((s) => s.tool)
  const send = useBuild((s) => s.send)
  const setTool = useBuild((s) => s.setTool)
  const current = STEPS.indexOf(build.step)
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
          <span className="cup-count" aria-label={`${build.cup.length} of ${MAX_CHARMS} charms`}>
            {build.cup.length}/{MAX_CHARMS}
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
      const used = { glitter: build.sprinkles.length >= MAX_SPRINKLES, drizzle: !canDrizzle(build), charms: charmsLeft(build).length === 0 }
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
                {t}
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
          again
        </button>
      )
      break
  }

  return (
    <div className="slime-steps">
      <div className="step-dots">
        <ol className="steps" aria-label="Slime steps">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === current ? 'step' : undefined} data-done={i < current || undefined}>
              <span className="visually-hidden">{s}</span>
            </li>
          ))}
        </ol>
        <span className="step-name" aria-hidden="true">
          {build.step}
        </span>
      </div>
      <div className="step-controls">{controls}</div>
    </div>
  )
}
