#!/usr/bin/env python3
"""Synthesises every toy sound into public/sounds/*.wav.

Standard library only, and seeded, so each run writes the same files.
Run from the repo root:  python3 scripts/make-sounds.py
"""
import math
import random
import struct
import wave
from pathlib import Path

SR = 44100
PEAK = 10 ** (-3 / 20)  # -3 dBFS
OUT = Path(__file__).resolve().parent.parent / 'public' / 'sounds'
TAU = 2 * math.pi


# ---------- building blocks ----------

def samples(sec):
    return int(round(sec * SR))


def silence(sec):
    return [0.0] * samples(sec)


def noise(sec, rng):
    return [rng.uniform(-1, 1) for _ in range(samples(sec))]


def lowpass(x, fc, circular=False):
    a = 1 - math.exp(-TAU * fc / SR)
    y, s = [0.0] * len(x), 0.0
    for _ in range(2 if circular else 1):  # a second pass wraps the filter state round for loops
        for i, v in enumerate(x):
            s += a * (v - s)
            y[i] = s
    return y


def highpass(x, fc, circular=False):
    lp = lowpass(x, fc, circular)
    return [v - l for v, l in zip(x, lp)]


def bandpass(x, freq, q):
    """RBJ band-pass. `freq` is a number or a function of time in seconds."""
    y = [0.0] * len(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        f = freq(i / SR) if callable(freq) else freq
        w = TAU * min(f, SR * 0.45) / SR
        alpha = math.sin(w) / (2 * q)
        a0 = 1 + alpha
        b0, b2 = alpha / a0, -alpha / a0
        a1, a2 = -2 * math.cos(w) / a0, (1 - alpha) / a0
        out = b0 * v + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, out
        y[i] = out
    return y


def env(n, attack, decay):
    """Linear attack, then exponential decay with time constant `decay`."""
    a = max(1, samples(attack))
    return [i / a if i < a else math.exp(-(i - a) / (decay * SR)) for i in range(n)]


def swept_tone(sec, f_start, f_end, sweep, attack, decay, phase=0.0):
    """Sine whose pitch glides from f_start to f_end with time constant `sweep`."""
    n = samples(sec)
    e = env(n, attack, decay)
    out, ph = [0.0] * n, phase
    for i in range(n):
        t = i / SR
        f = f_end + (f_start - f_end) * math.exp(-t / sweep)
        ph += TAU * f / SR
        out[i] = math.sin(ph) * e[i]
    return out


def mix(length_sec, *parts):
    """Each part is (offset_seconds, gain, signal)."""
    out = [0.0] * samples(length_sec)
    for offset, gain, sig in parts:
        start = samples(offset)
        for i, v in enumerate(sig):
            j = start + i
            if j < len(out):
                out[j] += gain * v
    return out


def mul(x, e):
    return [a * b for a, b in zip(x, e)]


def finish(x, fade=True):
    if fade:
        f = samples(0.004)
        n = len(x)
        x = [v * min(1, i / f, (n - 1 - i) / f) for i, v in enumerate(x)]
    peak = max(abs(v) for v in x) or 1
    return [v * PEAK / peak for v in x]


def write(name, x):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f'{name}.wav'
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, v)) * 32767)) for v in x))
    print(f'{path.name:24} {len(x) / SR:5.2f}s {path.stat().st_size / 1024:6.1f} KB')


# ---------- the toys ----------

def pop(f0, seed):
    """Soft silicone 'pock': a hollow thump that drops in pitch, with a small click on top."""
    rng = random.Random(seed)
    length = 0.2
    body = swept_tone(length, f0 * 1.9, f0, 0.012, 0.001, 0.035)
    overtone = swept_tone(length, f0 * 4.2, f0 * 2.3, 0.01, 0.001, 0.014)
    click = mul(bandpass(noise(0.006, rng), 2400, 1.2), env(samples(0.006), 0.0005, 0.0015))
    return finish(mix(length, (0, 1.0, body), (0, 0.3, overtone), (0, 0.5, click)))


def flip():
    """The sheet lifting and flopping over: a soft rubbery whoosh, then a padded thud."""
    rng = random.Random(7)
    length = 0.6
    n = samples(0.34)
    swish = bandpass(noise(0.34, rng), lambda t: 450 + 900 * math.sin(math.pi * min(t / 0.34, 1)), 2.5)
    hump = [math.sin(math.pi * i / n) ** 2 for i in range(n)]
    thud = swept_tone(0.26, 170, 95, 0.02, 0.002, 0.06)
    slap = mul(lowpass(noise(0.05, rng), 900), env(samples(0.05), 0.001, 0.012))
    return finish(mix(length, (0, 0.35, mul(swish, hump)), (0.3, 1.0, thud), (0.3, 0.45, slap)))


