"""Five short original dog cues in 500 ms slots, mono MP3."""
import math
import random
import struct
import subprocess
from pathlib import Path

rate = 44100
rng = random.Random("dog")
out = bytearray()
for slot in range(5):
    phase = low = 0
    for i in range(rate // 2):
        t = i / rate
        noise = rng.uniform(-1, 1)
        low += .24 * (noise - low)
        envelope = math.sin(math.pi * min(1, t / [.32, .25, .17, .30, .42][slot])) ** 2
        if slot == 0:
            phase += math.tau * (230 + 210 * math.exp(-((t-.1)/.065)**2)) / rate
            v = .48*math.sin(phase) + .28*math.sin(phase*2) + .17*math.sin(phase*3) + .14*low
        elif slot == 1:
            v = low * (1 + math.cos(t*50))
        elif slot == 2:
            v = low + .3*math.sin(math.tau*112*t)
        elif slot == 3:
            v = (.5*math.sin(math.tau*1760*t) + .35*math.sin(math.tau*2390*t))*math.exp(-9*t)
        else:
            phase += math.tau*(165+38*math.sin(13*t))/rate
            v = (.46*math.sin(phase)+.68*low)*(.7+.3*math.sin(t*35))
        out.extend(struct.pack('<h', int(30000*envelope*max(-1,min(1,v)))))
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','s16le','-ar',str(rate),'-ac','1',
                '-i','pipe:0','-b:a','96k',Path(__file__).resolve().parents[2]/'public/audio/dog.mp3'],
               input=out, check=True)
