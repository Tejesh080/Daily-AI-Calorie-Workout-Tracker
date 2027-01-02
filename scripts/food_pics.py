"""Makes the food pictures of the app from the full-size ones, which the owner keeps.

  python3 scripts/food_pics.py <folder with the full-size pictures>       # needs Pillow

A picture is named after its food: "matar-paneer.jpg". Each gets a small copy in src/foodpics/ (rows of 44 to 64 px and
the opened food, 90 to 104 px, on sharp phones), and one of a dish of the app (docs/DISH_IMAGES.md) a large one in src/dishes/ as well.
"""
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DISHES = set(re.findall(r'`([a-z0-9-]+)`', (ROOT / 'docs/DISH_IMAGES.md').read_text()))


def save(img: Image.Image, size: int, quality: int, to: Path):
    to.parent.mkdir(exist_ok=True)
    img.resize((size, size), Image.LANCZOS).save(to, quality=quality, method=6)


n = 0
for f in sorted(Path(sys.argv[1]).iterdir()):
    name = f.stem
    if not re.fullmatch(r'[a-z0-9-]+', name) or f.suffix not in ('.jpg', '.jpeg', '.png', '.webp', '.img'):
        continue
    img = Image.open(f).convert('RGB')
    m = min(img.size)
    img = img.crop(((img.width - m) // 2, (img.height - m) // 2, (img.width + m) // 2, (img.height + m) // 2))
    save(img, 288, 72, ROOT / f'src/foodpics/{name}.webp')
    if name in DISHES:
        save(img, 800, 78, ROOT / f'src/dishes/{name}.webp')
    n += 1
print(f'{n} pictures')
