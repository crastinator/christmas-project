"""
Build the memories' own sounds: the music box and the foley; and the finale's, with the tune
played to its end at last (Python 3 + ffmpeg).
"""

from math import exp, pi, sin
from pathlib import Path
from random import Random
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from globe1 import jingle, midi  # noqa: E402
from room import TAU, buffer, mix, noise, save, tone, wood_crackle  # noqa: E402


def memory_box():
    """
    The opening of the room's tune at about half speed. It starts at 9.8 s of the cutscene and the
    child's hand starts down at 15.4 s (src/cutscene/memoryForest.ts): the next note never comes.
    """
    step = 0.8
    piece = buffer(8.4)
    for beat, note in [(0, 76), (1, 79), (2, 81), (4, 79), (6, 74), (0, 60), (4, 57)]:
        hz = 440 * 2 ** ((note - 69) / 12)
        volume = 0.46 if note >= 67 else 0.2
        # An old comb: each tooth a little off, the overtones worn dull.
        for ratio, gain, decay in [(1, 1, 0.8), (1.004, 0.4, 0.7), (2.01, 0.2, 0.2), (4.11, 0.06, 0.06)]:
            tone(piece, beat * step, hz * ratio, volume * gain, decay, 3.4)
    return piece


def lakes_sounds():
    """
    Memory II (src/cutscene/memoryLakes.ts). The tune goes on from the note memory I broke off
    before; it starts at 9.8 s, and from 12.5 s the wind carries it off with the letter.
    """
    step = 0.8
    piece = buffer(8.6)
    for beat, note in [(0, 76), (2, 72), (6, 69), (8, 74), (9, 76), (0, 57), (4, 53)]:
        when = beat * step
        away = max(0, when - 2.7) / 5
        hz = 440 * 2 ** ((note - 69) / 12)
        volume = (0.46 if note >= 67 else 0.2) * (1 - 0.8 * away)
        for ratio, gain, decay in [(1, 1, 0.8), (1.004, 0.4, 0.7), (2.01, 0.2 * (1 - away), 0.2),
                                   (4.11, 0.06 * (1 - away), 0.06)]:
            tone(piece, when, hz * ratio, volume * gain, decay, min(3.4, 8.5 - when))
    yield 'memory-box-2', piece

    # Short strokes of a pen, a breath between words.
    quill = buffer(2.0)
    when = 0.02
    for i, length in enumerate([0.12, 0.09, 0.16, 0.08, 0.0, 0.14, 0.1, 0.18, 0.0, 0.09, 0.15, 0.11]):
        if length:
            noise(quill, when, length, 510 + i, (2300, 5200),
                  lambda t, n=length: 0.85 * sin(pi * t / n) ** 0.7)
        when += length + (0.045 if length else 0.13)
    yield 'quill', quill

    # A wooden drawer on dry runners; shut, it ends with a knock.
    for name, seconds, seed in [('drawer-open', 1.25, 610), ('drawer-shut', 0.95, 640)]:
        drawer = buffer(seconds + 0.25)
        noise(drawer, 0, seconds, seed, (160, 900),
              lambda t, n=seconds: 1.5 * sin(pi * t / n) ** 0.8 * (0.75 + 0.25 * sin(TAU * 13 * t)))
        for k in range(5):
            wood_crackle(drawer, 0.12 + k * seconds / 6, 0.16, 0.05, seed + k, 1500, 180 + 23 * k)
        if name == 'drawer-shut':
            wood_crackle(drawer, seconds - 0.08, 0.7, 0.09, seed + 9, 1300, 118)
        yield name, drawer


def memory_study():
    """
    Memory III: the same tune a fourth lower and in the minor, slower still. It starts as Santa
    takes the letter and is cut off by the drawer (src/cutscene/memoryBridges.ts, 11.1 s later),
    so it is written past that point.
    """
    step = 1.02
    piece = buffer(16)
    melody = [(0, 69), (1, 72), (2, 74), (4, 72), (6, 67), (8, 68), (9, 65), (10.4, 62)]
    for beat, note in melody + [(0, 53), (4, 50), (8, 46)]:
        hz = 440 * 2 ** ((note - 69) / 12)
        volume = 0.44 if note >= 62 else 0.24
        for ratio, gain, decay in [(1, 1, 1.0), (1.004, 0.45, 0.9), (2.01, 0.14, 0.22), (4.11, 0.03, 0.06)]:
            tone(piece, beat * step, hz * ratio, volume * gain, decay, 4)
    return piece


def sleigh_bells(piece, start, length, gain, seed):
    """Harness bells at a trot, two shakes a stride; `gain` is a function of 0..1 through them."""
    for i in range(int(length / 0.19)):
        level = gain(i * 0.19 / length) * (1 if i % 2 == 0 else 0.6)
        jingle(piece, start + i * 0.19, seed + i, 0.5 * level)
        # The bells' own note under the jingle.
        tone(piece, start + i * 0.19, 2093 * (1 + 0.003 * (i % 3)), 0.07 * level, 0.12, 0.4)


