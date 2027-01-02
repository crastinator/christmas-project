"""Draw the original handwritten lettering for the post office (no base font).
Run from the repo root: uv run --with fonttools --with skia-pathops --with brotli art/fonts/letter.py
"""

from pathlib import Path
from unicodedata import normalize

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

# Pen centre lines, in hundredths of an em. Baseline 66, small letters start around 30.
letters = {
    'a': (44, 'M31 38Q25 23 10 43Q-3 65 10 65Q22 63 32 34Q30 66 40 61'),
    'b': (42, 'M11 5Q4 32 6 65Q18 19 31 33Q43 48 14 63'),
    'c': (35, 'M29 36Q24 22 10 42Q-3 66 13 65Q22 64 32 55'),
    'd': (46, 'M33 36Q23 24 11 41Q-4 66 12 65Q34 55 35 4Q29 50 38 63'),
    'e': (37, 'M6 52Q34 45 27 33Q19 24 9 42Q-6 79 34 57'),
    'f': (32, 'M28 11Q12 -13 10 39L9 84M1 38L27 35'),
    'g': (42, 'M32 36Q19 26 9 44Q-3 70 15 62Q25 57 33 32Q39 92 19 92Q8 91 7 82'),
    'h': (45, 'M10 5Q3 45 6 65Q21 27 30 33Q34 36 33 51Q32 67 41 61'),
    'i': (19, 'M8 32Q4 59 12 63M8 16L9 14'),
    'j': (23, 'M14 30Q19 98 0 89L-4 84M12 15L13 13'),
    'k': (41, 'M9 5Q4 42 7 65M33 31L8 51Q16 49 37 64'),
    'l': (21, 'M11 5Q1 65 15 63'),
    'm': (62, 'M6 31L7 65Q25 9 26 48L26 62Q46 8 50 48Q50 63 57 62'),
    'n': (45, 'M6 32L7 64Q33 5 33 51Q33 65 40 62'),
    'o': (40, 'M27 33Q11 25 6 51Q4 72 22 63Q41 52 27 33L21 30'),
    'p': (43, 'M6 33Q5 56 10 88M8 53Q25 18 35 37Q41 54 12 63'),
    'q': (43, 'M32 34Q20 26 9 43Q0 66 12 64Q25 61 33 32L36 89'),
    'r': (33, 'M6 33L7 64Q12 30 29 32'),
    's': (34, 'M27 35Q22 26 11 36Q3 43 20 50Q39 60 14 65Q8 66 4 61'),
    't': (32, 'M13 13Q3 79 28 59M2 32L27 30'),
    'u': (44, 'M6 32Q2 97 31 31Q30 67 40 61'),
    'v': (39, 'M5 32L15 65Q29 53 33 30'),
    'w': (56, 'M5 32Q12 94 26 35Q33 94 51 31'),
    'x': (39, 'M6 31L34 65M33 31L5 65'),
    'y': (41, 'M5 31Q3 96 32 32Q40 108 6 86'),
    'z': (38, 'M5 35Q12 31 31 32L6 64L34 62'),
    'A': (54, 'M4 65Q13 37 28 8Q33 5 47 65M6 47L45 42'),
    'B': (52, 'M11 13L9 64M4 17Q39 -3 42 15Q45 28 15 36Q58 27 43 51Q34 64 9 64'),
    'C': (49, 'M43 18Q38 0 21 15Q-2 38 10 61Q18 72 43 53'),
    'D': (55, 'M9 12L9 64M3 13Q56 -5 46 36Q41 59 9 64'),
    'E': (46, 'M40 9L10 12L7 65L40 61M7 39L32 35'),
    'F': (44, 'M40 10L8 12L8 65M7 38L34 34'),
    'G': (55, 'M44 16Q38 2 21 15Q-5 41 12 62Q28 74 47 36L29 39M46 37L47 63'),
    'H': (55, 'M9 12L8 65M45 8L44 65M5 40L49 34'),
    'I': (33, 'M5 13L28 10M16 12L15 63M5 65L28 62'),
    'J': (41, 'M30 9Q41 87 5 58M12 12L39 9'),
    'K': (51, 'M8 10L8 65M43 9L10 43L46 64'),
    'L': (42, 'M10 8L8 65L38 61'),
    'M': (66, 'M5 65L11 10L30 53L51 8L60 65'),
    'N': (55, 'M7 65L9 10L44 64L47 8'),
    'O': (56, 'M37 11Q11 4 6 43Q6 76 32 62Q56 45 45 18Q41 10 30 10'),
    'P': (49, 'M9 12L9 64M3 16Q41 -3 42 18Q44 37 10 41'),
    'Q': (58, 'M37 11Q11 4 6 43Q6 76 32 62Q56 45 45 18Q41 10 30 10M30 47L54 72'),
    'R': (53, 'M9 12L9 65M4 15Q41 -3 43 18Q43 36 11 39L47 64'),
    'S': (48, 'M39 17Q36 1 16 15Q-1 27 26 37Q52 49 33 61Q14 71 4 58'),
    'T': (53, 'M2 14L50 9M24 13L24 65'),
    'U': (54, 'M9 12Q-1 69 21 65Q45 60 45 9'),
    'V': (51, 'M5 10L22 65Q39 36 47 9'),
    'W': (71, 'M5 10L17 65L34 20L47 63L66 8'),
    'X': (50, 'M6 10L44 64M43 10L5 65'),
    'Y': (50, 'M4 11L24 40L45 9M24 40L23 65'),
    'Z': (49, 'M4 13L43 10L6 65L46 61'),
    '0': (44, 'M25 14Q6 13 6 49Q8 77 28 60Q47 27 26 14'),
    '1': (31, 'M3 28L19 15L20 65'),
    '2': (42, 'M5 28Q17 5 30 17Q43 31 5 64L37 62'),
    '3': (41, 'M5 21Q37 5 31 25L14 38Q39 31 33 52Q26 70 5 61'),
    '4': (44, 'M19 13L4 48L40 45M30 24L30 65'),
    '5': (41, 'M35 14L10 15L7 39Q32 26 34 45Q35 67 6 64'),
    '6': (43, 'M33 15Q7 24 7 51Q8 74 30 60Q46 30 9 43'),
    '7': (40, 'M4 16L36 14L14 65M12 40L33 38'),
    '8': (44, 'M26 39Q49 15 23 14Q-2 21 26 39Q50 57 22 65Q-10 63 22 37'),
    '9': (42, 'M31 31Q16 56 7 34Q6 9 27 16Q45 24 17 65'),
    '/': (31, 'M28 10L3 74'), '.': (18, 'M8 64L9 62'), ',': (18, 'M10 62L6 73'),
    '·': (22, 'M11 42L11 41'), '!': (20, 'M9 10L8 47M9 63L9 64'),
    '?': (41, 'M4 23Q17 5 30 15Q42 29 19 40L18 47M18 62L18 64'),
    ':': (20, 'M9 35L9 36M9 63L9 64'), '-': (33, 'M6 45L27 43'), '–': (54, 'M6 45L48 43'),
    ' ': (25, ''),
}
for char in 'ąčęėįšųūžĄČĘĖĮŠŲŪŽ':
    base, mark = normalize('NFD', char)
    width, line = letters[base]
    x, y = width // 2, -3 if char.isupper() else 17
    accent = {
        '\u030c': f'M{x-9} {y-6}l9 8 10 -10',
        '\u0307': f'M{x} {y-3}v2',
        '\u0304': f'M{x-10} {y}l21 -2',
        '\u0328': f'M{width-7} 64q-18 25 1 17',
    }[mark]
    letters[char] = width, line + accent

