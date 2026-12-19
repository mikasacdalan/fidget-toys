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
  - Charms: small, soft, glossy candy-resin pieces (`src/lib/charmShapes.ts`): puffy stars and hearts inflated from their outline (domed top, rounded rim, no bevel lines) in a mix of soft candy colours per dispenser (stars pink, lilac, mint, butter, peach, sky; hearts in pinks, lilac and peach), thin orange slices with rind, pith and segments, and pony beads (short rounded barrels with a hole through, slightly glossy plastic, in pinks with a few pastels: lilac, mint, sky, butter). A bright clear coat and a faint inner glow, with normals bent gently upward at the rim and underside, so nothing goes matte, near-black or gets a dark outline; they cast no shadows onto each other. Each charm keeps its colour from the globe to the cup to the slime. Glitter is fine, half-metallic flakes in champagne, silver and faint rose; the drizzle a muted strawberry syrup, one smooth glossy stream.
  - Slime: built step by step (see Toys), then fills a clear, round, shallow plastic tub (thin, faintly frosted walls with a rolled rim) with a gently domed top.
  - Three bases, clearly different: butter, clear and crunchy.
  - Butter slime: thick, opaque warm cream, matte with a soft velvety sheen, in the same tub.
  - Clear slime: clear aqua "ramune" jelly, see-through with soft refraction, a glassy wet top and a few tiny suspended air bubbles. Thick parts read bluer.
  - Crunchy slime: pale pink, packed with tiny foam beads that show as a bumpy beaded top (only on the top: the jelly's sides, seen through the tub wall, are plain). The beads ride the surface, so a press dimples them and a drag parts them.
  - The charm dispensers: warm, muted clay bodies with cream star knobs on an oat tray, clearly apart from the white rug.
  - Pop-it: soft-touch silicone with a faint sheen and soft, realistic shadows, in muted, slightly dusty pastels: dusty pink (round), butter, rose and lavender bands (popsicle), rose flesh and mint rind (watermelon). Where bands meet they blend softly, a little marbled.
  - Spinner: one soft, rounded tri-lobe body in near-black soft-touch rubber (matte, with a faint sheen on the rounded edges). Each lobe has a flat disc face inside a thin groove ring, and the centre cap is a raised two-tier rubber button. No chrome, no gloss.
- **Palette:** muted, with one soft accent per toy, such as sage, clay, oat or dusty blue.
- **Backdrop:** warm off-white studio, slightly tinted per toy, with a soft contact shadow under the toy.
- **Surface:** one, a fur rug. There is no surface switch.
  - A long, fluffy, shaggy faux-sheepskin rug in warm white. Fibres clump into soft, wavy, tapered locks that lie over in big gentle swirls, with darker roots, lighter wispy tips and a soft cool sheen. Under each toy the pile is pressed flat and parted outward, with a soft ruff round it.
  - Every toy rests on top of the pile, like a real object set down on a rug: it sits a touch above the pressed fibres so its base edge stays in view, with a soft contact shadow and a darker band of contact occlusion in the fur where the base meets it. No fibres are drawn over the toy.
  - The rug is still: it is drawn once into a texture behind the toys and only redrawn when the toy (or the slime's step), screen size or quality changes. Under low quality it is drawn at a lower resolution with fewer layers.
  - Per-toy tints only whisper through a neutral warm white.
- **UI:** as little as possible. Thin icons, small type, good contrast.
- **Name:** "fidget room", lowercase, shown as the wordmark top left and in the browser tab.
- **Copy:** calm and plain, for example "press, pull, pop." No exclamation marks.

## Layout

Arranged like a quiet instrument panel (after latteart.app, at our calmer size):
- **Top:** the wordmark top left, the sound toggle top right.
- **The toy** fills the screen, centred. Nothing sits over it at 1280×800, 1440×900 or 375×812.
- **Instructions, bottom left:** a small card with a soft translucent background, rounded corners and a thin border. It holds what to do now and stays while it applies (it does not fade).
  - Pop-it: the shape's name over "tap or drag to pop".
  - Spinner: "flick to spin".
  - Slime: the step's name, then its extras: the "9/12" cup count on charms; the base swatches and the chosen base's name and few words on material; "tap or hold to add" on toppings; "press and pull" on play.
  - Slime actions sit in the card's corner as a small round-ended button: "next" on charms and material, "done" on toppings, "again" on play. A tiny Enter key hint sits beside it where there is a keyboard.
- **Steps, on the right:** a column of small round line-icon buttons, vertically centred.
  - Slime: charms (a dispenser), material (a bowl), toppings (a shaker), play (a hand). The current step is filled ink with a light icon and its name to the left; done steps are outlined, and tapping one goes back to it, keeping everything made so far; steps ahead are faint and can't be pressed. On the toppings step its tools (glitter, drizzle, charms) hang under it, a size smaller, with the chosen tool named to its left.
  - Pop-it: the column holds reset (a circular arrow, its label "R reset" on hover or focus). The shapes keep their ‹ › chevrons beside the toy.
  - Spinner: no column.
- **The dock,** bottom centre: the three toy icons, the only row of tabs. Nothing else sits beside it.
- **Phone (under 640 px wide):** the card becomes a compact full-width strip above the dock and the column a row of slightly smaller circles under the header, at the right; step labels hide there (the card names the step). The camera's top and bottom margins follow (`uiMargins` in `src/lib/camera.ts`).

### Transitions

A small state machine (`src/lib/transition.ts`) moves between scenes: a toy, a pop-it shape or a slime stage (dispensers, bowl, tub; the tub stays put from toppings to play). The shown scene eases out, then the next is shown and eases in.
- **Toy:** the old toy fades and sinks a little (about 250 ms, ease-in); the new one fades up and rises into place (about 300 ms, soft ease-out).
- **Pop-it shape:** the old shape slides out the way of the chevron (› to the left) and fades; the new one slides in from the other side (about 150 + 200 ms).
- **Slime stage:** gentler, as the end of something made: the finished stage lifts a little, shrinks a touch and fades (about 350 ms, ease-in); the next settles in from just below and a touch small, growing to size with the faintest overshoot (about 450 ms). Toy and shape switches stay quick.
- The fade is drawn by laying the baked rug back over the toy, so it also fades the toy's shadow and needs no change to the toy's materials. The rug for the new scene is baked at the swap, while nothing stands on it, and fades in over the old bake (about 300 ms), so the pressed pile never pops.
- With reduced motion: plain, quick fades only (about 100 ms each way).
- Asking for another scene mid-fade retargets (the latest wins); asking for the shown one again turns the fade round from where it is. The controls switch at once. While a scene eases out the canvas takes no pointer input, and a key press for the toy (space, R) waits for the fade to finish and goes to the new scene.
- Frames are drawn only while a transition runs.

## Toys

### Slime

Build your own slime, then play with it. Four short steps, shown as the column of step icons on the right; the bottom-left card says what to do and holds the step's action (see Layout). Enter moves on to the next step once the step allows it. The 3D scene is framed so the card, the column and the dock never sit over the tub, bowl or dispensers; on wide screens the dispenser shelf grows into the spare width only up to 1.2×, leaving the column clear.

1. **Charms.** A low oat tray on the rug holds four gumball-style dispensers: a clear glass globe on a clay base, a cream star knob on the front, a small chute with a dark mouth under the knob and a clear cup in front. One charm type each, in muted resin colours: stars, hearts, fruit slices, beads. The charms lie in a heap packed at the bottom of each globe. Tap a dispenser: the knob turns a notch with a soft ratchet click, the two lowest charms leave the heap through the bottom (the rest visibly sink into the gap), and they drop out of the chute one after another into the cup, falling briskly under gravity (in the cup about a quarter of a second after the tap), bouncing a little and settling on each other (a small hand-rolled solver, `src/lib/charmFall.ts`). Each is heard as it lands: a recorded bead drop (at a limited rate, so a stream never gets loud). Press and hold to keep dispensing: a knob turn about every 0.25 s for as long as the pointer stays down, from whichever dispenser is under it, so dragging a held pointer along the tray dispenses from each one it passes (`src/lib/dispenseHold.ts`). A tap is one turn. Holding stops by itself when the cups are full. The cups hold 12 in all; the card shows a tiny count ("9/12") above "next". When they are full the build moves on to the material by itself, once the last charms have settled and a short beat after (about 0.4 s), with the step's finish (below). "next" moves on early with fewer. Space turns the knobs in turn. On a tall, narrow screen the tray holds two rows of two, set far enough apart that board shows between each back cup and the front globe, with even margins round them. The dispensers and cups sit on soft, light baked contact shadows (like diffuse daylight) rather than hard cast ones.
2. **Material.** A soft steel mixing bowl. Three round swatches choose the base: butter, clear or crunchy. The chosen base's name shows in the card with a few words after it ("butter soft and spreadable"). The base drops into the bowl with one soft plop and a sage silicone spatula gives it a slow stir. The stir is heard for as long as the spatula moves, a sound of the base's own, following the sweep: thick and creamy for butter, wet and sticky with small bubble pops for clear, crackly beads for crunchy. Tap the bowl to stir again; space picks the next base. "next" once a base is chosen.
3. **Toppings.** The base in the clear tub. Three quiet tools, "glitter", "drizzle" and "charms", then "done". A tap on the slime adds glitter (a tube tips over it and shakes out a soft cloud of champagne, silver and rose flakes) or the next charm from the cup (it falls in and settles, partly sunk, with a recorded bead drop). The drizzle is poured: while the pointer is held down on the slime, a continuous stream of muted strawberry syrup comes out and follows it, laid along the way it moves and coiling where it rests, so the longer the hold the more syrup; lifting ends the stream. Each stream reads as syrup piped on top (`src/lib/syrupTube.ts`): a flattened, wet, glossy bead sitting on the surface, a soft rounded top over a flat underside that spreads a little where it touches, with a sharp highlight along the top and a soft contact shadow under it on the slime, never a dark outline (its normals are bent upwards at the edges). The path has no corners: Chaikin corner cutting, then Catmull-Rom, then a few passes of neighbour smoothing, so no bend is tighter than the syrup is wide. It starts with a round drop and thins into a tail at the end, and is a touch thicker where it was poured slowly (where it coiled) than along a quick straight run. At most 4 streams and 7 units of syrup in all, and 14 shakes of glitter. Charms start as the tool when there are any, and the glitter takes over once they are all on. "done" places any charms still in the cup by themselves, spread over the top.
4. **Play.** The jelly below, in the chosen base, with every topping riding its surface: charms, flakes, beads and drizzle follow the dents and folds and tilt with the slope. Folding mixes the toppings in (see below). "again" goes back to step 1 with empty cups.

**Finishing a step.** Moving on (next, Enter, done, or the cups filling) does not cut straight to the next step: the finished one gets a short, quiet finish first (`src/lib/stepBeat.ts`, about 0.65 s), then the stage hands over (above). Pressing next or Enter again during the finish skips straight ahead, and the build never moves on twice. Back and "again" cancel it.
- **Charms:** each cup gives a small springy bounce, a few soft glints twinkle over the cups, and the charms lift out of the cups in a soft arc, as if collected. A small glassy two-note glint (synthesised) with a light bead clink.
- **Material:** the spatula gives one last slow fold through the slime and lifts out, a glossy highlight sweeps over the surface with a couple of glints, and the bowl tips a little as if about to pour. A soft plop, then the base's own squish.
- **Toppings:** glints twinkle over the toppings with a light glitter shimmer, then a gentle rising "ready" chime (synthesised); the camera then eases a touch closer for play.
- **Steps column:** the finished step's circle gives a soft pop and a small check draws in on its edge (it stays on done steps); the next step's circle breathes once as it becomes current. The card's text fades up to the next instruction.
- With reduced motion: the sounds and the check stay; the glints, bounces, lifts, pops and camera move do not.
- Frames are drawn only while a finish runs.

The last finished slime is saved, and the next visit opens on it, on the play step.

The bases:

| Texture | Feel | Sound |
|---|---|---|
| Butter | Spreads smoothly into wide, soft folds | Gentle, airy press, a soft smeared drag with now and then a soft squelch, a faint tacky release |
| Clear (glossy jelly) | Soft jelly: fingers sink in deep and it holds the shape | Wet, sticky press and a continuous kneading drag (recorded at 2:07 of the crunchy video), now and then a soft air-bubble pop |
| Crunchy (pink, foam beads) | Firmer and shallower, crackles under pressure | Crisp foam-bead crunch on a press, a continuous crackle while dragging |

Play interactions:
- Press and hold: a fingertip sinks in (no hands are drawn), deeper the longer it is held, as a soft rounded dent. The slime it pushes aside piles up in a smooth raised lip round it. Each pointer is one finger, up to two with multi-touch.
- Drag folds the slime, as it would be handled for real: the jelly under the fingertip is grabbed and carried along with it (jelly further out follows less, none past about 2.4 fingertips), so a soft lip rolls up ahead of the finger and the jelly behind it is stretched thin, while the fingertip stays pressed in. The lip only rises to its cap; past that, jelly is left behind, so a long drag slides through rather than piling up. Volume is always kept (`src/lib/slimeFold.ts`: a displacement field and a mass-keeping shift of the heightfield, no fluid solver). Never a cliff or terrace: folds and dent walls slump to a gentle slope, and the drawn surface is a soft blur of the simulated one (toppings ride the drawn one).
- Folding mixes the toppings in: charms, glitter and the syrup move with the jelly. They are carried along, tucked under where the lip rolls over them (sunk partly out of sight, a charm tipping a little), and come back up where the jelly is stretched out again, or drift back to the top over a few seconds. The syrup stretches and smears along the drag; glitter flakes smear into streaks that fade back. Their moved places are not saved: starting the play step (or reloading) shows them as built. The foam beads of the crunchy base stay spread through the top.
- Drag sound, ASMR-style: one continuous loop of handling recorded from the reference videos (each base its own; the clear jelly's from 2:07 of the crunchy video), held while dragging, louder and slightly faster the faster the finger moves, easing out when it stops. Sparse, randomised one-shots ride on it (soft squelches for butter, bubble pops for clear, crackles for crunchy), each with its own pitch, loudness and a little left-right placement. Every so often a fold rolls over with a soft fold sound of its own. Presses and releases are gentle, varied in pitch and placed left or right where they happen.
- Quick tap: a soft, sticky poke. The keyboard poke dents the middle.
- The slime keeps whatever shape it is pushed into. A moment after the last touch it slowly smooths back flat over about 20 seconds (not with reduced motion).

Each base changes how deep and how fast a finger sinks, how the folds spread, and its sound.

### Pop-it

- Three shapes, each with thin ridges between its rows and the same raised, rounded rim (data in `src/lib/popLayout.ts`):
  - **Round:** 28 bubbles in rows of 3, 5, 6, 6, 5 and 3, in a dusty pastel pink.
  - **Popsicle:** an ice lolly with a rounded top, a clean round bite out of the top-left corner and a stick. Rows of 2, 4, 5, 5, 5, 5, 5, then one bubble on the stick (32), every row centred; the five-wide body rows have the same margin to the rim on both sides. Butter for the 2 and 4 rows, rose for three rows, lavender for two, and a butter stick. Each band starts and ends on a ridge line (the stick where it leaves the body), blended no wider than the ridge. The bite stays above the first ridge, so every ridge runs wall to wall.
  - **Watermelon:** a slice pointing up. Rose flesh in rows of 2, 4, 5, 6 and 4, each centred, then a curved mint rind behind a curved ridge, holding 8 bubbles evenly along its arc (29). Flesh and rind meet on that ridge.
- Change shape with the quiet chevrons (‹ ›) either side of the toy, a left or right swipe on touch (one that does not start on the toy, so a drag still pops), or the `[` and `]` keys. The shape's name shows in the instruction card. The choice is saved; switching starts a fresh sheet (popped bubbles are not kept per shape). Each shape is drawn as large as the framing allows (the popsicle by its height, the watermelon by its width), and presses its own footprint into the rug.
- Tap a bubble to pop it. Drag across bubbles to pop several at once.
- When every bubble is popped, it flips over side to side with a soft animation, so you can pop the other side. The far side is the mirror image (the popsicle's bite moves to the other corner).

### Spinner

- Flick to spin. It keeps its momentum and slows down naturally over 30 to 60 seconds.
- Tap to stop it. Flick again to add speed.
- Optional subtle motion-blur trail.

## Sound

- Sound is a core feature, not polish.
- Muted by default, with one clear "sound on" control.
- Toy sounds only. No music in v1.
- Most toy sounds are short cuts and seamless loops from reference videos (`scripts/cut-recordings.py`, sources in `public/sounds/ATTRIBUTION.md`); a few small ones are synthesised (`scripts/make-sounds.py`). Each one-shot varies pitch and volume slightly so nothing sounds repetitive. Continuous sounds (the spinner's whirr, the slime's drag) are held loops whose volume and rate follow the motion.
- Haptics: none in v1. iOS Safari doesn't support web vibration.

## First use

- The instruction card says what to do with each toy (for example "press and pull"). It stays while it applies, with as few words as possible.

## Saved between visits

Stored in localStorage:
- The last toy used.
- Sound on or off.
- The pop-it's shape.
- The last finished slime (its base, charms, glitter and drizzle streams). Older saves still load: "glossy" reads as clear, pearls come back as beads, and an old drizzle spot comes back as its zigzag stream.

The pop-it starts fresh every visit. A fresh sheet is part of the fun.

## Accessibility

- Respect `prefers-reduced-motion`. Keep the interactions, but calm the camera moves and transitions.
- Keyboard on desktop: 1/2/3 or arrow keys switch toys. Space spins the spinner or pops the next bubble; on the slime it turns the next knob, picks the next base, adds a topping or pokes, by step. Enter moves the slime on to its next step. R (or the round reset button in the right-hand column) puts every pop-it bubble back up on the current side, without a flip. `[` and `]` change the pop-it's shape.
- Good contrast on all UI.

## Performance

- Target 60fps on an iPhone from about 3 years ago and on mid-range Android.
- Lower the pixel ratio and use simpler shading on weak GPUs. If the frame rate drops, the slime uses a lighter mesh and the clear jelly turns opaque-ish (no see-through).
- Stop rendering when nothing is moving or the tab is hidden, to save battery. People may leave it open. Transitions render only while they run.

## Tech

- Vite + React
- React Three Fiber + drei
- Custom shaders for slime deformation
- Howler or the Web Audio API for sound
- Static hosting on Vercel

## Scope

**v1**
- Three toys: build-your-own slime (charms, three bases: butter, clear, crunchy, toppings), pop-it, spinner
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
