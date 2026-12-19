import type { CSSProperties, ReactNode } from 'react'
import { canAdvance, MATERIALS, MAX_CHARMS, STEP_HINT, STEPS } from '../lib/diySlime'
import { POP_LAYOUTS } from '../lib/popLayout'
import { SLIME } from '../lib/slimeTextures'
import { TOY_META } from '../lib/toys'
import { restartBuild, useBuild } from '../state/build'
import { useApp } from '../state/store'

/** The chosen base's name before a step's how-to, so the card keeps saying what slime this is. */
const withBase = (m: keyof typeof SLIME | null, hint: string) => (m ? `${SLIME[m].label.toLowerCase()} · ${hint}` : hint)

/** Blur after a pointer click, so the focus ring only shows for keyboard use. */
const blurAfterClick = (e: React.MouseEvent<HTMLButtonElement>) => {
  if (e.detail > 0) e.currentTarget.blur()
}

function Card({ title, children, action, back, stepKey }: { title?: string; children: ReactNode; action?: ReactNode; back?: ReactNode; stepKey?: string }) {
  return (
    <section className="card" aria-label="Instructions">
      {title && <p className="card-title">{title}</p>}
      {/* Keyed by what it says, so a new instruction fades in rather than swapping at once. */}
      <div className="card-body" key={title ?? stepKey}>{children}</div>
      {(action || back) && (
        <div className="card-actions">
          {back}
          {action}
        </div>
      )}
    </section>
  )
}

/** The slime step's instruction, its few extras, and the one action that moves on. */
function SlimeCard() {
  const build = useBuild((s) => s.build)
  const send = useBuild((s) => s.send)
  const next = (label: string) => (
    <>
      <button
        type="button"
        className="card-btn card-btn--primary"
        title="Enter"
        aria-keyshortcuts="Enter"
        disabled={!canAdvance(build)}
        onClick={(e) => {
          useBuild.getState().next()
          blurAfterClick(e)
        }}
      >
        {label}
      </button>
    </>
  )
  const i = STEPS.indexOf(build.step)
  const back =
    i > 0 ? (
      <button
        type="button"
        className="card-back"
        aria-label={`back to ${STEPS[i - 1]}`}
        title={`back to ${STEPS[i - 1]}`}
        onClick={(e) => {
          send({ type: 'goto', step: STEPS[i - 1] })
          blurAfterClick(e)
        }}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M12 4.5 6.5 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    ) : undefined
  switch (build.step) {
    case 'charms':
      return (
        <Card stepKey="charms" action={next('next')}>
          <p className="card-text">pick your charms</p>
          <p className="card-note">
            <span className="cup-count" aria-label={`${build.cup.length} of ${MAX_CHARMS} charms`}>
              {build.cup.length}/{MAX_CHARMS}
            </span>
          </p>
        </Card>
      )
    case 'material': {
      const m = build.material
      return (
        <Card stepKey="material" back={back} action={next('next')}>
          <p className="card-text">pick your material</p>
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
          {m && (
            <p className="card-note" aria-live="polite">
              {SLIME[m].label.toLowerCase()}
            </p>
          )}
        </Card>
      )
    }
    case 'toppings':
      return (
        <Card stepKey="toppings" back={back} action={next('done')}>
          <p className="card-text">add your toppings</p>
          <p className="card-note">{withBase(build.material, STEP_HINT.toppings)}</p>
        </Card>
      )
    case 'play':
      return (
        <Card
          stepKey="play"
          back={back}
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
          <p className="card-text">play with it</p>
          <p className="card-note">{withBase(build.material, STEP_HINT.play)}</p>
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
