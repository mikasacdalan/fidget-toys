import type { ReactElement } from 'react'
import type { Step } from '../lib/diySlime'
import type { Tool } from '../state/build'

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

const svg = (children: ReactElement | ReactElement[]) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
)

/** Simple line icons for the slime's steps. */
export const STEP_ICONS: Record<Step, ReactElement> = {
  // A gumball dispenser: globe, base and chute.
  charms: svg([
    <circle key="g" {...s} cx="12" cy="8.5" r="5" />,
    <path key="b" {...s} d="M8.5 13.2 7.6 20h8.8l-.9-6.8" />,
    <path key="c" {...s} d="M11 17h2" />,
  ]),
  // A mixing bowl.
  material: svg([<path key="b" {...s} d="M3.5 11h17a8.5 7.5 0 0 1-17 0z" />, <path key="r" {...s} d="M9.5 19.5h5" />]),
  // A shaker, sprinkling.
  toppings: svg([
    <path key="b" {...s} d="M8.5 10.5h7v8.5a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8.5 19z" />,
    <path key="c" {...s} d="M9.5 10.5V9a2.5 2.5 0 0 1 5 0v1.5" />,
    <path key="d" {...s} d="M9 3.5h.01M12 2.5h.01M15 3.5h.01" strokeWidth={2} />,
  ]),
  // An open hand.
  play: svg(
    <path
      {...s}
      d="M8 12.5V6a1.4 1.4 0 0 1 2.8 0v5M10.8 10.5V4.6a1.4 1.4 0 0 1 2.8 0v5.9M13.6 10.5V5.6a1.4 1.4 0 0 1 2.8 0v6.4M16.4 12V8.6a1.4 1.4 0 0 1 2.8 0v5.6a6.6 6.6 0 0 1-6.6 6.6h-.8a6 6 0 0 1-4.9-2.6L4.6 14.3a1.4 1.4 0 0 1 2.2-1.7L8 14"
    />,
  ),
}

/** The toppings tools. */
export const TOOL_ICONS: Record<Tool, ReactElement> = {
  glitter: svg([
    <path key="a" {...s} d="M11 4.5c.6 3.4 1.6 4.4 5 5-3.4.6-4.4 1.6-5 5-.6-3.4-1.6-4.4-5-5 3.4-.6 4.4-1.6 5-5z" />,
    <path key="b" {...s} d="M17.5 14.5c.3 1.6.8 2.1 2.4 2.4-1.6.3-2.1.8-2.4 2.4-.3-1.6-.8-2.1-2.4-2.4 1.6-.3 2.1-.8 2.4-2.4z" />,
  ]),
  drizzle: svg([<path key="a" {...s} d="M5 7c2.5 0 2.5 3 5 3s2.5-3 5-3 2.5 3 4 3" />, <path key="b" {...s} d="M12 13.5s-2.2 2.6-2.2 4a2.2 2.2 0 0 0 4.4 0c0-1.4-2.2-4-2.2-4z" />]),
  charms: svg(<path {...s} d="M12 19s-6.5-4-6.5-8.6A3.4 3.4 0 0 1 12 8.5a3.4 3.4 0 0 1 6.5 1.9C18.5 15 12 19 12 19z" />),
}

/** A circular arrow, for the pop-it's reset. */
export const RESET_ICON = svg([
  <path key="a" {...s} d="M18.2 13.4a6.4 6.4 0 1 1-1.9-6.1" />,
  <path key="b" {...s} d="M17 3.5v4h-4" />,
])
