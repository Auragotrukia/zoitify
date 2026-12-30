#!/usr/bin/env python3
"""Generate the original demo tracks for Zoitify with numpy + ffmpeg."""
import os, subprocess, sys, tempfile, wave
import numpy as np

SR = 32000
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'music')


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def add(buf, start, sig):
    s = int(round(start * SR))
    if s >= len(buf) or s < 0:
        return
    e = min(len(buf), s + len(sig))
    buf[s:e] += sig[: e - s]


def fade_edges(n, a=0.02, r=0.4):
    na, nr = int(a * SR), int(r * SR)
    e = np.ones(n)
    e[:na] = np.linspace(0, 1, na) ** 1.5
    e[-nr:] *= np.linspace(1, 0, nr) ** 1.5
    return e


# ---------------------------------------------------------------- instruments
def pad(f, dur, amp=0.1, detune=0.004, bright=1.0, attack=0.45, release=0.9, trem=0.12):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for d, w in ((1 - detune, 0.5), (1.0, 0.65), (1 + detune, 0.5)):
        ff = f * d
        sig += w * (
            np.sin(2 * np.pi * ff * t)
            + 0.35 * bright * np.sin(2 * np.pi * 2 * ff * t)
            + 0.18 * bright * np.sin(2 * np.pi * 3 * ff * t)
            + 0.07 * bright * np.sin(2 * np.pi * 4 * ff * t)
        )
    sig *= fade_edges(n, attack, release) * (1 + trem * np.sin(2 * np.pi * 0.37 * t))
    return sig * amp / 2.2


def keys(f, dur, amp=0.12, decay=2.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = (
        np.sin(2 * np.pi * f * t)
        + 0.28 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 3)
        + 0.12 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 5)
    )
    sig *= np.minimum(1, t / 0.006) * np.exp(-t * decay)
    return sig * amp


def pluck(f, dur, amp=0.12, decay=8.0, fm=0.0, sq=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if fm > 0:
        sig = np.sin(2 * np.pi * f * t + fm * np.exp(-t * decay * 0.6) * np.sin(2 * np.pi * 2.0 * f * t))
    else:
        sig = np.sin(2 * np.pi * f * t)
        if sq > 0:
            sig += sq * (np.sin(2 * np.pi * 3 * f * t) / 3 + np.sin(2 * np.pi * 5 * f * t) / 5)
        sig += 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * decay * 0.7)
    env = np.minimum(1, t / 0.004) * np.exp(-t * decay)
    return sig * env * amp


def bell(f, dur, amp=0.1, decay=3.0, ratio=3.5, index=1.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * f * t + index * np.exp(-t * decay * 0.9) * np.sin(2 * np.pi * f * ratio * t))
    env = np.minimum(1, t / 0.005) * np.exp(-t * decay)
    return sig * env * amp


def lead(f, dur, amp=0.13, vib=0.0055):
    n = int(dur * SR)
    t = np.arange(n) / SR
    v = 1 + vib * np.sin(2 * np.pi * 5.3 * t) * np.minimum(1, t / 0.22)
    ph = 2 * np.pi * np.cumsum(f * v) / SR
    sig = np.sin(ph) + 0.32 * np.sin(2 * ph) + 0.13 * np.sin(3 * ph) + 0.05 * np.sin(4 * ph)
    env = np.ones(n)
    na, nr = int(0.018 * SR), min(n, int(0.22 * SR))
    env[:na] = np.linspace(0, 1, na)
    env[-nr:] *= np.linspace(1, 0, nr)
    env *= 0.7 + 0.3 * np.exp(-t * 2.5)
    return sig * env * amp


def bass(f, dur, amp=0.3, decay=2.0, drive=1.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t) + 0.15 * np.sin(6 * np.pi * f * t)
    env = np.minimum(1, t / 0.008) * (0.55 + 0.45 * np.exp(-t * decay))
    return np.tanh(sig * env * amp * drive)


