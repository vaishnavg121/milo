"""Makes resources/captions.ttf: the bold Nunito (OFL) in a form that FFmpeg can read, for captions on the user's own videos.
Run with fontTools and brotli: python scripts/make-caption-font.py"""
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

NAME = 'Milo Captions'
font = instantiateVariableFont(TTFont('build/fonts/nunito/nunito-latin-wght-normal.woff2'), {'wght': 800})
font.flavor = None
for r in list(font['name'].names):
    if r.nameID in (1, 4, 16):
        font['name'].setName(NAME, r.nameID, r.platformID, r.platEncID, r.langID)
    elif r.nameID in (2, 17):
        font['name'].setName('Regular', r.nameID, r.platformID, r.platEncID, r.langID)
    elif r.nameID == 6:
        font['name'].setName('MiloCaptions', 6, r.platformID, r.platEncID, r.langID)
for n in (1, 4):
    font['name'].setName(NAME, n, 3, 1, 0x409)
font['OS/2'].usWeightClass = 400
font['OS/2'].fsSelection = 0x40
font['head'].macStyle = 0
font.save('resources/captions.ttf')
