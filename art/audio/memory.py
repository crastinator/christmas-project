"""Build memory I's music box: the study's tune, slow and thin, breaking off (Python 3 + ffmpeg)."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from room import buffer, save, tone  # noqa: E402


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


if __name__ == '__main__':
    save('memory-box', memory_box())