def kick(amp=0.55, dur=0.42, f0=43, sweep=115, sd=30):
    n = int(dur * SR)
    t = np.arange(n) / SR
    ph = 2 * np.pi * (f0 * t + (sweep / sd) * (1 - np.exp(-sd * t)))
    return np.sin(ph) * np.exp(-t * 7.5) * amp


def snare(rng, amp=0.2, dur=0.2, tone=185):
    n = int(dur * SR)
    t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    nz = nz - np.concatenate([[0], nz[:-1]]) * 0.75
    return (nz * 0.42 * np.exp(-t * 26) + 0.38 * np.sin(2 * np.pi * tone * t) * np.exp(-t * 32)) * amp


def hat(rng, amp=0.07, dur=0.07, open_=False):
    n = int(dur * SR)
    t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    nz = np.diff(nz, prepend=0)
    nz = np.diff(nz, prepend=0)
    return nz * 0.5 * np.exp(-t * (15 if open_ else 75)) * amp


def clap(rng, amp=0.15):
    n = int(0.26 * SR)
    t = np.arange(n) / SR
    nz = np.diff(rng.standard_normal(n), prepend=0)
    env = np.zeros(n)
    for d in (0, 0.011, 0.023, 0.04):
        k = int(d * SR)
        tt = t[: n - k]
        env[k:] += np.exp(-tt * 60) * np.minimum(1, tt / 0.0015)
    return nz * env * amp * 0.55


def shimmer(rng, dur, amp=0.02):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for _ in range(6):
        f = rng.uniform(1800, 4200)
        out += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * (0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(0.1, 0.4) * t))
    return out * fade_edges(n, dur * 0.3, dur * 0.5) * amp / 6


# ---------------------------------------------------------------- music theory
QUAL = {
    'maj': [0, 4, 7],
    'min': [0, 3, 7],
    'maj7': [0, 4, 7, 11],
    'min7': [0, 3, 7, 10],
    'sus2': [0, 2, 7],
    'add9': [0, 4, 7, 14],
    'dom7': [0, 4, 7, 10],
}
MIN_PENTA = [0, 3, 5, 7, 10]
MAJ_PENTA = [0, 2, 4, 7, 9]
DORIAN = [0, 2, 3, 5, 7, 9, 10]


def chord_notes(root, qual):
    return [root + i for i in QUAL[qual]]


def make_melody(rng, scale, base, bars=2, density=0.62, rests=True):
    notes = []
    pos = 0.0
    total = bars * 4
    last = 0
    while pos < total - 0.25:
        if (not rests) or rng.random() < density:
            step = float(rng.choice([0.5, 0.5, 1.0, 1.0, 1.5, 2.0]))
            if pos + step > total:
                step = total - pos
            idx = int(np.clip(last + rng.choice([-2, -1, -1, 0, 1, 1, 2]), 0, len(scale) - 1))
            last = idx
            octv = 12 * int(rng.choice([0, 0, 0, 1]))
            notes.append((pos, base + scale[idx] + octv, step))
            pos += step
        else:
            pos += float(rng.choice([0.5, 1.0]))
    return notes


