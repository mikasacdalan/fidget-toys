"""Cuts the toy sounds out of the reference clips listed in public/sounds/ATTRIBUTION.md.
Download the clips with yt-dlp into one folder first (as wav: pop-exact, slime, spin, clear, crunch) (see that file for the exact sections).
Usage: python3 -I cut.py <clip dir> <out dir>"""
import math, struct, subprocess, sys, wave
from pathlib import Path

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
SR = 44100
PEAK = 10 ** (-3 / 20)

# name: (clip, start s, length s, extra ffmpeg filter)
SOFT = 'afftdn=nr=12:nf=-60,alimiter=limit=0.5:attack=4:release=80:level=false'
LOUD = 'highpass=f=90,alimiter=limit=0.5:attack=2:release=60:level=false'
CLEAN = 'highpass=f=90,afftdn=nr=14:nf=-55,alimiter=limit=0.5:attack=2:release=60:level=false'
QUIET = 'highpass=f=90,afftdn=nr=12:nf=-60,volume=26dB,alimiter=limit=0.4:attack=2:release=60:level=false'
CUTS = {
    # pop video, 1:31-1:34 section. Each cut starts 2 ms before a pop's onset (found in the
    # >1.5 kHz band) and stops before the next pop. The first event in the section is a hum, not a pop.
    'pop-1': ('pop-exact.wav', 1.105, 0.15, 'highpass=f=60'),
    'pop-2': ('pop-exact.wav', 1.420, 0.15, 'highpass=f=60'),
    'pop-3': ('pop-exact.wav', 1.659, 0.15, 'highpass=f=60'),
    'pop-4': ('pop-exact.wav', 1.901, 0.14, 'highpass=f=60'),
    'pop-5': ('pop-exact.wav', 2.429, 0.15, 'highpass=f=60'),
    'pop-6': ('pop-exact.wav', 2.647, 0.15, 'highpass=f=60'),
    # slime short: clear ramune jelly (6-13 s) and watery jiggly slime (37-40 s)
    'squish-glossy-1': ('slime.wav', 11.27, 0.42, QUIET),
    'squish-glossy-2': ('slime.wav', 12.37, 0.48, QUIET),
    'release-glossy': ('slime.wav', 10.74, 0.36, QUIET),
    'poke': ('slime.wav', 8.87, 0.24, QUIET),
    'click-glossy-1': ('slime.wav', 39.19, 0.16, QUIET),
    'click-glossy-2': ('slime.wav', 39.40, 0.16, QUIET),
    'click-glossy-3': ('slime.wav', 38.69, 0.20, QUIET),
    # clay "castella cream" (17-23 s)
    'squish-butter-1': ('slime.wav', 22.38, 0.48, QUIET),
    'squish-butter-2': ('slime.wav', 19.62, 0.48, QUIET),
    'release-butter': ('slime.wav', 22.88, 0.34, QUIET),
    # crunchy foam-bead slime pressed flat in a bowl (crunch.wav = the first minutes of
    # youtube.com/watch?v=LhMwd0JzTXA, presses from 0:23)
    'crunch-1': ('crunch.wav', 25.99, 0.45, LOUD),
    'crunch-2': ('crunch.wav', 23.62, 0.45, LOUD),
    'crunch-3': ('crunch.wav', 32.14, 0.50, LOUD),
    # material step: one soft, low wet plop of clear slime landing (clear.wav, 1:05.6), dulled
    'base-plop': ('clear.wav', 65.64, 0.36, 'highpass=f=70,lowpass=f=2400,' + SOFT),
    # charms dropping: beads poured onto clear slime (crunch.wav 1:29.2-1:31.2)
    'charm-drop-1': ('crunch.wav', 89.19, 0.42, CLEAN),
    'charm-drop-2': ('crunch.wav', 90.50, 0.36, CLEAN),
    'charm-drop-3': ('crunch.wav', 90.91, 0.30, CLEAN),
    # clear jelly with beads kneaded and folded (crunch.wav 2:02.9-2:11): presses and fold slaps
    'press-clear-1': ('crunch.wav', 122.98, 0.36, CLEAN + ',lowpass=f=9000'),
    'press-clear-2': ('crunch.wav', 127.85, 0.32, CLEAN + ',lowpass=f=9000'),
    'press-clear-3': ('crunch.wav', 128.45, 0.34, CLEAN + ',lowpass=f=9000'),
    'fold-clear-1': ('crunch.wav', 129.28, 0.42, CLEAN + ',lowpass=f=8000'),
    'fold-clear-2': ('crunch.wav', 130.87, 0.30, CLEAN + ',lowpass=f=8000'),
    # a fold of the clay slime, and of the crunchy foam-bead slime (crunch.wav 0:26.45)
    'fold-butter': ('slime.wav', 21.55, 0.50, QUIET + ',lowpass=f=3000'),
    'fold-crunchy': ('crunch.wav', 26.45, 0.45, CLEAN),
}

