"""Build the prologue's own sounds: the star bursting and its shards flying (Python 3 + ffmpeg).

Reuses the room script's synth helpers, so the prologue sounds like the rest of the study.
"""

from math import exp, pi, sin
from random import Random
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room import OUT, buffer, noise, save, tone  # noqa: E402


def star_shatter():
    """A glassy crack, a low thump under it, and a rain of bright splinters dying away."""
    burst = buffer(2.6)
    # The thump: the light going out.
    tone(burst, 0, 58, 0.9, 0.42, 1.6, glide=-18)
    tone(burst, 0, 87, 0.45, 0.25, 1.0, glide=-30)
    # The crack: a short bright noise burst.
    noise(burst, 0, 0.32, 7, (1800, 9000), lambda t: 1.4 * exp(-t / 0.05))
    noise(burst, 0.01, 0.9, 8, (600, 5200), lambda t: 0.5 * exp(-t / 0.22))
    # Splinters: high, inharmonic pings scattered over the next second and a half.
    rng = Random(1223)
    for _ in range(46):
        when = 0.03 + rng.random() ** 1.6 * 1.5
        hz = rng.uniform(2300, 6200)
        gain = 0.22 * exp(-when / 0.7) + 0.04
        tone(burst, when, hz, gain, rng.uniform(0.03, 0.12), 0.35)
        tone(burst, when, hz * 2.76, gain * 0.35, 0.02, 0.15)
    return burst


def shards_fly():
    """The shards coming in through the window: a rising shimmer over a soft whoosh."""
    # The last note starts by ~3.19 s and rings for 0.7 s; a shorter buffer would wrap it.
    fly = buffer(4.0)
    noise(fly, 0, 3.4, 41, (700, 6400), lambda t: 0.55 * sin(pi * t / 3.4) ** 2)
    rng = Random(4112)
    # A glittering arpeggio that climbs as they come close, in the music box's key.
    notes = [76, 79, 83, 84, 88, 91, 95, 96]
    for i in range(28):
        when = 0.2 + i * 0.11 + rng.uniform(-0.02, 0.02)
        note = notes[min(len(notes) - 1, i // 4 + rng.randint(0, 2))]
        hz = 440 * 2 ** ((note - 69) / 12)
        gain = 0.16 * sin(pi * min(1, when / 3.3))
        tone(fly, when, hz, gain, 0.18, 0.7)
        tone(fly, when, hz * 2.01, gain * 0.3, 0.06, 0.3)
    return fly


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    save('star-shatter', star_shatter())
    save('shards-fly', shards_fly())
