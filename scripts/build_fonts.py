#!/usr/bin/env python3
"""Cuts the app's two typefaces down to what the app uses (src/fonts/). Only needed when a typeface changes.

  pip install fonttools brotli
  npm pack @fontsource-variable/google-sans-flex@5.3.5 @fontsource-variable/red-hat-display@5.3.1   (then unpack both)
  python3 scripts/build_fonts.py <google-sans-flex folder> <red-hat-display folder>

- text.woff2: Google Sans Flex, for every word. The ends of its strokes are round (its ROND axis stands at 100), its
  weights go from 400 to 700, and it has the letters of the Latin alphabets. Its figures of one width come without the
  comma and the space of one width that belong to them: "2 slices, about 60 g" had holes after the comma.
- figures.woff2: Red Hat Display, for big numbers: the figures and the marks that stand in a number, no letters.

Both are under the SIL Open Font Licence, which allows this and asks for the licence to go along (public/licences.html).
Neither has a reserved name. rupee.woff2 is the rupee sign of Figtree, which both lack.

The typeface of the welcome (src/welcome/words.woff2 and rupee.woff2, a copy of Mona Sans) was cut by this script as it stood at commit 76571e5.
"""
import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

OUT = Path(__file__).resolve().parent.parent / 'src' / 'fonts'
DIGITS = {'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'}


def cut(font: TTFont, chars, features) -> None:
    o = Options()
    o.layout_features = features
    o.name_IDs = ['*']
    o.notdef_outline = True
    o.hinting = False
    s = Subsetter(o)
    s.populate(unicodes=chars)
    s.subset(font)


def tidy(font: TTFont) -> None:
    """The figures of one width (tnum) change the ten digits and nothing else, and no word turns into Google's logo."""
    gsub = font['GSUB'].table
    for rec in gsub.FeatureList.FeatureRecord:
        for i in list(rec.Feature.LookupListIndex):
            for sub in gsub.LookupList.Lookup[i].SubTable:
                sub = getattr(sub, 'ExtSubTable', sub)
                if rec.FeatureTag == 'tnum':
                    for g in [g for g in getattr(sub, 'mapping', {}) if g.split('.')[0] not in DIGITS]:
                        del sub.mapping[g]
                elif rec.FeatureTag == 'calt' and any(x.LigGlyph.endswith('.logo') for v in getattr(sub, 'ligatures', {}).values() for x in v):
                    rec.Feature.LookupListIndex.remove(i)
                    break


def save(font: TTFont, name: str) -> None:
    font.flavor = 'woff2'
    OUT.mkdir(exist_ok=True)
    font.save(OUT / name)
    print(name, (OUT / name).stat().st_size, 'bytes,', len(font.getBestCmap()), 'characters')


def main(sans: str, red: str) -> None:
    text = TTFont(Path(sans) / 'files' / 'google-sans-flex-latin-rond-normal.woff2')
    tidy(text)
    cut(text, sorted(text.getBestCmap()), ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'liga', 'calt', 'tnum', 'pnum'])
    save(instantiateVariableFont(text, {'ROND': 100, 'wght': (400, 450, 700)}), 'text.woff2')

    figures = TTFont(Path(red) / 'files' / 'red-hat-display-latin-wght-normal.woff2')
    cut(figures, [ord(c) for c in '0123456789,.:%+-–−/×¼½¾'], ['kern', 'tnum', 'pnum'])
    save(instantiateVariableFont(figures, {'wght': (400, 500, 700)}), 'figures.woff2')


if __name__ == '__main__':
    main(*sys.argv[1:3])
