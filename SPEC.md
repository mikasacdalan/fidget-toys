# Fidget toys: v1 spec

A calm, grown-up digital toy box. Interactive 3D fidget toys to play with and unwind. Inspired by [plop.toys](https://plop.toys/), but modest and simple rather than kiddy.

Status: planned. Nothing built yet.

## Principles

- **Pure play.** No goals, levels, scores, timers or unlocks.
- **Objects, not characters.** No faces, mascots or cartoon styling.
- **Calm design object.** Think a Muji or Teenage Engineering product shot, not a toy app.
- **Touch first.** Designed for a finger on a phone. Mouse on desktop is a good second.
- **Faked but convincing.** The feel matters, not physical accuracy. No real soft-body simulation.

## Look and feel

- **Style:** realistic but calm. Real-looking materials, rounded forms and soft studio lighting with gentle reflections. Detail comes from the materials, not from busy decoration. (Reference: a realistic WebGL candy with see-through cellophane.)
- **Materials:**
  - Slime: fills a clear, round, shallow plastic tub (thin, faintly frosted walls with a rolled rim) with a gently domed top.
  - Glossy slime: clear aqua "ramune" jelly, see-through with soft refraction, a glassy wet top and a few tiny suspended air bubbles. Thick parts read bluer.
  - Butter slime: opaque warm cream, soft and matte, in the same tub.
  - Crunchy slime: pale pink, with clearly visible foam-bead bumps, in the same tub.
  - Pop-it: dusty pink soft-touch silicone with a faint sheen and soft, realistic shadows.
  - Spinner: one soft, rounded tri-lobe body in near-black soft-touch rubber (matte, with a faint sheen on the rounded edges). Each lobe has a flat disc face inside a thin groove ring, and the centre cap is a raised two-tier rubber button. No chrome, no gloss.
- **Palette:** muted, with one soft accent per toy, such as sage, clay, oat or dusty blue.
- **Backdrop:** warm off-white studio, slightly tinted per toy, with a soft contact shadow under the toy.
- **Window light:** the toys sit by a sunny window. Warm dappled sunlight through leaves (recognisable small leaf shapes with soft edges, small round sun spots between them, and a faint window mullion) drifts and sways very slowly across the surface and the toys, with no cycle faster than about 8 s. Slightly brighter on the near-black spinner so the dapple still reads there. Still dapple with reduced motion or low quality.
- **Surfaces:** two, with a quiet "table · fur" switch in the top bar next to the sound toggle (a group named "Surface", 44px targets). The choice is remembered. Default: table.
  - Table: matte white plaster or stone with fine grain and tiny pits that the window light rakes across. It recedes into a soft, out-of-focus warm-grey wall with no horizon line. Per-toy tints only whisper through a neutral warm white.
  - Fur: a soft white faux-fur rug with long, slightly matted pile and darker roots. It catches the same dapple. The pile is pressed short under the toy, with a little ruff and a soft contact shadow around it, so the toy looks nestled. It sways very slightly with the light (still with reduced motion). The rug is only as large as the camera sees. Fewer layers on small screens; under low quality the rug is replaced by the table.
- **UI:** as little as possible. Thin icons, small type, good contrast.
- **Name:** a one-word lowercase working name for now (for example "still", "fidget" or "squish"). Decide the final name later.
- **Copy:** calm and plain, for example "press, pull, pop." No exclamation marks.

## Layout

- One toy fills the screen, centred.
- A small, quiet dock at the bottom holds three toy icons for switching.
- The surface switch and the sound toggle sit in the top corner.
- Switching toys is a short, soft transition.

## Toys

### Slime

One toy with three textures, switched with three small swatches just above the dock. The swatches only show on the slime screen. Switching morphs the slime from one texture to the next rather than cutting.

| Texture | Feel | Sound |
|---|---|---|
| Glossy | Soft jelly: fingers sink in deep and it holds the shape | Wet smack and suction, with sticky air-bubble clicks while kneading |
| Butter | Spreads smoothly into wide, soft folds | Gentle, airy press and a faint tacky release, no clicks |
| Crunchy ("cracked butter") | Firmer and shallower, crackles under pressure | Crisp foam-bead crackle, continuous while dragging |

Interactions:
- Press and hold: a fingertip sinks in (no hands are drawn), deeper the longer it is held. The slime it pushes aside piles up in soft raised folds round it. Each pointer is one finger, up to two with multi-touch.
- Drag: the finger carves a furrow, pushing folds up beside and ahead of it, with drag sounds that come faster the faster it moves.
- Quick tap: a soft, sticky poke. The keyboard poke dents the middle.
- The slime keeps whatever shape it is pushed into. A few seconds after the last touch it very slowly smooths back flat over about half a minute (not with reduced motion).

Each texture changes how deep and how fast a finger sinks, how the folds spread, and its sound.

### Pop-it

- One shape: a round sheet of 28 bubbles in rows of 3, 5, 6, 6, 5 and 3, with thin ridges between the rows and a raised rim, in a dusty pastel pink.
- Tap a bubble to pop it. Drag across bubbles to pop several at once.
- When every bubble is popped, it flips over automatically with a soft animation, so you can pop the other side.

### Spinner

- Flick to spin. It keeps its momentum and slows down naturally over 30 to 60 seconds.
- Tap to stop it. Flick again to add speed.
- Optional subtle motion-blur trail.
- A small RPM readout in thin type.

## Sound

- Sound is a core feature, not polish.
- Muted by default, with one clear "sound on" control.
- Toy sounds only. No music in v1.
- Synthesised in code (`scripts/make-sounds.py`), so there are no third-party samples. Each play varies pitch and volume slightly so nothing sounds repetitive.
- Haptics: none in v1. iOS Safari doesn't support web vibration.

## First use

- A one-line hint under each toy in thin type (for example "press and pull").
- It fades after your first touch on that toy and never returns.

## Saved between visits

Stored in localStorage:
- The last toy used.
- Sound on or off.
- Slime texture.

The pop-it starts fresh every visit. A fresh sheet is part of the fun.

## Accessibility

- Respect `prefers-reduced-motion`. Keep the interactions, but calm the camera moves and transitions.
- Keyboard on desktop: 1/2/3 or arrow keys switch toys. Space spins the spinner or pops the next bubble. R (or the quiet "reset" button in the footer) puts every pop-it bubble back up on the current side, without a flip.
- Good contrast on all UI.

## Performance

- Target 60fps on an iPhone from about 3 years ago and on mid-range Android.
- Lower the pixel ratio and use simpler shading on weak GPUs. If the frame rate drops, the slime uses a lighter mesh and the clear jelly turns opaque-ish (no see-through).
- Stop rendering when nothing is moving or the tab is hidden, to save battery. People may leave it open. The only exception is the window light, which ticks the background at a low rate (about 16 fps) while the tab is visible, and not at all with reduced motion or low quality. The frame-rate watch ignores these paced ticks.

## Tech

- Vite + React
- React Three Fiber + drei
- Custom shaders for slime deformation
- Howler or the Web Audio API for sound
- Static hosting on Vercel

## Scope

**v1**
- Three toys: slime (three textures), pop-it, spinner
- Sound
- Dock
- First-use hints
- Saved state
- Deploy to Vercel

**Later**
- More toys: stress ball, infinity cube, clicker
- Colour choices for toys
- Optional soft rain or room-tone ambience
- Install to the home screen as a PWA
- Sounds you record yourself
