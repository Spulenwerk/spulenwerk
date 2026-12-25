#!/usr/bin/env python3
"""Baut src/schrift.h: Barlow aus node_modules als geglättete Bildschirmschrift (VLW). Braucht fonttools, brotli, freetype-py.
Aufruf im Ordner station/: python3 werkzeug/schrift.py"""
import io, struct
from pathlib import Path
import freetype
from fontTools.ttLib import TTFont

QUELLE = Path('../node_modules/@fontsource')
ZEICHEN = sorted(set(range(0x20, 0x7F)) | set(range(0xA1, 0x100)) | {ord(c) for c in '–—„“”‚‘’…•€'})
SCHRIFTEN = {'ZAHL': ('barlow-condensed', 600, 46), 'GROSS': ('barlow-condensed', 600, 30), 'MITTEL': ('barlow-condensed', 600, 22), 'KLEIN': ('barlow', 500, 15), 'ENG': ('barlow-condensed', 500, 17)}

def vlw(name, gewicht, px):
    f = TTFont(QUELLE / name / 'files' / f'{name}-latin-{gewicht}-normal.woff2'); f.flavor = None
    puffer = io.BytesIO(); f.save(puffer); puffer.seek(0)
    face = freetype.Face(puffer); face.set_pixel_sizes(0, px)
    kopf, bilder, n = b'', b'', 0
    for u in ZEICHEN:
        if u != 0x20 and not face.get_char_index(u): continue
        face.load_char(chr(u), freetype.FT_LOAD_RENDER | freetype.FT_LOAD_TARGET_LIGHT)
        g, b = face.glyph, face.glyph.bitmap
        assert b.pitch == b.width
        kopf += struct.pack('>IIIIiiI', u, b.rows, b.width, round(g.linearHoriAdvance / 65536), g.bitmap_top, g.bitmap_left, 0)
        bilder += bytes(b.buffer); n += 1
    def hoehe(c): face.load_char(c, freetype.FT_LOAD_RENDER); return face.glyph.bitmap_top, face.glyph.bitmap.rows - face.glyph.bitmap_top
    return struct.pack('>IIIIII', n, 11, px, 0, hoehe('d')[0], hoehe('p')[1]) + kopf + bilder

aus = ['// Erzeugt von werkzeug/schrift.py. Barlow von Jeremy Tribby, SIL Open Font License 1.1.', '#pragma once', '#include <stdint.h>']
for k, v in SCHRIFTEN.items():
    d = vlw(*v); print(k, len(d))
    aus.append(f'static const uint8_t SCHRIFT_{k}[] __attribute__((aligned(4))) = {{' + ','.join(map(str, d)) + '};')
Path('src/schrift.h').write_text('\n'.join(aus) + '\n')
