# Sounds

All sounds except `spin-loop.wav` are synthesised by `scripts/make-sounds.py`
(standard library only, seeded). To change one, edit its function and run:

    python3 scripts/make-sounds.py

`spin-loop.wav` is a 2.4 s seamless loop cut from the audio of this Pinterest video
(chosen by the site owner): https://www.pinterest.com/pin/1087689747544512829/
Its licence is unknown. Swap it for the synthesised `spin_loop()` in the script
if the site needs fully cleared audio.