font = FontBuilder(1000, isTTF=True)
glyphs = {'.notdef': TTGlyphPen(None).glyph()}
metrics = {'.notdef': (480, 0)}
cmap = {}
for char, (width, line) in letters.items():
    pen = TTGlyphPen(None)
    name = f'uni{ord(char):04X}'
    cmap[ord(char)] = name
    if line:
        path = pathops.Path()
        parse_path(line, path.getPen())
        path.stroke(8.35, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 2)
        path.convertConicsToQuads(0.1)
        path.simplify()
        path.draw(TransformPen(pen, (10, 0, -2.35, -10, 162, 660)))
    glyph = pen.glyph()
    glyphs[name] = glyph
    metrics[name] = (width * 10 + 16, min((p[0] for p in glyph.coordinates), default=0))
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap(cmap)
font.setupGlyf(glyphs)
font.setupHorizontalMetrics(metrics)
font.setupHorizontalHeader(ascent=840, descent=-320)
font.setupNameTable({'familyName': 'Siaures Pastas', 'styleName': 'Bold', 'psName': 'SiauresPastas-Bold', 'licenseDescription': 'CC0-1.0'})
font.setupOS2(usWeightClass=700, sTypoAscender=840, sTypoDescender=-320, usWinAscent=840, usWinDescent=320)
font.setupPost()
font.font['head'].created = font.font['head'].modified = 3881520000
font.font.recalcTimestamp = False
font.font.flavor = 'woff2'
out = Path('public/fonts/letter.woff2')
out.parent.mkdir(exist_ok=True, parents=True)
font.save(out)