# ---------------------------------------------------------------- songs
def finish(buf, name, target_dur):
    n = int(target_dur * SR)
    buf = buf[:n].copy()
    if len(buf) < n:
        buf = np.pad(buf, (0, n - len(buf)))
    # gentle global fade-out
    fade = int(1.0 * SR)
    buf[-fade:] *= np.linspace(1, 0, fade) ** 1.6
    buf[: int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))
    peak = np.max(np.abs(buf)) or 1.0
    buf = np.tanh(buf / peak * 1.25)
    peak = np.max(np.abs(buf)) or 1.0
    buf = buf / peak * 0.9
    pcm = (buf * 32767).astype(np.int16)
    with wave.open(name + '.wav', 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def render_synthwave(rng, cfg):
    bpm, bars, prog, lead_start = cfg['bpm'], cfg['bars'], cfg['prog'], cfg.get('lead_start', 8)
    beat = 60 / bpm
    bar = 4 * beat
    buf = np.zeros(int((bars * bar + 2.0) * SR))
    for b in range(bars):
        t0 = b * bar
        root, qual = prog[b % len(prog)]
        chord = chord_notes(root + 12, qual)
        energy = 0 if b < 2 else (1 if b < 4 else 2)
        if b >= bars - 1:
            energy = 1
        # pad
        for i, m in enumerate(chord):
            add(buf, t0, pad(mtof(m), bar * 1.05, amp=0.095 if energy < 2 else 0.075, bright=1.15 + 0.15 * (i == 0), release=0.8))
        # bass: pulsing 8ths
        if energy >= 1:
            for e in range(8):
                m = root - 12 + (12 if e in (3, 7) and energy == 2 else 0)
                add(buf, t0 + e * beat / 2, bass(mtof(m), beat * 0.48, amp=0.27, decay=3.0))
        # arp: 16ths over chord tones
        if b >= 2:
            arp_notes = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 24, chord[1] + 24, chord[2] + 24]
            pat = [0, 1, 2, 3, 2, 1, 4, 2, 0, 2, 3, 5, 4, 3, 2, 1]
            for s16 in range(16):
                if energy == 1 and s16 % 2 == 1:
                    continue
                m = arp_notes[pat[s16] % len(arp_notes)]
                add(buf, t0 + s16 * beat / 4, pluck(mtof(m), beat * 0.42, amp=0.085, decay=9.0, sq=0.35))
        # drums
        if energy >= 1:
            for e in range(8):
                if e in (0, 2, 4, 6):
                    add(buf, t0 + e * beat / 2, kick(amp=0.5 if energy == 2 else 0.4))
            for e in (1, 3, 5, 7):
                add(buf, t0 + e * beat / 2, snare(rng, amp=0.17))
            for s16 in range(16):
                if energy == 2 or s16 % 2 == 0:
                    add(buf, t0 + s16 * beat / 4, hat(rng, amp=0.06 if s16 % 2 else 0.085, open_=s16 in (6, 14) and energy == 2))
        if energy == 2:
            add(buf, t0 + 2 * beat, clap(rng, 0.09))
        # lead melody phrases
        if b >= lead_start and energy == 2:
            phrase = make_melody(rng, MIN_PENTA, 69 + cfg.get('lead_shift', 0), bars=1, density=0.6)
            for (pos, m, step) in phrase:
                add(buf, t0 + pos * beat, lead(mtof(m), max(0.18, step * beat * 0.92), amp=0.11))
    return finish(buf, cfg['file'], cfg['dur']) or buf