# Drag loops for the slime: a dense stretch of handling, evened out with a compressor so single
# smacks melt into a texture, folded into a seamless loop, then layered with copies of itself
# shifted round the loop to fill the gaps. name: (clip, start s, loop length s, filter, layers)
SMOOTH = 'acompressor=threshold=-34dB:ratio=6:attack=4:release=90:makeup=6'
LOOPS = {
    # clear jelly with beads kneaded and folded (crunch.wav 2:06.8-2:10.8)
    'drag-clear': ('crunch.wav', 126.8, 4.0, CLEAN + ',lowpass=f=9000,' + SMOOTH, 3),
    # the clay slime smoothed and spread (slime.wav, 0:19.8-0:23)
    'drag-butter': ('slime.wav', 19.8, 3.0, QUIET + ',lowpass=f=4500,' + SMOOTH, 2),
    # the foam-bead slime pressed and worked flat (crunch.wav, 0:29.2-0:32.2)
    'drag-crunchy': ('crunch.wav', 29.2, 3.0, CLEAN + ',lowpass=f=9000,' + SMOOTH, 3),
    # the spatula's stir in the bowl, one per base: thick creamy clay (slime.wav 0:20-0:23),
    # wet sticky clear jelly (clear.wav 1:03.5-1:07.5), crackly foam beads (crunch.wav 0:26-0:29)
    'stir-butter': ('slime.wav', 20.0, 3.0, QUIET + ',lowpass=f=1800,' + SMOOTH, 2),
    'stir-clear': ('clear.wav', 63.5, 4.0, 'highpass=f=110,afftdn=nr=12:nf=-60,lowpass=f=4500,' + SMOOTH, 3),
    'stir-crunchy': ('crunch.wav', 26.0, 3.0, CLEAN + ',lowpass=f=7000,' + SMOOTH, 3),
}

# Slime sounds are brought to one loudness (RMS), never past the peak, so none jumps out.
ONESHOT_RMS_DB = -21
LOOP_RMS_DB = -23
LEVELLED = ('squish', 'release', 'poke', 'click', 'crunch', 'base-plop', 'charm-drop', 'press', 'fold')


def ffmpeg_cut(clip, start, length, filt):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(length), '-i', str(SRC / clip),
         '-af', filt, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
        check=True, capture_output=True).stdout
    return [v / 32768 for v in struct.unpack('<%dh' % (len(raw) // 2), raw)]


def write(path, x):
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, v)) * 32767)) for v in x))


def finish(x, fade_in=0.003, fade_out=0.05, rms_db=None):
    n, fi, fo = len(x), int(fade_in * SR), int(fade_out * SR)
    x = [v * min(1, i / fi if fi else 1, (n - 1 - i) / fo if fo else 1) for i, v in enumerate(x)]
    peak = max(abs(v) for v in x) or 1
    gain = PEAK / peak
    if rms_db is None:
        return [v * gain for v in x]
    # To the loudness target: if that pushes the peaks over, let a soft saturation round them
    # off (at most 6 dB of it), so sharp clicks do not leave the clip quieter than the rest.
    rms = math.sqrt(sum(v * v for v in x) / max(1, n)) or 1
    g = min(10 ** (rms_db / 20) / rms, gain * 2)
    return [PEAK * math.tanh(v * g / PEAK) for v in x]


def spin_loop():
    """3.2-9.2 s of the spinner video, folded into a seamless 6 s loop."""
    L, X = 6.0, 0.4
    x = ffmpeg_cut('spin.wav', 3.2, L + X, 'highpass=f=50,alimiter=limit=0.25:attack=2:release=80:level=false')
    nL, nX = int(L * SR), int(X * SR)
    out = x[:nL]
    for i in range(nX):  # equal-power crossfade of the tail into the head
        a = i / nX
        out[i] = x[i] * math.sin(0.5 * math.pi * a) + x[nL + i] * math.cos(0.5 * math.pi * a)
    return finish(out, 0, 0)


def drag_loop(clip, start, L, filt, layers):
    X = 0.3
    x = ffmpeg_cut(clip, start, L + X, filt)
    nL, nX = int(L * SR), int(X * SR)
    out = x[:nL]
    for i in range(nX):  # equal-power crossfade of the tail into the head: seamless
        a = i / nX
        out[i] = x[i] * math.sin(0.5 * math.pi * a) + x[nL + i] * math.cos(0.5 * math.pi * a)
    # Copies shifted round the loop (still seamless) fill the quiet gaps between handling sounds.
    mixed = [0.0] * nL
    # Uneven shifts, so no beat repeats at a steady fraction of the loop.
    for k, (frac, g) in enumerate([(0, 1), (0.38, 0.7), (0.69, 0.55)][:layers]):
        sh = int(frac * nL)
        for i in range(nL):
            mixed[i] += out[(i + sh) % nL] * g
    return finish(mixed, 0, 0, LOOP_RMS_DB)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (clip, start, length, filt) in CUTS.items():
        level = ONESHOT_RMS_DB if name.startswith(LEVELLED) else None
        write(OUT / f'{name}.wav', finish(ffmpeg_cut(clip, start, length, filt), rms_db=level))
    write(OUT / 'spin-loop.wav', spin_loop())
    for name, args in LOOPS.items():
        write(OUT / f'{name}.wav', drag_loop(*args))
    for p in sorted(OUT.glob('*.wav')):
        print(f'{p.name:22} {p.stat().st_size / 1024:6.1f} KB')
