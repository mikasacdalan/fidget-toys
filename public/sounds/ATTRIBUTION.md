# Sounds

Most sounds are short clips cut from reference videos the site owner chose.
`scripts/cut-recordings.py` holds the exact cuts (start, length and filters).
None of these clips come with a stated licence. Replace them before
sharing the site widely if the audio needs to be cleared.

| Files | Source | Section |
|---|---|---|
| `spin-loop.wav` | https://www.youtube.com/watch?v=CeJfN0OOaFs | 0:03.2 to 0:09.2, folded into a seamless 6 s loop |
| `pop-1` to `pop-6` | https://www.youtube.com/watch?v=Tbru7zTkkRM | six single pops between 1:32.1 and 1:33.8 |
| `squish-glossy-*`, `release-glossy`, `poke` | https://www.youtube.com/shorts/paigYxh-LI4 | the clear ramune jelly, 0:08 to 0:13 |
| `click-glossy-*` | same short | the watery, jiggly slime, 0:38 to 0:40 |
| `squish-butter-*`, `release-butter` | same short | the clay slime, 0:19 to 0:23 |
| `crunch-1` to `crunch-3` | https://www.youtube.com/watch?v=LhMwd0JzTXA | foam-bead slime pressed flat in a bowl, 0:23.6 to 0:32.6 |
| `drag-crunchy.wav` | same video | 0:29.2 to 0:32.2, evened out and folded into a seamless 3 s loop |
| `fold-crunchy.wav` | same video | one fold of the foam-bead slime at 0:26.45 |
| `stir-crunchy.wav` | same video | 0:26 to 0:29, a seamless 3 s loop (the crunchy base's stir in the bowl) |
| `charm-drop-1` to `charm-drop-3` | same video | colourful beads poured onto clear slime: 1:29.19, 1:30.50 and 1:30.91 |
| `drag-clear.wav` | same video | clear jelly with beads kneaded and folded, 2:06.8 to 2:10.8 (loop) |
| `press-clear-1` to `press-clear-3` | same video | single presses of that jelly at 2:02.98, 2:07.85 and 2:08.45 |
| `fold-clear-1`, `fold-clear-2` | same video | it being folded over at 2:09.28 and 2:10.87 |
| `stir-clear.wav`, `base-plop.wav` | https://www.youtube.com/watch?v=1f0bDhlyNR8 | clear slime squeezed and folded, 1:03.5 to 1:07.5 (the clear base's stir loop) and one plop at 1:05.6 |
| `drag-butter.wav`, `stir-butter.wav`, `fold-butter.wav` | https://www.youtube.com/shorts/paigYxh-LI4 | the clay slime: 0:19.8 to 0:22.8 (drag loop), 0:20 to 0:23 (stir loop, duller) and one fold at 0:21.55 |

The `drag-*` and `stir-*` files are seamless loops: a stretch of handling is run through a compressor so
single smacks melt into one texture, its tail is crossfaded into its head, and copies of it
shifted round the loop are layered in to fill the gaps. They play held, louder and faster
the faster the finger moves (the stir loops follow the spatula).

All slime sounds are brought to the same loudness (about -21 dB RMS for one-shots, -23 dB for
loops, with a soft limiter so sharp clicks are not left quieter), and the boosted or noisy
sources are cleaned with ffmpeg's `afftdn` denoiser.

`flip.wav` and four DIY slime sounds (`knob-click.wav`, `glitter-shake.wav`, and the step-finish
chimes `chime-glint.wav` and `chime-ready.wav`, soft sine bells with a few quiet partials) are
synthesised by `scripts/make-sounds.py` (standard library only, seeded). No samples are used.
