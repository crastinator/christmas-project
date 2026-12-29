"""Five short original penguin cues in 600 ms slots, mono MP3."""
import math
import random
import struct
import subprocess
from pathlib import Path

RATE = 44100
SLOT = .6
LENGTH = [.55, .09, .5, .16, .5]

rng = random.Random('penguin')
out = bytearray()
for slot, length in enumerate(LENGTH):
    phase = low = band = 0
    for i in range(int(RATE * SLOT)):
        t = i / RATE
        noise = rng.uniform(-1, 1)
        low += .2 * (noise - low)
        band += .5 * (noise - low - band)
        k = min(1, t / length)
        envelope = math.sin(math.pi * k) ** .6 if k < 1 else 0
        if slot in (0, 4):
            # A honk is a buzzy reed; angry it falls and rattles, happy it chirps up in three.
            if slot == 0:
                pitch = 330 + 130 * math.sin(math.pi * k) - 90 * k
                gate = .72 + .28 * math.sin(math.tau * 34 * t)
            else:
                third = (k * 3) % 1
                pitch = 480 + 260 * third
                gate = math.sin(math.pi * third) ** .7
            phase += math.tau * pitch / RATE
            v = gate * (sum(math.sin(phase * n) / n for n in range(1, 7)) * .42 + .1 * band)
        elif slot == 1:
            v = 1.3 * low * math.exp(-28 * t) + .5 * math.sin(math.tau * 150 * t) * math.exp(-40 * t)
        elif slot == 2:
            v = .55 * band * (1 - .6 * k) + .5 * low
        else:
            v = (.8 * math.sin(math.tau * (900 - 2600 * t) * t) + .5 * band) * math.exp(-30 * t)
        out.extend(struct.pack('<h', int(28000 * envelope * max(-1, min(1, v)))))
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1',
                '-i', 'pipe:0', '-b:a', '96k',
                Path(__file__).resolve().parents[2] / 'public/audio/penguin.mp3'],
               input=out, check=True)