def render_lofi(rng, cfg):
    bpm, bars, prog, lead_start = cfg['bpm'], cfg['bars'], cfg['prog'], cfg.get('lead_start', 4)
    beat = 60 / bpm
    bar = 4 * beat
    buf = np.zeros(int((bars * bar + 2.0) * SR))
    for b in range(bars):
        t0 = b * bar
        root, qual = prog[b % len(prog)]
        chord = chord_notes(root + 12, qual)
        energy = 0 if b < 1 else (1 if b < 3 else 2)
        # soft pad bed
        for m in chord:
            add(buf, t0, pad(mtof(m), bar * 1.1, amp=0.055, bright=0.5, attack=0.6, release=1.1, trem=0.08))
        # electric piano chords, slightly swung
        for hit, off in ((0, 0.0), (2.5, 0.06)):
            for i, m in enumerate(chord):
                add(buf, t0 + hit * beat + off + i * 0.012, keys(mtof(m), beat * 2.4 if hit == 0 else beat * 1.3, amp=0.075, decay=2.2))
        # bass
        add(buf, t0, bass(mtof(root - 12), beat * 1.6, amp=0.3, decay=2.4))
        add(buf, t0 + 2.5 * beat, bass(mtof(root - 12), beat * 1.2, amp=0.24, decay=2.4))
        if energy == 2:
            add(buf, t0 + 3.5 * beat, bass(mtof(root - 5), beat * 0.45, amp=0.18, decay=4))
        # drums
        if energy >= 1:
            add(buf, t0, kick(amp=0.36, f0=46, sweep=90, sd=24))
            add(buf, t0 + 2.5 * beat + 0.03, kick(amp=0.28, f0=46, sweep=90, sd=24))
            add(buf, t0 + 1 * beat + 0.02, snare(rng, amp=0.13, tone=170))
            add(buf, t0 + 3 * beat + 0.02, snare(rng, amp=0.14, tone=170))
            for e in range(8):
                add(buf, t0 + e * beat / 2 + 0.015, hat(rng, amp=0.045 if e % 2 else 0.06, dur=0.09))
        # bell melody
        if b >= lead_start:
            phrase = make_melody(rng, MAJ_PENTA if cfg.get('major', True) else MIN_PENTA, 72, bars=1, density=0.45)
            for (pos, m, step) in phrase:
                add(buf, t0 + pos * beat + 0.03, bell(mtof(m), max(0.3, step * beat), amp=0.09, decay=3.0, ratio=2.0, index=0.9))
    # vinyl crackle / hiss
    n = len(buf)
    hiss = rng.standard_normal(n) * 0.007
    hiss = hiss - np.concatenate([[0], hiss[:-1]]) * 0.6
    buf += hiss * fade_edges(n, 0.3, 1.2)
    return finish(buf, cfg['file'], cfg['dur']) or buf


def render_ambient(rng, cfg):
    bpm, bars, prog, lead_start = cfg['bpm'], cfg['bars'], cfg['prog'], cfg.get('lead_start', 2)
    beat = 60 / bpm
    bar = 4 * beat
    buf = np.zeros(int((bars * bar + 3.0) * SR))
    for b in range(bars):
        t0 = b * bar
        root, qual = prog[b % len(prog)]
        chord = chord_notes(root + 12, qual)
        for i, m in enumerate(chord):
            add(buf, t0 - 0.3, pad(mtof(m + (12 if i == len(chord) - 1 else 0)), bar * 1.45, amp=0.085 if i == 0 else 0.065, bright=0.55, attack=1.2, release=1.8, trem=0.2, detune=0.005))
        # slow high piano / bell notes
        if b >= 1:
            for hit in (0.0, 1.5, 3.0):
                if rng.random() < 0.8:
                    m = chord[int(rng.integers(0, len(chord)))] + 24
                    add(buf, t0 + hit * beat + rng.uniform(0, 0.05), bell(mtof(m), beat * 3.2, amp=0.07, decay=1.6, ratio=2.0, index=0.8))
        # soft sub pulse
        add(buf, t0, bass(mtof(root - 12), bar * 0.95, amp=0.2, decay=0.6, drive=1.0))
        # airy shimmer
        if b % 2 == 1:
            add(buf, t0, shimmer(rng, bar * 2, amp=0.05))
        # very soft heartbeat kick
        if b >= 2:
            add(buf, t0, kick(amp=0.2, f0=40, sweep=60, sd=18))
            add(buf, t0 + 2 * beat, kick(amp=0.12, f0=40, sweep=60, sd=18))
    # long bell melody over the end half
    for b in range(lead_start + 2, bars - 1):
        t0 = b * bar
        phrase = make_melody(rng, DORIAN, 72, bars=1, density=0.32)
        for (pos, m, step) in phrase:
            add(buf, t0 + pos * beat, bell(mtof(m), beat * 2.4, amp=0.07, decay=1.4, ratio=2.0, index=0.7))
    return finish(buf, cfg['file'], cfg['dur']) or buf


