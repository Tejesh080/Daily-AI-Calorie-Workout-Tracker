"""Generates the Android launcher icons and the mark of the launch screen from the barbell in public/icons/favicon.svg.

Usage: python3 scripts/make_android_icons.py   (needs rsvg-convert and Pillow)
Writes into android/app/src/main/res. Run again after changing the mark or the brand colour.
"""
import io
import os
import re
import subprocess

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
BLUE = '#2147b8'

# The barbell, in the 64-unit coordinates of favicon.svg (content spans x 6..58, y 14..50).
def barbell(fill_bar='#cdd3db', fill_outer='#d32f27', fill_inner='#ffc82e'):
    return (
        f'<rect x="6" y="30.5" width="52" height="3" rx="1.5" fill="{fill_bar}"/>'
        f'<rect x="11" y="14" width="6" height="36" rx="1.5" fill="{fill_outer}"/>'
        f'<rect x="18.5" y="20" width="5" height="24" rx="1.2" fill="{fill_inner}"/>'
        f'<rect x="47" y="14" width="6" height="36" rx="1.5" fill="{fill_outer}"/>'
        f'<rect x="40.5" y="20" width="5" height="24" rx="1.2" fill="{fill_inner}"/>'
    )

# Adaptive icons use a 108-unit canvas; launchers may mask anything outside the central 66-unit circle.
FOREGROUND = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><g transform="translate(22 22)">{barbell()}</g></svg>'
MONOCHROME = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><g transform="translate(22 22)">{barbell("#fff", "#fff", "#fff")}</g></svg>'
LEGACY = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="{BLUE}"/>{barbell()}</svg>'
ROUND = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="{BLUE}"/><g transform="translate(3.2 3.2) scale(0.9)">{barbell()}</g></svg>'

DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


# The mark of the launch screen lies on the page's own ground, light or dark, where the blue icon would be a patch: so its bar is a grey that
# shows on both, the one of src/barbell.ts. The page draws the same mark in the same place, and it moves from there (src/opening.ts).
STEEL = '#9BA1A8'


def splash_mark() -> str:
    """The barbell as an Android vector, sharp at any size: the 108 units of an icon, of which Android shows 288 dp."""
    def part(x, y, w, h, r, fill):
        x, y = x + 22, y + 22
        d = (f'M{x + r:g},{y:g}h{w - 2 * r:g}a{r:g},{r:g} 0 0 1 {r:g},{r:g}v{h - 2 * r:g}a{r:g},{r:g} 0 0 1 {-r:g},{r:g}'
             f'h{2 * r - w:g}a{r:g},{r:g} 0 0 1 {-r:g},{-r:g}v{2 * r - h:g}a{r:g},{r:g} 0 0 1 {r:g},{-r:g}z')
        return f'    <path android:fillColor="{fill}" android:pathData="{d}" />\n'
    parts = re.findall(r'x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="([\d.]+)" fill="(#\w+)"', barbell(STEEL))
    return ('<?xml version="1.0" encoding="utf-8"?>\n<!-- The mark of the launch screen. Written by scripts/make_android_icons.py; the page draws the same one (src/barbell.ts). -->\n'
            '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="288dp" android:height="288dp" android:viewportWidth="108" android:viewportHeight="108">\n'
            + ''.join(part(*map(float, p[:5]), p[5].upper()) for p in parts) + '</vector>\n')


def render(svg: str, px: int) -> Image.Image:
    png = subprocess.run(['rsvg-convert', '-w', str(px), '-h', str(px)], input=svg.encode(), capture_output=True, check=True).stdout
    return Image.open(io.BytesIO(png)).convert('RGBA')


def main():
    for d, m in DENSITIES.items():
        folder = os.path.join(RES, f'mipmap-{d}')
        os.makedirs(folder, exist_ok=True)
        render(LEGACY, round(48 * m)).save(os.path.join(folder, 'ic_launcher.png'))
        render(ROUND, round(48 * m)).save(os.path.join(folder, 'ic_launcher_round.png'))
        render(FOREGROUND, round(108 * m)).save(os.path.join(folder, 'ic_launcher_foreground.png'))
        render(MONOCHROME, round(108 * m)).save(os.path.join(folder, 'ic_launcher_monochrome.png'))

    with open(os.path.join(RES, 'drawable', 'splash_mark.xml'), 'w', encoding='utf-8') as f:
        f.write(splash_mark())
    print('Android icons and the mark of the launch screen written to', RES)


if __name__ == '__main__':
    main()
