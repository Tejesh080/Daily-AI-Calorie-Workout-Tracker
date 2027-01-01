#!/usr/bin/env python3
"""Cuts the app's typeface down to what the app uses (src/fonts/). Only needed when the typeface changes.

  pip install fonttools brotli
  npm pack @fontsource-variable/mona-sans@6.0.2   (then unpack it)
  python3 scripts/build_fonts.py <mona-sans folder>

One typeface, Mona Sans, for every word and every number:

- text.woff2: the letters of the Latin alphabets, figures and marks. Its weights go from 540 to 700 and its widths from 104
  to 112. Words are set at 104; titles, big numbers and buttons are a little wider (the family Figures in src/styles.css is
  the same file).
- rupee.woff2 and micro.woff2: one letter each, the rupee sign and the µ of µg, which the free package keeps in other files.
  Without them every phone would put its own in front of a price and a vitamin.

It is under the SIL Open Font Licence, which allows this and asks for two things: the licence goes along (public/licences.html),
and a changed copy may not carry the reserved name "Mona". So the copies are called Cals Text inside the files.
"""
import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

OUT = Path(__file__).resolve().parent.parent / 'src' / 'fonts'
AXES = {'wdth': (104, 104, 112), 'wght': (540, 600, 700)}
NAME = 'Cals Text'
MICRO, MU = 0xB5, 0x3BC


def rename(font: TTFont) -> None:
    table = font['name']
    for rec in list(table.names):
        if rec.nameID in (1, 3, 4, 16):
            table.setName(NAME, rec.nameID, rec.platformID, rec.platEncID, rec.langID)
        elif rec.nameID in (6, 25):
            table.setName(NAME.replace(' ', ''), rec.nameID, rec.platformID, rec.platEncID, rec.langID)
        elif 'Mona' in str(rec) and rec.nameID not in (0, 13, 14):
            table.removeNames(rec.nameID, rec.platformID, rec.platEncID, rec.langID)


def even_figures(font: TTFont) -> None:
    """Figures that are all equally wide (tnum), for a column of numbers and a clock that runs. The typeface has the ones of its
    sister for computer code there, with a stroke through the zero; here they are its own figures, each in the middle of the
    same room: 650 thousandths of the letter size, 700 at the wider width."""
    glyphs, widths = font['glyf'], font['hmtx']
    records = font['GSUB'].table
    at = next(r.Feature.LookupListIndex[0] for r in records.FeatureList.FeatureRecord if r.FeatureTag == 'tnum')
    table = records.LookupList.Lookup[at].SubTable[0]
    for figure, even in getattr(table, 'ExtSubTable', table).mapping.items():
        part = GlyphComponent()
        part.glyphName, part.x, part.y, part.flags = figure, round((650 - widths[figure][0]) / 2), 0, 0x0004
        glyph = Glyph()
        glyph.numberOfContours, glyph.components = -1, [part]
        glyphs[even] = glyph
        glyph.recalcBounds(glyphs)
        widths[even] = (650, glyph.xMin)
        font['gvar'].variations[even] = [TupleVariation({'wdth': (0.0, 1.0, 1.0)}, [(0, 0), (0, 0), (50, 0), (0, 0), (0, 0)])]
    del font['HVAR']  # a table of widths beside the outlines, which would still have the old ones


def build(font: TTFont, name: str, chars, even: bool = False) -> None:
    o = Options()
    o.layout_features = ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'liga', 'tnum', 'pnum']
    o.name_IDs = ['*']
    o.notdef_outline = True
    o.hinting = False
    s = Subsetter(o)
    s.populate(unicodes=chars)
    s.subset(font)
    font = instantiateVariableFont(font, AXES)
    if even:
        even_figures(font)
    rename(font)
    font.flavor = 'woff2'
    OUT.mkdir(exist_ok=True)
    font.save(OUT / name)
    print(name, (OUT / name).stat().st_size, 'bytes,', len(font.getBestCmap()), 'characters')


def main(mona: str) -> None:
    file = lambda part: TTFont(Path(mona) / 'files' / f'mona-sans-{part}-standard-normal.woff2')
    text = file('latin')
    # the letters of Vietnamese stay out: the app is in English and its foods are written in English letters
    build(text, 'text.woff2', [c for c in text.getBestCmap() if not 0x1EA0 <= c <= 0x1EFF], True)
    build(file('latin-ext'), 'rupee.woff2', [0x20B9])
    extra = file('extra')
    for table in extra['cmap'].tables:
        if MU in table.cmap:
            table.cmap[MICRO] = table.cmap[MU]  # the app writes the sign for a millionth, which looks the same
    build(extra, 'micro.woff2', [MICRO])


if __name__ == '__main__':
    main(sys.argv[1])
