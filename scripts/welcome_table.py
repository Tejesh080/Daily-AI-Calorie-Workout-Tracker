"""Cuts the dal, the roti and the chai of the welcome out of the app's own pictures, each with a soft shadow of its own, so
that they stand on the page in light and in dark mode and can move one by one (src/views/welcometable.ts).
  python3 scripts/welcome_table.py     (needs opencv-python-headless and numpy; writes src/welcome/*.webp)"""
import cv2, numpy as np
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'src'
OUT = ROOT / 'welcome'
N = 800
blur = lambda x, s: cv2.GaussianBlur(x, (0, 0), s)


def smooth(pts):
    """A curve through the points, left to right, and back to the last one."""
    last, p, o = pts[-1], np.array(pts[:-1], float), []
    n = len(p)
    for i in range(n - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, n - 1)]
        for t in np.linspace(0, 1, 14, endpoint=False):
            o.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.array(o + [p[-1], last])


def shape(*parts, soft=1.):
    m = np.zeros((N * 2, N * 2), np.uint8)
    for p in parts:
        if isinstance(p, tuple):
            cv2.ellipse(m, ((p[0] * 2, p[1] * 2), (p[2] * 4, p[3] * 4), 0), 255, -1, cv2.LINE_AA)
        else:
            cv2.fillPoly(m, [np.round(smooth(p) * 2 * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    return blur(cv2.resize(m, (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) / 255, soft)


# What each thing is in its picture, in pixels of 800: the drawn outline, where it stands (a flat ellipse), what is cut out of the
# picture (left, top, right, bottom) and how wide that is saved. The places on the page (.wd in src/styles.css) and the rim of
# the bowl (RIM in src/welcomefx.ts) go by these cuts.
THINGS = {
    'dal': ('dishes/khatti-dal', [(400, 377, 299, 213), [(101, 377), (108, 430), (130, 500), (168, 565), (225, 625), (300, 668), (400, 682), (500, 668), (575, 625), (632, 565), (670, 500), (692, 430), (699, 377), (400, 360)]], (420, 610, 250, 66), (84, 148, 784, 738), 700),
    'roti': ('foodpics/roti', [(398, 444.5, 352, 243)], (410, 560, 300, 124), (30, 186, 800, 760), 640),
    'chai': ('foodpics/chai', [(401, 251, 172, 96), [(230, 262), (246, 330), (262, 480), (277, 580), (296, 612), (345, 632), (400, 637), (455, 632), (503, 613), (522, 580), (539, 480), (556, 330), (572, 262), (401, 200)]], (410, 600, 140, 42), (214, 140, 634, 690), 360),
}


def main():
    OUT.mkdir(exist_ok=True)
    for name, (src, parts, stand, cut, size) in THINGS.items():
        im = cv2.resize(cv2.imread(str(ROOT / f'{src}.webp')), (N, N), interpolation=cv2.INTER_LANCZOS4)
        if 'foodpics' in src:  # the small copy is all there is of these two
            im = cv2.addWeighted(im, 1.35, blur(im, 2.2), -.35, 0)
        a = shape(*parts, soft=1.1)
        a = cv2.erode(a, np.ones((3, 3)))
        # Under it: close and dark where it stands, wide and faint away from the window, which is at the upper left.
        cx, cy, rx, ry = stand
        near = blur(shape((cx, cy, rx * .95, ry), soft=1), 14) * .46
        far = blur(shape((cx + rx * .14, cy + ry * .30, rx * 1.02, ry * 1.2), soft=1), 30) * .24
        l, t, r, b = cut
        yy, xx = np.mgrid[:N, :N].astype(np.float32)  # the shadow is gone before the cut
        fade = np.clip(np.minimum(np.minimum(xx - l, r - xx), np.minimum(yy - t, b - yy)) / 46, 0, 1)
        s = np.clip(near + far, 0, .6) * fade * fade * (3 - 2 * fade)
        alpha = a + s * (1 - a)
        warm = np.array([12, 18, 24], np.float32)  # a shadow on stone is a dark brown, not black
        k = (a / np.maximum(alpha, 1e-4))[..., None]
        rgb = im.astype(np.float32) * k + warm * (1 - k)
        out = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)[t:b, l:r]
        out = cv2.resize(out, (size, round(size * (b - t) / (r - l))), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(OUT / f'{name}.webp'), out, [cv2.IMWRITE_WEBP_QUALITY, 84])
        print(name, out.shape[1::-1], (OUT / f'{name}.webp').stat().st_size)


if __name__ == '__main__':
    main()