def spin_loop():
    """Exactly one second of bearing whirr. Every frequency is a whole number of hertz and the
    noise is filtered circularly, so the end runs straight back into the start."""
    rng = random.Random(11)
    n = SR
    hiss = highpass(lowpass(noise(1.0, rng), 2800, circular=True), 700, circular=True)
    out = []
    for i in range(n):
        t = i / SR
        hum = (math.sin(TAU * 120 * t) + 0.5 * math.sin(TAU * 240 * t + 0.4)
               + 0.22 * math.sin(TAU * 360 * t + 1.1) + 0.1 * math.sin(TAU * 480 * t + 2.0))
        arms = 1 + 0.3 * math.sin(TAU * 18 * t)  # the three arms passing
        wobble = 1 + 0.08 * math.sin(TAU * 3 * t)
        out.append(hum * arms * wobble * 0.55 + hiss[i] * (1 + 0.25 * math.sin(TAU * 36 * t)) * 0.9)
    return finish(out, fade=False)


def squish_glossy(seed, start_hz):
    """Wet jelly: a resonant squelch that slides down, with a few tiny bubbles."""
    rng = random.Random(seed)
    length = 0.36
    n = samples(length)
    squelch = bandpass(noise(length, rng), lambda t: 480 + (start_hz - 480) * math.exp(-t / 0.08), 5)
    body = bandpass(noise(length, rng), 240, 1.6)
    shape = env(n, 0.018, 0.09)
    parts = [(0, 1.0, mul(squelch, shape)), (0, 0.6, mul(body, shape))]
    for _ in range(rng.randint(3, 5)):
        f = rng.uniform(650, 1000)
        parts.append((rng.uniform(0.02, 0.22), rng.uniform(0.15, 0.3),
                      swept_tone(0.04, f, f * 1.7, 0.01, 0.001, 0.008)))
    return finish(mix(length, *parts))


def squish_butter(seed, centre):
    """Thick and matte: a muffled, slow press with no wet detail."""
    rng = random.Random(seed)
    length = 0.42
    n = samples(length)
    press = bandpass(lowpass(noise(length, rng), 650), centre, 1.3)
    shape = env(n, 0.045, 0.11)
    low = swept_tone(length, 110, 80, 0.05, 0.03, 0.12)
    return finish(mix(length, (0, 1.0, mul(press, shape)), (0, 0.25, low)))


def crunch(seed):
    """Foam beads giving way: a short spray of tiny, softened clicks."""
    rng = random.Random(seed)
    length = 0.18
    parts = []
    for _ in range(rng.randint(9, 15)):
        dur = rng.uniform(0.0015, 0.004)
        burst = lowpass(highpass(noise(dur, rng), 1500), 5500)
        t = rng.uniform(0, 0.13)
        parts.append((t, rng.uniform(0.35, 1.0) * math.exp(-t / 0.09),
                      mul(burst, env(len(burst), 0.0003, dur / 3))))
    grit = mul(bandpass(noise(length, rng), 2600, 1.5), env(samples(length), 0.003, 0.04))
    return finish(mix(length, (0, 0.25, grit), *parts))


def poke():
    """A soft fingertip tap into something yielding."""
    rng = random.Random(23)
    length = 0.22
    tap = swept_tone(length, 230, 150, 0.015, 0.002, 0.045)
    give = mul(bandpass(noise(length, rng), 700, 2), env(samples(length), 0.004, 0.03))
    return finish(mix(length, (0, 1.0, tap), (0, 0.35, give)))


SOUNDS = {
    'pop-1': lambda: pop(250, 1),
    'pop-2': lambda: pop(222, 2),
    'pop-3': lambda: pop(282, 3),
    'flip': flip,
    # 'spin-loop' is a recording (see public/sounds/ATTRIBUTION.md); spin_loop() above is the old synth fallback.
    'squish-glossy-1': lambda: squish_glossy(31, 1500),
    'squish-glossy-2': lambda: squish_glossy(32, 1200),
    'squish-butter-1': lambda: squish_butter(41, 230),
    'squish-butter-2': lambda: squish_butter(42, 190),
    'crunch-1': lambda: crunch(51),
    'crunch-2': lambda: crunch(52),
    'crunch-3': lambda: crunch(53),
    'poke': poke,
}

if __name__ == '__main__':
    for name, make in SOUNDS.items():
        write(name, make())
