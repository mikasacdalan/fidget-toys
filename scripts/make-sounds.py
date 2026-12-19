#!/usr/bin/env python3
"""Synthesises every toy sound into public/sounds/*.wav.

Standard library only, and seeded, so each run writes the same files.
Run from the repo root:  python3 scripts/make-sounds.py
"""
import math
import sys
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


def bubble(rng, f=None, decay=None):
    """One tiny trapped air bubble popping: a resonant blip of a few milliseconds whose pitch
    rises as it bursts, over a faint broadband tick."""
    f = f or math.exp(rng.uniform(math.log(1500), math.log(5000)))
    decay = decay or rng.uniform(0.001, 0.006)
    n = samples(decay * 6 + 0.001)
    out, ph = [0.0] * n, rng.uniform(0, TAU)
    a = max(1, samples(0.0002))
    for i in range(n):
        t = i / SR
        ph += TAU * f * (1 + 0.25 * (1 - math.exp(-t / 0.002))) / SR
        e = i / a if i < a else math.exp(-(i - a) / (decay * SR))
        out[i] = math.sin(ph) * e
    tick = mul(highpass(noise(0.0006, rng), 2000), env(samples(0.0006), 0.0001, 0.00015))
    return [v + (0.35 * tick[i] if i < len(tick) else 0) for i, v in enumerate(out)]


def bubbles(rng, start, span, count, gain=1.0, fade=0.12):
    """A cluster of bubbles with irregular, bunched-up timing and varied pitch and level."""
    parts, t = [], start
    for _ in range(count):
        t += rng.expovariate(count / span) * rng.choice([0.3, 0.6, 1, 1, 1.8])
        if t > start + span:
            break
        level = gain * rng.uniform(0.25, 1.0) * math.exp(-(t - start) / fade)
        parts.append((t, level, bubble(rng)))
    return parts


def wet(rng, sec, cutoff, attack, decay):
    """Soft wet body: low-passed noise under an envelope."""
    return mul(lowpass(lowpass(noise(sec, rng), cutoff), cutoff), env(samples(sec), attack, decay))


def squish_glossy(seed, smack_hz):
    """Thumbs sinking into glossy slime: a soft wet smack, a short suction squelch, then the
    sticky clicks of air bubbles squeezed out."""
    rng = random.Random(seed)
    length = 0.42
    n = samples(length)
    smack = wet(rng, 0.12, 900, 0.002, 0.022)
    thump = swept_tone(0.12, smack_hz * 1.6, smack_hz, 0.01, 0.002, 0.03)
    squelch = mul(bandpass(noise(0.2, rng), lambda t: 380 + 520 * math.exp(-t / 0.05), 4), env(samples(0.2), 0.01, 0.045))
    parts = [(0, 0.9, smack), (0, 0.45, thump), (0.01, 0.5, squelch)]
    parts += bubbles(rng, 0.02, 0.3, rng.randint(10, 15), 0.55, 0.15)
    return finish(lowpass(mix(length, *parts), 7500))


def release_glossy():
    """Lifting off glossy slime: the surface peels away with a soft suction pull and a
    little wet 'tck' as it lets go."""
    rng = random.Random(33)
    length = 0.36
    pull_n = samples(0.14)
    pull = mul(bandpass(noise(0.14, rng), lambda t: 300 + 700 * (t / 0.14) ** 1.5, 5),
               [math.sin(math.pi * i / pull_n) ** 2 for i in range(pull_n)])
    let_go = swept_tone(0.05, 900, 1600, 0.008, 0.0005, 0.006)
    smack = wet(rng, 0.08, 1100, 0.001, 0.012)
    parts = [(0, 0.8, pull), (0.125, 0.6, let_go), (0.125, 0.6, smack)]
    parts += bubbles(rng, 0.13, 0.18, 6, 0.4, 0.08)
    return finish(lowpass(mix(length, *parts), 7500))


def click_glossy(seed):
    """Kneading glossy slime: a short, irregular burst of sticky bubble clicks over a faint wet
    shuffle. Played over and over while dragging, faster when the drag is faster."""
    rng = random.Random(seed)
    length = 0.24
    shuffle = mul(bandpass(noise(0.2, rng), 650, 1.2), env(samples(0.2), 0.01, 0.05))
    parts = [(0, 0.2, shuffle)]
    parts += bubbles(rng, 0.0, 0.18, rng.randint(6, 10), 1.0, 0.1)
    return finish(lowpass(mix(length, *parts), 7500))


def squish_butter(seed, centre):
    """Butter slime: dense, soft and matte. A gentle, airy press with a muffled low body and
    no clicks."""
    rng = random.Random(seed)
    length = 0.48
    n = samples(length)
    air = mul(bandpass(lowpass(noise(length, rng), 900), centre, 0.9), env(n, 0.05, 0.11))
    body = mul(lowpass(lowpass(noise(length, rng), 260), 260), env(n, 0.03, 0.1))
    low = swept_tone(length, 120, 85, 0.06, 0.03, 0.1)
    return finish(mix(length, (0, 1.0, air), (0, 0.7, body), (0, 0.18, low)))


def release_butter():
    """Lifting off butter slime: a faint, muffled tacky peel."""
    rng = random.Random(43)
    length = 0.26
    peel_n = samples(0.12)
    peel = mul(bandpass(lowpass(noise(0.12, rng), 1400), lambda t: 350 + 500 * t / 0.12, 2),
               [math.sin(math.pi * i / peel_n) ** 2 for i in range(peel_n)])
    parts = [(0, 1.0, peel)]
    for k in range(3):
        tack = mul(lowpass(noise(0.01, rng), 1200), env(samples(0.01), 0.0005, 0.003))
        parts.append((0.07 + 0.025 * k + rng.uniform(0, 0.01), rng.uniform(0.3, 0.5), tack))
    return finish(lowpass(mix(length, *parts), 2500))


