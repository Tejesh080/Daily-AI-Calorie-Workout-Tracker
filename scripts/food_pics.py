"""Makes the food pictures of the app from cut-outs of the full-size ones, which the owner keeps.

  python3 scripts/food_pics.py <folder with the cut-outs>       # needs Pillow

A cut-out is the plate, bowl or glass alone on nothing, trimmed to its edges: a PNG with a see-through ground, named after its
food ("matar-paneer.png"). docs/DISH_IMAGES.md says how one is made. Each becomes a square with a soft shadow to the lower right, so that
every plate of the app stands in the same light and has the same size: a small one in src/foodpics/ (a row of Today and of the search, and
the four meals), and for a dish of the app (docs/DISH_IMAGES.md) a large one in src/dishes/ as well.
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
DISHES = set(re.findall(r'`([a-z0-9-]+)`', (ROOT / 'docs/DISH_IMAGES.md').read_text()))
FILL = 0.925  # how much of the square the longer side of the food takes; the rest is for its shadow
SMALL = 240


def stand(food: Image.Image) -> Image.Image:
    """The food on its square, with its shadow."""
    w, h = food.size
    s = round(max(w, h) / FILL)
    x, y = round((s - w) * 0.42), round((s - h) * (0.42 if h > w * 0.9 else 0.46))
    ground = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    ground.paste(food, (x, y))
    body = ground.getchannel('A')

    def cast(dx: float, dy: float, blur: float, dark: float) -> Image.Image:
        moved = Image.new('L', (s, s), 0)
        moved.paste(body, (round(dx * s), round(dy * s)))
        return moved.filter(ImageFilter.GaussianBlur(blur * s)).point([round(v * dark) for v in range(256)])

    shade = ImageChops.lighter(cast(0.026, 0.04, 0.022, 0.34), cast(0.008, 0.016, 0.008, 0.34))
    # it ends softly at the edge of the picture, never in a line
    edge = Image.new('L', (s, s), 255)
    draw, n = ImageDraw.Draw(edge), max(1, round(s * 0.02))
    for i in range(n):
        v = round(255 * i / n)
        draw.line([(s - 1 - i, 0), (s - 1 - i, s - 1 - i)], fill=v)
        draw.line([(0, s - 1 - i), (s - 1 - i, s - 1 - i)], fill=v)
    under = Image.merge('RGBA', [Image.new('L', (s, s), 0)] * 3 + [ImageChops.multiply(shade, edge)])
    return Image.alpha_composite(under, ground)


def save(img: Image.Image, quality: int, clear: int, to: Path):
    to.parent.mkdir(exist_ok=True)
    img.save(to, quality=quality, alpha_quality=clear, method=6)


n = 0
for f in sorted(Path(sys.argv[1]).iterdir()):
    name = f.stem
    if not re.fullmatch(r'[a-z0-9-]+', name) or f.suffix not in ('.png', '.webp'):
        continue
    img = Image.open(f).convert('RGBA')
    if img.getchannel('A').getextrema()[0] > 0:
        print(f'{f.name} has a ground: cut the food out first')
        continue
    img = stand(img.crop(img.getchannel('A').getbbox()))
    if name in DISHES:
        save(img, 78, 82, ROOT / f'src/dishes/{name}.webp')
    # Below 82 the soft shadow goes in steps (31 December 2026).
    # Made smaller with its colours times how much of them there is, or a dark line comes in round the plate
    save(img.convert('RGBa').resize((SMALL, SMALL), Image.LANCZOS).convert('RGBA'), 72, 82, ROOT / f'src/foodpics/{name}.webp')
    n += 1
print(f'{n} pictures')
