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
  - Charms: small, low-poly resin candy shapes with a soft clear coat, in muted butter, dusty rose, apricot and pearl. Glitter is fine, half-metallic flakes in champagne, silver and faint rose; the drizzle a muted strawberry syrup.
  - Slime: built step by step (see Toys), then fills a clear, round, shallow plastic tub (thin, faintly frosted walls with a rolled rim) with a gently domed top.
  - Clear slime: clear aqua "ramune" jelly, see-through with soft refraction, a glassy wet top and a few tiny suspended air bubbles. Thick parts read bluer.
  - Butter slime: opaque warm cream, soft and matte, in the same tub.
  - Cloud slime: pale pink, with clearly visible foam-bead bumps, in the same tub.
  - Pop-it: dusty pink soft-touch silicone with a faint sheen and soft, realistic shadows.
  - Spinner: one soft, rounded tri-lobe body in near-black soft-touch rubber (matte, with a faint sheen on the rounded edges). Each lobe has a flat disc face inside a thin groove ring, and the centre cap is a raised two-tier rubber button. No chrome, no gloss.
- **Palette:** muted, with one soft accent per toy, such as sage, clay, oat or dusty blue.
- **Backdrop:** warm off-white studio, slightly tinted per toy, with a soft contact shadow under the toy.
- **Surface:** one, a fur rug. There is no surface switch.
  - A long, fluffy, shaggy faux-sheepskin rug in warm white. Fibres clump into soft, wavy, tapered locks that lie over in big gentle swirls, with darker roots, lighter wispy tips and a soft cool sheen. Under each toy the pile is pressed flat and parted outward, with a soft ruff round it.
  - Every toy rests on top of the pile, like a real object set down on a rug: it sits a touch above the pressed fibres so its base edge stays in view, with a soft contact shadow and a darker band of contact occlusion in the fur where the base meets it. No fibres are drawn over the toy.
  - The rug is still: it is drawn once into a texture behind the toys and only redrawn when the toy (or the slime's step), screen size or quality changes. Under low quality it is drawn at a lower resolution with fewer layers.
  - Per-toy tints only whisper through a neutral warm white.
- **UI:** as little as possible. Thin icons, small type, good contrast.
- **Name:** a one-word lowercase working name for now (for example "still", "fidget" or "squish"). Decide the final name later.
- **Copy:** calm and plain, for example "press, pull, pop." No exclamation marks.

## Layout

- One toy fills the screen, centred.
- A small, quiet dock at the bottom holds three toy icons for switching.
- The sound toggle sits in the top corner.
- Switching toys is a short, soft transition.

## Toys

### Slime

Build your own slime, then play with it. Four short steps, shown as a quiet step list above the dock ("1 charms · 2 material · 3 toppings · 4 play", the current step in full ink), with the step's own small controls under it. Enter moves on to the next step once the step allows it. Each step has its own one-line hint, which fades once that step has been used.

1. **Charms.** A low tray on the rug holds four gumball-style dispensers: a clear glass globe of charms on a soft white base, a white star-shaped knob on the front, a small chute and a little clear cup in front. One charm type each, in muted resin colours: stars, hearts, fruit slices, pearls. Tap a dispenser: the knob turns a notch with a soft ratchet click, and three charms drop from the chute into its cup with a gentle clatter. The globe's heap sinks a little. Collect from one or more; the cup holds twelve at most. The footer reads what is collected ("3 stars · 6 pearls"), with a quiet "next". Space turns the knobs in turn. On a tall, narrow screen the tray holds two rows of two.
2. **Material.** A soft steel mixing bowl. Three round swatches choose the base: clear, butter or cloud. The base drops into the bowl and a sage silicone spatula gives it a short stir, with the base's squish sound. Tap the bowl to stir again; space picks the next base. "next" once a base is chosen.
3. **Toppings.** The base in the clear tub. Three quiet tools: "glitter", "drizzle" and "charms N" (how many are left in the cup), then "done". A tap on the slime adds the current topping where it lands: a glitter tube tips over it and shakes out a soft cloud of fine champagne, silver and rose flakes; a muted strawberry syrup drizzles a loose zigzag through it; or the next charm falls in from above and settles, partly sunk. Charms start as the tool when there are any, and the glitter takes over once they are all on. At most 14 shakes and 2 drizzles. "done" places any charms still in the cup by themselves, spread over the top.
4. **Play.** The jelly below, in the chosen base, with every topping riding its surface: charms, flakes and drizzle follow the dents and folds and tilt with the slope. "start over" goes back to step 1 with empty cups.

The last finished slime is saved, and the next visit opens on it, on the play step.

The bases:

| Texture | Feel | Sound |
|---|---|---|
| Clear (glossy jelly) | Soft jelly: fingers sink in deep and it holds the shape | Wet smack and suction, with sticky air-bubble clicks while kneading |
| Butter | Spreads smoothly into wide, soft folds | Gentle, airy press and a faint tacky release, no clicks |
| Cloud (pink, foam beads) | Firmer and shallower, crackles under pressure | Crisp foam-bead crackle, continuous while dragging |

Play interactions:
- Press and hold: a fingertip sinks in (no hands are drawn), deeper the longer it is held. The slime it pushes aside piles up in soft raised folds round it. Each pointer is one finger, up to two with multi-touch.
- Drag: the finger carves a furrow, pushing folds up beside and ahead of it, with drag sounds that come faster the faster it moves.
- Quick tap: a soft, sticky poke. The keyboard poke dents the middle.
- The slime keeps whatever shape it is pushed into. A few seconds after the last touch it very slowly smooths back flat over about half a minute (not with reduced motion).

Each base changes how deep and how fast a finger sinks, how the folds spread, and its sound.

### Pop-it

- One shape: a round sheet of 28 bubbles in rows of 3, 5, 6, 6, 5 and 3, with thin ridges between the rows and a raised rim, in a dusty pastel pink.
- Tap a bubble to pop it. Drag across bubbles to pop several at once.
- When every bubble is popped, it flips over automatically with a soft animation, so you can pop the other side.

### Spinner

- Flick to spin. It keeps its momentum and slows down naturally over 30 to 60 seconds.
- Tap to stop it. Flick again to add speed.
- Optional subtle motion-blur trail.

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
- The last finished slime (its base, charms, glitter and drizzle).

The pop-it starts fresh every visit. A fresh sheet is part of the fun.

## Accessibility

- Respect `prefers-reduced-motion`. Keep the interactions, but calm the camera moves and transitions.
- Keyboard on desktop: 1/2/3 or arrow keys switch toys. Space spins the spinner or pops the next bubble; on the slime it turns the next knob, picks the next base, adds a topping or pokes, by step. Enter moves the slime on to its next step. R (or the quiet "reset" button in the footer) puts every pop-it bubble back up on the current side, without a flip.
- Good contrast on all UI.

## Performance

- Target 60fps on an iPhone from about 3 years ago and on mid-range Android.
- Lower the pixel ratio and use simpler shading on weak GPUs. If the frame rate drops, the slime uses a lighter mesh and the clear jelly turns opaque-ish (no see-through).
- Stop rendering when nothing is moving or the tab is hidden, to save battery. People may leave it open.

## Tech

- Vite + React
- React Three Fiber + drei
- Custom shaders for slime deformation
- Howler or the Web Audio API for sound
- Static hosting on Vercel

## Scope

**v1**
- Three toys: build-your-own slime (charms, three bases, toppings), pop-it, spinner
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
