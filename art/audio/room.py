"""Build the original room Foley and music-box loop (Python 3 + ffmpeg)."""

from array import array
from math import exp, pi, sin, tanh
from pathlib import Path
from random import Random
import subprocess
import sys


RATE = 24000
TAU = 2 * pi
OUT = Path(__file__).resolve().parents[2] / "public" / "audio"


def buffer(seconds):
    return [0.0] * round(RATE * seconds)


def mix(dst, when, length, signal):
    start = round(when * RATE)
    for i in range(round(length * RATE)):
        dst[(start + i) % len(dst)] += signal(i / RATE)


def tone(dst, when, hz, gain, decay, length, glide=0):
    mix(dst, when, length, lambda t: gain * min(t / 0.003, 1) * exp(-t / decay)
        * sin(TAU * (hz * t + glide * t * t / 2)))


def noise(dst, when, length, seed, band, gain):
    rng = Random(seed)
    low = high = 0
    low_pass, high_pass = (1 - exp(-TAU * hz / RATE) for hz in band)

    def sample(t):
        nonlocal low, high
        white = rng.uniform(-1, 1)
        low += (white - low) * high_pass
        high += (low - high) * low_pass
        return (low - high) * gain(t)

    mix(dst, when, length, sample)


def wood_crackle(dst, when, weight, length, seed, cutoff, hz):
    noise(dst, when, length, seed, (240, cutoff),
          lambda t: weight * min(1, t / 0.001) * exp(-t / (length / 5)))
    tone(dst, when, hz, weight * 0.33, length / 7, length)


def music_box():
    step = 0.49
    melody = [
        (0, 76), (1, 79), (2, 81), (4, 79), (6, 74), (8, 76), (10, 72),
        (14, 69), (16, 74), (17, 76), (18, 79), (20, 77), (22, 76), (24, 74),
        (27, 71), (30, 67), (32, 72), (33, 76), (34, 79), (36, 84), (38, 81),
        (40, 79), (42, 76), (44, 74), (48, 77), (50, 76), (52, 74), (54, 71),
        (56, 72),
    ]
    piece = buffer(64 * step)
    for beat, note in melody + [(0, 60), (8, 57), (16, 53), (24, 55), (32, 60),
                                 (40, 57), (48, 53), (54, 55), (56, 60)]:
        hz = 440 * 2 ** ((note - 69) / 12)
        when = beat * step + (0.008 if note >= 67 else 0)
        volume = 0.51 if note >= 67 else 0.23
        for ratio, gain, decay in [(1, 1, 0.52), (2.01, 0.28, 0.16), (4.11, 0.11, 0.065)]:
            tone(piece, when, hz * ratio, volume * gain, decay, 2.8)
    return piece


def effects():
    grinch = buffer(0.91)
    for hz in [154, 164, 222]:
        tone(grinch, 0.06, hz, 0.36, 0.21, 0.79, glide=-39)
    noise(grinch, 0.09, 0.71, 3, (440, 3100), lambda t: 0.72 * sin(pi * t / 0.71) ** 2)
    yield 'grinch-sting', grinch

    wind = buffer(1.13)
    noise(wind, 0, 0.73, 91, (280, 2600), lambda t: 0.96 * sin(pi * t / 0.73) ** 2)
    for when, hz in [(0.19, 587), (0.24, 880), (0.30, 1175)]:
        tone(wind, when, hz, 0.54, 0.17, 0.78)
        tone(wind, when, hz * 2.017, 0.14, 0.047, 0.27)
    yield 'globe-enter', wind

    curtain = buffer(0.65)
    noise(curtain, 0, 0.65, 24, (180, 2400),
          lambda t: 3 * sin(pi * t / 0.65) ** 2 * (0.73 + 0.27 * sin(TAU * 10 * t)))
    tone(curtain, 0.50, 122, 0.20, 0.023, 0.14)
    yield 'curtains', curtain

    push = buffer(0.36)
    for when, hz, gain in [(0, 170, 0.72), (0.034, 466, 0.47), (0.107, 772, 0.23)]:
        tone(push, when, hz, gain, 0.041, 0.24)
        noise(push, when, 0.039, round(hz), (350, 4250), lambda t: gain * exp(-t / 0.009))
    yield 'clock-push', push

    tick = buffer(0.09)
    tone(tick, 0, 480, 0.45, 0.008, 0.067)
    noise(tick, 0, 0.084, 35, (750, 4200), lambda t: 1.31 * exp(-t / 0.010))
    yield 'tick', tick

    ignition = buffer(0.60)
    for i, (when, weight, length, cutoff, hz) in enumerate([
        (0.014, 0.48, 0.055, 2850, 170),
        (0.072, 0.67, 0.048, 4300, 220),
        (0.149, 0.31, 0.031, 2500, 320),
        (0.214, 0.56, 0.068, 3600, 110),
        (0.324, 0.28, 0.037, 2400, 280),
    ]):
        wood_crackle(ignition, when, weight, length, i + 362, cutoff, hz)
    yield 'fire-ignite', ignition

    embers = buffer(0.40)
    wood_crackle(embers, 0.016, 0.38, 0.072, 873, 2050, 143)
    wood_crackle(embers, 0.108, 0.21, 0.038, 874, 1350, 252)
    yield 'fire-embers', embers


def save(name, samples):
    pcm = array('h', (round(29000 * tanh(value)) for value in samples))
    if sys.byteorder != 'little':
        pcm.byteswap()
    subprocess.run([
        'ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1',
        '-i', 'pipe:0', '-c:a', 'libmp3lame', '-q:a', '5', str(OUT / f'{name}.mp3'),
    ], input=pcm.tobytes(), check=True)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    save('music-box', music_box())
    for name, effect in effects():
        save(name, effect)
