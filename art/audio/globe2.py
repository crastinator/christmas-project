"""Build the sounds of globe 2, „Užšalę ežerai“ (Python 3 + ffmpeg).

Original synthesis, CC0: a slow celesta theme over a cold drone, a skate's swish on the ice, a
weak hit on an ice block („tuk“), a block bursting, a melody note per line of the star pattern,
a gust of wind and the letter caught.
"""

from math import exp, pi, sin
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room import OUT, RATE, buffer, noise, save, tone  # noqa: E402
from globe1 import bell, midi  # noqa: E402


def celesta(dst, when, hz, gain, length=1.8):
    """A celesta note: a bright, quickly fading bell with a soft hammer."""
    for ratio, g, d in [(1, 1, 0.55), (2, 0.4, 0.3), (3.98, 0.12, 0.12), (0.5, 0.15, 0.8)]:
        tone(dst, when, hz * ratio, gain * g, d, length)
    noise(dst, when, 0.02, int(hz), (2000, 7000), lambda t: gain * 0.2 * exp(-t / 0.004))


def lakes_theme():
    """A 28 s loop in E minor, slow 3/4: celesta melody, low pad, rare glassy chimes."""
    beat = 0.7
    bars = 13
    # mix() wraps around the buffer, so notes ringing past the end fade in at the start: a seamless loop.
    piece = buffer(bars * 3 * beat)
    # Melody (beat, midi) – original tune.
    melody = [
        (0, 76), (1, 79), (2, 83), (3, 81), (5, 79), (6, 78), (7, 79), (8, 76),
        (9, 74), (10, 76), (11, 78), (12, 71), (15, 76), (16, 79), (17, 84), (18, 83),
        (20, 81), (21, 79), (22, 78), (23, 76), (24, 78), (25, 79), (27, 71), (28, 72),
        (29, 74), (30, 76), (33, 83), (34, 81), (35, 79), (36, 78), (37, 76),
    ]
    for b, note in melody:
        celesta(piece, b * beat, midi(note), 0.2)
    # Pads: Em, C, G, D, Em, Am, B, Em, C, G, Am, B, Em.
    roots = [52, 48, 55, 50, 52, 45, 47, 52, 48, 55, 45, 47, 52]
    for bar, root in enumerate(roots):
        t = bar * 3 * beat
        minor = root in (52, 45)
        for k, iv in enumerate((0, 3 if minor else 4, 7)):
            tone(piece, t + 0.03 * k, midi(root + iv), 0.04, 1.6, 2.6)
        tone(piece, t, midi(root - 12), 0.12, 1.4, 2.2)
    # Glassy chimes, like ice settling far away.
    rng = Random(22)
    for k in range(9):
        when = rng.uniform(0, bars * 3 * beat)
        bell(piece, when, midi(rng.choice([88, 91, 95, 100])), 0.04, decay=0.6, length=1.6)
    # A faint wind under it all.
    noise(piece, 0, len(piece) / RATE - 0.01, 404, (300, 1200),
          lambda t: 0.06 * (0.6 + 0.4 * sin(2 * pi * t / 9)))
    return piece


def effects():
    # A skate's swish: filtered noise sweeping up, then down.
    slide = buffer(0.6)
    noise(slide, 0, 0.55, 31, (1800, 7500), lambda t: 0.45 * sin(pi * t / 0.55) ** 2)
    yield 'ice-slide', slide

    # „Tuk“: a dull knock on thick ice with a tiny ring.
    tuk = buffer(0.5)
    tone(tuk, 0, 180, 0.6, 0.05, 0.3, glide=-200)
    noise(tuk, 0, 0.08, 32, (200, 2500), lambda t: 0.6 * exp(-t / 0.015))
    tone(tuk, 0.005, 2300, 0.08, 0.06, 0.25)
    yield 'ice-crack', tuk

    # The block bursts: a sharp crack, many tinkling shards, a low thud.
    burst = buffer(1.5)
    noise(burst, 0, 0.18, 33, (800, 9000), lambda t: 0.9 * exp(-t / 0.03))
    tone(burst, 0, 90, 0.5, 0.12, 0.5, glide=-60)
    rng = Random(34)
    for k in range(18):
        when = 0.04 + rng.random() ** 1.5 * 0.9
        tone(burst, when, rng.uniform(2500, 6500), rng.uniform(0.04, 0.12), 0.06, 0.25)
    yield 'ice-break', burst

    # Trukdis #11: a spruce shoots its needles – a hiss of air, then thin icy pings flying apart.
    volley = buffer(0.8)
    noise(volley, 0, 0.28, 38, (2200, 9500), lambda t: 0.85 * exp(-t / 0.06))
    tone(volley, 0, 240, 0.4, 0.06, 0.25, glide=-300)
    for k in range(8):
        tone(volley, 0.01 + k * 0.022, 3100 + (k * 5 % 8) * 420, 0.1, 0.09, 0.4, glide=-900)
    yield 'ice-volley', volley

    # One note per line of the star: rising through the E minor pentatonic.
    for k, note in enumerate([76, 79, 81, 83, 88]):
        b = buffer(1.6)
        celesta(b, 0, midi(note), 0.32, length=1.5)
        yield f'star-{k}', b

    # A shake melts a line: the note bends down.
    melt = buffer(0.9)
    tone(melt, 0, midi(83), 0.25, 0.3, 0.8, glide=-500)
    noise(melt, 0, 0.6, 35, (1500, 5000), lambda t: 0.15 * sin(pi * t / 0.6))
    yield 'star-melt', melt

    # A gust of wind: band noise swelling and falling, with a whistle.
    gust = buffer(1.8)
    noise(gust, 0, 1.75, 36, (250, 2200), lambda t: 0.55 * sin(pi * t / 1.75) ** 2)
    tone(gust, 0.3, 900, 0.03, 0.8, 1.2, glide=180)
    yield 'wind', gust

    # The letter caught: a paper rustle, then a warm two-note chime.
    caught = buffer(1.4)
    noise(caught, 0, 0.25, 37, (1500, 6000), lambda t: 0.5 * sin(pi * t / 0.25))
    celesta(caught, 0.18, midi(79), 0.25)
    celesta(caught, 0.32, midi(84), 0.25)
    yield 'letter', caught


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    save('lakes-theme', lakes_theme())
    for name, effect in effects():
        save(name, effect)
