import type { CSSProperties, ReactNode } from 'react'
import { canAdvance, MATERIALS, MAX_CHARMS, STEP_HINT } from '../lib/diySlime'
import { POP_LAYOUTS } from '../lib/popLayout'
import { SLIME } from '../lib/slimeTextures'
import { TOY_META } from '../lib/toys'
import { restartBuild, useBuild } from '../state/build'
import { useApp } from '../state/store'

/** Blur after a pointer click, so the focus ring only shows for keyboard use. */
const blurAfterClick = (e: React.MouseEvent<HTMLButtonElement>) => {
  if (e.detail > 0) e.currentTarget.blur()
}

function Card({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="card" aria-label="Instructions">
      {title && <p className="card-title">{title}</p>}
      <div className="card-body">{children}</div>
      {action && <div className="card-actions">{action}</div>}
    </section>
  )
}

/** The slime step's instruction, its few extras, and the one action that moves on. */
function SlimeCard() {
  const build = useBuild((s) => s.build)
  const send = useBuild((s) => s.send)
  const next = (label: string) => (
    <>
      <kbd className="key-hint" aria-hidden="true">
        Enter
      </kbd>
      <button
        type="button"
        className="card-btn"
        disabled={!canAdvance(build)}
        onClick={(e) => {
          send({ type: 'next' })
          blurAfterClick(e)
        }}
      >
        {label}
      </button>
    </>
  )
  switch (build.step) {
    case 'charms':
      return (
        <Card title="charms" action={next('next')}>
          <p className="card-text">
            <span className="cup-count" aria-label={`${build.cup.length} of ${MAX_CHARMS} charms`}>
              {build.cup.length}/{MAX_CHARMS}
            </span>
          </p>
        </Card>
      )
    case 'material': {
      const m = build.material
      return (
        <Card title="material" action={next('next')}>
          <div className="swatches" role="group" aria-label="Slime base">
            {MATERIALS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={k === m}
                aria-label={SLIME[k].label}
                title={SLIME[k].label}
                className="swatch"
                style={{ '--swatch': SLIME[k].color } as CSSProperties}
                onClick={(e) => {
                  send({ type: 'chooseMaterial', material: k })
                  blurAfterClick(e)
                }}
              />
            ))}
          </div>
          <p className="card-text" aria-live="polite">
            {m ? (
              <>
                {SLIME[m].label.toLowerCase()} <span className="card-note">{SLIME[m].note}</span>
              </>
            ) : (
              STEP_HINT.material
            )}
          </p>
        </Card>
      )
    }
    case 'toppings':
      return (
        <Card title="toppings" action={next('done')}>
          <p className="card-text">{STEP_HINT.toppings}</p>
        </Card>
      )
    case 'play':
      return (
        <Card
          title="play"
          action={
            <button
              type="button"
              className="card-btn"
              onClick={(e) => {
                restartBuild()
                blurAfterClick(e)
              }}
            >
              again
            </button>
          }
        >
          <p className="card-text">{STEP_HINT.play}</p>
        </Card>
      )
  }
}

/**
 * A small, quiet card at the bottom left (a strip above the dock on a phone) with what to do now:
 * the toy's instruction, and on the slime the step's extras and its action.
 */
export function InfoCard() {
  const toy = useApp((s) => s.toy)
  const variant = useApp((s) => s.popitVariant)
  if (toy === 'slime') return <SlimeCard />
  if (toy === 'popit')
    return (
      <Card title={POP_LAYOUTS[variant].label.toLowerCase()}>
        <p className="card-text">{TOY_META.popit.hint}</p>
      </Card>
    )
  return (
    <Card>
      <p className="card-text">{TOY_META[toy].hint}</p>
    </Card>
  )
}