def crunch(seed):
    """Foam beads giving way: a crisp, dense crackle of tiny clicks, softened at the top."""
    rng = random.Random(seed)
    length = 0.26
    parts = []
    for _ in range(rng.randint(28, 40)):
        dur = rng.uniform(0.0006, 0.0025)
        burst = bandpass(noise(dur + 0.003, rng), rng.uniform(1800, 4500), 1.4)
        t = rng.uniform(0, 0.22)
        level = rng.uniform(0.25, 1.0) * (0.55 + 0.45 * math.sin(math.pi * t / 0.22))
        parts.append((t, level, mul(burst, env(len(burst), 0.0002, dur / 2))))
    grit = mul(bandpass(noise(length, rng), 2200, 1.2), [math.sin(math.pi * i / samples(length)) for i in range(samples(length))])
    body = wet(rng, 0.2, 500, 0.01, 0.06)
    return finish(lowpass(mix(length, (0, 0.12, grit), (0, 0.25, body), *parts), 7000))


def poke():
    """A soft, sticky fingertip tap: a padded tap, then the fingertip peeling off with two tiny
    tacky clicks."""
    rng = random.Random(23)
    length = 0.24
    tap = swept_tone(length, 260, 150, 0.012, 0.002, 0.035)
    pad = wet(rng, 0.08, 700, 0.002, 0.015)
    parts = [(0, 1.0, tap), (0, 0.6, pad)]
    parts.append((0.07, 0.3, bubble(rng, 1700, 0.003)))
    parts.append((0.085, 0.2, bubble(rng, 2300, 0.002)))
    return finish(lowpass(mix(length, *parts), 6000))


# ---------- DIY slime ----------

def tick(rng, f, decay, gain=1.0):
    """One small hard plastic tick: a damped resonance over a short bright noise burst."""
    n = samples(decay * 6 + 0.002)
    ring = mul([math.sin(TAU * f * i / SR) for i in range(n)], env(n, 0.0002, decay))
    burst = mul(highpass(noise(0.003, rng), 1800), env(samples(0.003), 0.0001, 0.0006))
    return [gain * (v + 0.5 * (burst[i] if i < len(burst) else 0)) for i, v in enumerate(ring)]


def knob_click():
    """The dispenser's star knob turning one notch: a soft ratchet of three muted ticks and a low
    detent thunk, like a plastic gumball knob."""
    rng = random.Random(41)
    length = 0.26
    parts = [(0.0, 0.35, tick(rng, 2100, 0.004)), (0.045, 0.4, tick(rng, 2300, 0.004)),
             (0.09, 0.45, tick(rng, 1950, 0.005))]
    thunk = swept_tone(0.12, 240, 150, 0.01, 0.002, 0.03)
    parts.append((0.13, 0.8, thunk))
    return finish(lowpass(mix(length, *parts), 5000))


def glitter_shake():
    """A glitter tube shaken over the slime: two soft, fine, sandy shakes with a sparkly top."""
    rng = random.Random(53)
    length = 0.5
    parts = []
    for start in (0.0, 0.2):
        n = samples(0.18)
        hump = [math.sin(math.pi * i / n) ** 1.5 for i in range(n)]
        hiss = mul(bandpass(noise(0.18, rng), 6500, 0.9), hump)
        grains = mul(highpass(noise(0.18, rng), 4000), [h * (1 if rng.random() < 0.08 else 0.15) for h in hump])
        parts += [(start, 0.6, hiss), (start, 0.35, grains)]
    return finish(lowpass(mix(length, *parts), 11000))


def bell(f, sec, decay, gain=1.0):
    """A soft bell: a sine with a few quiet inharmonic partials that die away faster than it."""
    n = samples(sec)
    out = [0.0] * n
    for ratio, g, d in ((1.0, 1.0, 1.0), (2.0, 0.22, 0.55), (2.76, 0.12, 0.35), (5.4, 0.04, 0.18)):
        e = env(n, 0.003, decay * d)
        w = TAU * f * ratio / SR
        for i in range(n):
            out[i] += math.sin(w * i) * e[i] * g * gain
    return out


def chime_glint():
    """A small glassy glint: two soft, high bell notes a fifth apart, the second just after,
    like charms settling against a clear cup. Quiet and short."""
    length = 0.7
    return finish(lowpass(mix(length, (0.0, 0.7, bell(1568, 0.7, 0.22)), (0.07, 0.5, bell(2349, 0.6, 0.18))), 9000))


def chime_ready():
    """A gentle 'ready': a soft sine-bell rising a fourth (E5 to A5), long, calm decay."""
    length = 1.1
    return finish(lowpass(mix(length, (0.0, 0.6, bell(659, 1.0, 0.45)), (0.12, 0.75, bell(880, 0.95, 0.5))), 6000))


# Only 'flip' and the DIY slime sounds are synthesised now. Every other sound is a recording cut by
# scripts/cut-recordings.py (sources in public/sounds/ATTRIBUTION.md). The synth
# functions above stay as fallbacks: add a name back here to regenerate it.
SOUNDS = {
    'flip': flip,
    'knob-click': knob_click,
    'glitter-shake': glitter_shake,
    'chime-glint': chime_glint,
    'chime-ready': chime_ready,
}

if __name__ == '__main__':
    only = set(sys.argv[1:])
    for name, make in SOUNDS.items():
        if only and name not in only:
            continue
        write(name, make())