def strike(piece, when, gain):
    """A tall clock's bell: a hum below, a bright edge that goes first."""
    for ratio, level, decay in [(0.5, 0.35, 1.5), (1, 0.6, 1.1), (1.19, 0.26, 0.8), (1.5, 0.16, 0.6),
                                (2, 0.3, 0.45), (2.74, 0.12, 0.2), (4.07, 0.06, 0.08)]:
        tone(piece, when, 261.6 * ratio, gain * level, decay, 3.4)
    noise(piece, when, 0.03, round(when * 1000), (700, 3600), lambda t: 0.3 * gain * exp(-t / 0.006))


def finale():
    """The finale's own sounds (src/cutscene/finale.ts)."""
    past = buffer(5.0)
    sleigh_bells(past, 0, 4.6, lambda k: sin(pi * k) ** 1.5, 401)
    yield 'sleigh-past', past

    lands = buffer(6.4)
    sleigh_bells(lands, 0, 4.9, lambda k: 0.15 + 0.85 * k ** 1.4, 450)
    # The runners on the snow, and the bells coming to rest.
    noise(lands, 4.0, 1.3, 403, (200, 2600), lambda t: 0.7 * sin(pi * t / 1.3) ** 2)
    sleigh_bells(lands, 5.0, 0.8, lambda k: 0.5 * (1 - k), 480)
    yield 'sleigh-lands', lands

    star = buffer(5.0)
    # The shattering turned about: the splinters gather first, then the chord, and no thump.
    rng = Random(1224)
    for i, note in enumerate([48, 60, 67, 72, 76, 79, 84, 88]):
        hz = midi(note)
        when = 0.02 + 0.028 * i
        for ratio, level, decay in [(1, 0.24, 1.5), (1.003, 0.12, 1.4), (2.01, 0.08, 0.5), (4.1, 0.03, 0.12)]:
            tone(star, when, hz * ratio, level, decay, 4.6)
    for _ in range(30):
        tone(star, 0.05 + rng.random() * 1.6, rng.choice([1047, 1319, 1568, 2093, 2637, 3136]),
             0.045, rng.uniform(0.1, 0.4), 1.2)
    yield 'star-whole', star

    # Twelve, the first ones in the study; on the mountain they are far below, and fade.
    midnight = buffer(16.4)
    for k in range(12):
        strike(midnight, k * 1.15, 0.85 if k < 4 else max(0.1, 0.42 - 0.05 * (k - 4)))
    yield 'midnight', midnight

    yield 'memory-tune', memory_tune()


def memory_tune():
    """
    The tune the child never heard the end of. The same five notes, then the ones that were missing,
    with a second voice, a bass and a soft bowed chord joining one after another; the last note falls
    as the camera leaves the table.
    """
    step = 0.62
    piece = buffer(19.8)
    melody = [(0, 76), (1, 79), (2, 81), (4, 79), (6, 74), (8, 76), (10, 72), (12, 74), (13, 76),
              (14, 77), (16, 76), (18, 74), (20, 71), (22, 74), (24, 72)]
    second = [(8, 67), (10, 64), (12, 65), (14, 69), (16, 67), (18, 65), (20, 62), (22, 65), (24, 64), (24, 67)]
    bass = [(0, 60), (4, 57), (8, 60), (12, 53), (16, 55), (20, 55), (24, 48), (24, 60)]
    slow = lambda beat: beat * step + max(0, beat - 18) * 0.09  # noqa: E731
    for notes, volume, sustain in [(melody, 0.42, 1.0), (second, 0.2, 0.9), (bass, 0.22, 1.2)]:
        for beat, note in notes:
            last = 1.9 if beat == 24 else 1
            for ratio, level, decay in [(1, 1, 0.75), (1.003, 0.35, 0.7), (2.01, 0.24, 0.24), (4.11, 0.07, 0.07)]:
                tone(piece, slow(beat), midi(note) * ratio, volume * level, decay * sustain * last, 3.6)
    for beat, length, chord in [(8, 4, (48, 55, 64)), (12, 4, (53, 57, 65)), (16, 4, (48, 55, 64)),
                                (20, 4, (55, 59, 65)), (24, 5, (48, 55, 64, 67))]:
        span = slow(beat + length) - slow(beat) + 0.7
        for note in chord:
            hz = midi(note)
            mix(piece, slow(beat), span, lambda t, hz=hz, span=span: 0.055 * sin(pi * t / span) ** 0.8
                * (sin(TAU * hz * t) + 0.35 * sin(TAU * hz * 2.003 * t) + 0.5 * sin(TAU * hz * 1.004 * t)))
    return piece


if __name__ == '__main__':
    save('memory-box', memory_box())
    for sounds in (lakes_sounds(), finale()):
        for name, sound in sounds:
            save(name, sound)
    save('memory-study', memory_study())