def render_indie(rng, cfg):
    bpm, bars, prog, lead_start = cfg['bpm'], cfg['bars'], cfg['prog'], cfg.get('lead_start', 6)
    beat = 60 / bpm
    bar = 4 * beat
    buf = np.zeros(int((bars * bar + 2.0) * SR))
    for b in range(bars):
        t0 = b * bar
        root, qual = prog[b % len(prog)]
        chord = chord_notes(root + 12, qual)
        energy = 0 if b < 1 else (1 if b < 3 else 2)
        if b >= bars - 1:
            energy = 1
        for m in chord:
            add(buf, t0, pad(mtof(m), bar * 0.98, amp=0.06 if energy < 2 else 0.05, bright=1.3, attack=0.15, release=0.5, trem=0.06))
        # chugging bass 16ths / 8ths
        if energy >= 1:
            div = 16 if energy == 2 else 8
            for s in range(div):
                m = root - 12 + (12 if (s // 2) % 4 == 3 and energy == 2 else 0)
                add(buf, t0 + s * beat * 4 / div, bass(mtof(m), beat * 4 / div * 0.82, amp=0.24, decay=4.0))
        # rhythmic chord stabs
        if energy >= 1:
            for stab in ([0, 1.5, 2.5, 3.25] if energy == 2 else [0, 2.5]):
                for i, m in enumerate(chord):
                    add(buf, t0 + stab * beat, pluck(mtof(m), beat * 0.5, amp=0.07, decay=11, sq=0.6))
        # drums: indie dance beat
        if energy >= 1:
            kick_pos = [0, 1, 2, 3] if energy == 2 else [0, 1.5, 2.5]
            for k in kick_pos:
                add(buf, t0 + k * beat, kick(amp=0.44, f0=46, sweep=100, sd=28))
            for sn in ([1, 3] if energy == 2 else [1, 3]):
                add(buf, t0 + sn * beat, snare(rng, amp=0.19, tone=200))
                add(buf, t0 + sn * beat, clap(rng, amp=0.12))
            for s16 in range(16):
                if energy == 2 or s16 % 4 == 2:
                    add(buf, t0 + s16 * beat / 4, hat(rng, amp=0.05 if s16 % 2 else 0.075, open_=s16 == 14 and energy == 2))
        # bright arp
        if b >= 2:
            arp_notes = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 24, chord[2] + 12, chord[1] + 24, chord[0] + 24, chord[2] + 24]
            for s16 in range(16):
                if energy == 1 and s16 % 2:
                    continue
                m = arp_notes[(s16 * 3) % len(arp_notes)]
                add(buf, t0 + s16 * beat / 4, pluck(mtof(m), beat * 0.4, amp=0.07, decay=12, fm=0.8))
        # lead hook
        if b >= lead_start and energy == 2:
            phrase = make_melody(rng, MIN_PENTA, 71, bars=1, density=0.55)
            for (pos, m, step) in phrase:
                add(buf, t0 + pos * beat, pluck(mtof(m), max(0.2, step * beat), amp=0.12, decay=4.2, sq=0.8))
                add(buf, t0 + pos * beat, lead(mtof(m), max(0.2, step * beat * 0.9), amp=0.055))
    return finish(buf, cfg['file'], cfg['dur']) or buf


# ---------------------------------------------------------------- track list
A, C, D, E, F, G = 57, 48, 50, 52, 53, 55  # A3, C3, D3, E3, F3, G3

TRACKS = [
    # Neon Tide - Kairo Voss (synthwave, A minor: Am F C G)
    dict(file='neon-tide-01-midnight-overdrive', genre='synthwave', bpm=108, bars=18,
         prog=[(A, 'min'), (F, 'maj'), (C, 'maj'), (G, 'maj')], lead_start=6, dur=40.0),
    dict(file='neon-tide-02-chrome-horizon', genre='synthwave', bpm=108, bars=17,
         prog=[(A, 'min'), (G, 'maj'), (F, 'maj'), (C, 'maj')], lead_start=8, dur=37.8),
    dict(file='neon-tide-03-afterglow-arcade', genre='synthwave', bpm=112, bars=17,
         prog=[(A, 'min'), (C, 'maj'), (G, 'maj'), (F, 'maj')], lead_start=7, lead_shift=2, dur=36.4),
    # Paper Lanterns - Mina Sato (lofi, D major: Dmaj7 Bm7 Gmaj7 A7)
    dict(file='paper-lanterns-01-slow-river', genre='lofi', bpm=82, bars=13, major=True,
         prog=[(D, 'maj7'), (47, 'min7'), (43, 'maj7'), (45, 'dom7')], lead_start=3, dur=38.0),
    dict(file='paper-lanterns-02-lantern-weather', genre='lofi', bpm=82, bars=12, major=True,
         prog=[(43, 'maj7'), (45, 'dom7'), (D, 'maj7'), (47, 'min7')], lead_start=4, dur=35.1),
    dict(file='paper-lanterns-03-tea-at-dusk', genre='lofi', bpm=80, bars=13, major=True,
         prog=[(D, 'maj7'), (47, 'min7'), (43, 'maj7'), (D, 'add9')], lead_start=4, dur=39.0),
    # Glass Hours - Quiet Frame (ambient, F lydian-ish: Fmaj7 Cmaj7 Am7 Gsus2)
    dict(file='glass-hours-01-morning-refraction', genre='ambient', bpm=68, bars=12,
         prog=[(F, 'maj7'), (C, 'maj7'), (A - 12, 'min7'), (G, 'sus2')], lead_start=0, dur=42.4),
    dict(file='glass-hours-02-soft-static', genre='ambient', bpm=70, bars=11,
         prog=[(D, 'maj7'), (A - 12, 'sus2'), (43, 'maj7'), (47, 'min7')], lead_start=0, dur=37.7),
    dict(file='glass-hours-03-half-light', genre='ambient', bpm=66, bars=12,
         prog=[(E - 12, 'min7'), (C, 'maj7'), (G, 'sus2'), (D, 'maj7')], lead_start=0, dur=43.6),
    # Static Bloom - Rhea Calder (indie electronic, E minor: Em C G D)
    dict(file='static-bloom-01-wild-signal', genre='indie', bpm=124, bars=19,
         prog=[(E, 'min'), (C, 'maj'), (G, 'maj'), (D, 'maj')], lead_start=5, dur=36.8),
    dict(file='static-bloom-02-paper-tiger', genre='indie', bpm=122, bars=20,
         prog=[(E, 'min'), (G, 'maj'), (D, 'maj'), (C, 'maj')], lead_start=6, dur=39.3),
    dict(file='static-bloom-03-bloom-in-noise', genre='indie', bpm=126, bars=21,
         prog=[(E, 'min'), (C, 'maj'), (D, 'maj'), (G, 'maj')], lead_start=7, dur=40.0),
]

RENDERERS = {
    'synthwave': render_synthwave,
    'lofi': render_lofi,
    'ambient': render_ambient,
    'indie': render_indie,
}


def main():
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1] if len(sys.argv) > 1 else None
    with tempfile.TemporaryDirectory() as tmp:
        for i, cfg in enumerate(TRACKS):
            if only and only not in cfg['file']:
                continue
            rng = np.random.default_rng(1000 + i * 37)
            path = os.path.join(tmp, cfg['file'])
            RENDERERS[cfg['genre']](rng, dict(cfg, file=path))
            mp3 = os.path.join(OUT, cfg['file'] + '.mp3')
            subprocess.run([
                'ffmpeg', '-y', '-loglevel', 'error', '-i', path + '.wav',
                '-ac', '2', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '128k',
                '-metadata', f"title={cfg['file']}", mp3,
            ], check=True)
            print('ok', cfg['file'], round(os.path.getsize(mp3) / 1024), 'KB', flush=True)


if __name__ == '__main__':
    main()
