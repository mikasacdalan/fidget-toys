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
  - Slime: a soft, puffy pillow (a rounded slab with slightly wavy edges), like handmade slime pillows.
  - Glossy slime: opaque pastel blue and very glossy, with crisp highlights.
  - Butter slime: opaque warm cream, soft and matte.
  - Crunchy slime: pale pink, with clearly visible foam-bead bumps.
  - Pop-it: dusty pink soft-touch silicone with a faint sheen and soft, realistic shadows.
  - Spinner: one soft, rounded tri-lobe body in near-black soft-touch rubber (matte, with a faint sheen on the rounded edges). Each lobe has a flat disc face inside a thin groove ring, and the centre cap is a raised two-tier rubber button. No chrome, no gloss.
- **Palette:** muted, with one soft accent per toy, such as sage, clay, oat or dusty blue.
- **Backdrop:** warm off-white studio, slightly tinted per toy, with a soft contact shadow under the toy.
- **UI:** as little as possible. Thin icons, small type, good contrast.
- **Name:** a one-word lowercase working name for now (for example "still", "fidget" or "squish"). Decide the final name later.
- **Copy:** calm and plain, for example "press, pull, pop." No exclamation marks.

## Layout

- One toy fills the screen, centred.
- A small, quiet dock at the bottom holds three toy icons for switching.
- The sound toggle sits in a corner.
- Switching toys is a short, soft transition.

## Toys

### Slime

One toy with three textures, switched with three small swatches just above the dock. The swatches only show on the slime screen. Switching morphs the slime from one texture to the next rather than cutting.

| Texture | Feel | Sound |
|---|---|---|
| Glossy | Stretchy, springs back slowly, keeps a faint impression for a moment | Wet smack and suction, with sticky air-bubble clicks while kneading |
| Butter | Spreads smoothly, soft and matte | Gentle, airy press and a faint tacky release, no clicks |
| Crunchy ("cracked butter") | Firmer, crackles under pressure | Crisp foam-bead crackle, continuous while dragging |

Interactions:
- Press and hold: two thumbs sink in side by side (no hands are drawn), leaving deep thumb-shaped wells with soft raised rims. With multi-touch, each finger is one thumb, up to two.
- Drag: stretches the slime with the thumbs, then the thumbs slide through it.
- Quick tap: a soft, sticky poke.

Each texture changes how the slime deforms, how fast it settles back, and its sound. No folding simulation.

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
- Lower the pixel ratio and use simpler shading on weak GPUs. If the frame rate drops, the slime uses a lighter mesh.
- Stop rendering when nothing is moving or the tab is hidden, to save battery. People may leave it open.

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
