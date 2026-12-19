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
| `drag-glossy.wav`, `base-plop.wav` | https://www.youtube.com/watch?v=1f0bDhlyNR8 | clear slime squeezed and folded, 1:03.5 to 1:07.5 (loop) and one plop at 1:05.6 |
| `drag-butter.wav`, `stir.wav` | https://www.youtube.com/shorts/paigYxh-LI4 | the clay slime, 0:19.8 to 0:23 (loop) and 0:20 to 0:21.3 (stir) |

The `drag-*` files are seamless loops: a stretch of handling is run through a compressor so
single smacks melt into one texture, its tail is crossfaded into its head, and copies of it
shifted round the loop are layered in to fill the gaps. They play held, louder and faster
the faster the finger moves.

`flip.wav` and the DIY slime sounds (`knob-click.wav`, `charm-clatter-1.wav`,
`charm-clatter-2.wav`, `glitter-shake.wav`) are synthesised by
`scripts/make-sounds.py` (standard library only, seeded). No samples are used.
