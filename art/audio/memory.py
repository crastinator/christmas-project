"""Build the memories' own sounds: the music box and the foley (Python 3 + ffmpeg)."""

from math import pi, sin
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room import TAU, buffer, noise, save, tone, wood_crackle  # noqa: E402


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


if __name__ == '__main__':
    save('memory-box', memory_box())
    for name, sound in lakes_sounds():
        save(name, sound)
    save('memory-study', memory_study())
