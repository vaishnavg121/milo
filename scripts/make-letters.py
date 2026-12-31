"""Makes src/scene3d/letters.json: figures and letters of Milo's fonts as outlines, for thick 3D ones. python scripts/make-letters.py (needs fonttools, brotli)"""
import json
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FONTS = {'Fredoka': 'fredoka', 'Nunito': 'nunito', 'Quicksand': 'quicksand', 'Inter': 'inter', 'Source Serif 4': 'source-serif-4', 'Lora': 'lora'}
LETTERS = '0123456789.,%+-−×€$£¥/: abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ°²³'
out = {}
for name, folder in FONTS.items():
    package = f'node_modules/@fontsource-variable/{folder}/files/{folder}-latin-wght-normal.woff2'
    font = TTFont(package)
    axis = {a.axisTag: a for a in font['fvar'].axes}
    font = instantiateVariableFont(font, {t: (min(a.maxValue, 750) if t == 'wght' else a.defaultValue) for t, a in axis.items()})
    glyphs, chars, k = font.getGlyphSet(), font.getBestCmap(), 1000 / font['head'].unitsPerEm
    out[name] = {}
    for ch in LETTERS:
        if ord(ch) not in chars:
            continue
        glyph = glyphs[chars[ord(ch)]]
        pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
        glyph.draw(TransformPen(pen, (k, 0, 0, k, 0, 0)))
        out[name][ch] = [round(glyph.width * k / 1000, 3), pen.getCommands()]
json.dump(out, open('src/scene3d/letters.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print({n: len(g) for n, g in out.items()})
