"""Generates the Android launcher icons and splash images from the barbell mark in public/icons/favicon.svg.

Usage: python3 scripts/make_android_icons.py   (needs rsvg-convert and Pillow)
Writes into android/app/src/main/res. Run again after changing the mark or the brand colour.
"""
import io
import os
import subprocess

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
BLUE = '#2147b8'
# What the app opens on: the orange behind the liquid metal (src/opening.ts, theme-color in index.html), so the splash screen runs into it.
OPENING = '#B23213'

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

    # Splash images for Android versions before 12 (12 and later use the theme's icon and colour): the mark in white, the plates' red
    # would drown in the orange.
    for folder in os.listdir(RES):
        path = os.path.join(RES, folder, 'splash.png')
        if not os.path.exists(path):
            continue
        w, h = Image.open(path).size
        img = Image.new('RGB', (w, h), OPENING)
        mark = render(MONOCHROME, round(min(w, h) * 0.45))
        img.paste(mark, ((w - mark.width) // 2, (h - mark.height) // 2), mark)
        img.save(path, optimize=True)
    print('Android icons and splash images written to', RES)


if __name__ == '__main__':
    main()
