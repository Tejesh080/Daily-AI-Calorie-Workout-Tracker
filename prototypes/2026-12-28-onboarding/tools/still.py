"""One low-key photograph of dal, roti and chai, made from the app's own three pictures.
All three were taken with the same camera and the same window light, so they can stand on one table: each keeps its own
light and its own shadow, the pale stone becomes dark slate, and the lens is sharp on the dal only.
  python3 still.py <file.webp>     (needs opencv-python-headless and numpy)"""
import cv2, numpy as np, sys
from pathlib import Path
root = str(Path(__file__).resolve().parents[3] / 'src') + '/'
W, H = 1040, 1000
lin = lambda x: (x.astype(np.float32) / 255) ** 2.2
lum = lambda x: (x * [.114, .587, .299]).sum(2, keepdims=True).astype(np.float32)
blur = lambda x, s: cv2.GaussianBlur(x, (0, 0), s) if s else x
rng = np.random.default_rng(7)
yy, xx = np.mgrid[:H, :W].astype(np.float32); u, v = xx / W, yy / H

def smooth(pts):
    last, p = pts[-1], np.array(pts[:-1], float); n = len(p); o = [last]
    for i in range(n - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, n - 1)]
        for t in np.linspace(0, 1, 14, endpoint=False): o.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.array(o)
def shape(*parts, soft=1.):
    m = np.zeros((1600, 1600), np.uint8)
    for p in parts:
        if isinstance(p, tuple): cv2.ellipse(m, ((p[0] * 2, p[1] * 2), (p[2] * 4, p[3] * 4), 0), 255, -1, cv2.LINE_AA)
        else: cv2.fillPoly(m, [np.round(smooth(p) * 2 * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    return blur(cv2.resize(m, (800, 800), interpolation=cv2.INTER_AREA).astype(np.float32) / 255, soft)

# ---------- the table: slate, with the grain of real stone ----------
def noise(s, o=5):
    out = np.zeros((H, W), np.float32); a = 1.
    for i in range(o):
        k = max(2, int(s / 2 ** i)); g = rng.normal(0, 1, (H // k + 4, W // k + 4)).astype(np.float32); out += a * cv2.resize(g, (W + 3 * k, H + 3 * k), interpolation=cv2.INTER_CUBIC)[:H, :W]; a *= .56
    return out
slate = .026 * (1 + .13 * noise(150) + .10 * noise(22, 3) + .07 * rng.normal(0, 1, (H, W)).astype(np.float32))
slate = np.clip(slate, .006, .2)[..., None] * np.array([1.03, 1.0, .96], np.float32)
# Light from a window at the upper left: one shaft across the table, soft at its edges.
d = (u - .10) * .80 + (v - .10) * .62
shaft = np.exp(-((u * .66 - v * .75 + .20) / .30) ** 2) * np.clip(1.25 - d * .95, 0, 1.2)
key = (.16 + 1.25 * shaft) * np.clip(1.12 - np.hypot(u - .42, (v - .46) * .95) * .92, .12, 1)
img = slate * (key * 3.0)[..., None]

# ---------- the food ----------
def put(name, src, mask, food, at, size, ware, gain, dof, ground):
    global img
    im = cv2.resize(cv2.imread(root + src + '.webp'), (800, 800), interpolation=cv2.INTER_CUBIC); x = lin(im); k = size / 800
    M = np.float32([[k, 0, at[0] - 400 * k], [0, k, at[1] - 400 * k]]); warp = lambda q, bv=0: cv2.warpAffine(q, M, (W, H), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=bv)
    a = cv2.erode(mask, np.ones((3, 3)))
    # Its own shadow, read off the pale stone it stood on, and a dark line where it touches the table.
    sh = np.clip(lum(x)[..., 0] / ground, .0, 1); sh = np.where(a > .4, .16, sh); reach = blur(shape(*ground_area[name], soft=1), 34); sh = 1 - (1 - blur(sh.astype(np.float32), 9)) * np.clip(reach * 1.25, 0, 1)
    sh = warp(sh, 1.) ** 1.5
    img = img * np.clip(sh, .05, 1)[..., None]
    F = food[..., None]
    g = lum(x); fd = np.clip(g + (x - g) * 1.10, 0, None)
    pot = (g ** ware[1]) * np.array(ware[2], np.float32) * ware[0]
    o = fd * F + pot * (1 - F)
    A, O = warp(a), warp(o.astype(np.float32))
    if dof: O, A = blur(O * A[..., None], dof), blur(A, dof); O = O / np.maximum(A, 1e-3)[..., None]
    L = np.clip(.20 + 1.02 * key, .10, 1.15)[..., None] * gain
    img = img * (1 - A[..., None]) + O * L * A[..., None]
ground_area = {'dal': [(440, 500, 340, 230)], 'roti': [(430, 480, 390, 270)], 'chai': [(470, 470, 270, 300)]}
rice = shape((398, 386, 250, 153), (398, 492, 264, 152), soft=2.5)
put('chai', 'foodpics/chai', shape((401, 251, 172, 96), [(230, 262), (246, 330), (262, 480), (277, 580), (296, 612), (345, 632), (400, 637), (455, 632), (503, 613), (522, 580), (539, 480), (556, 330), (572, 262), (401, 200)]),
    np.maximum(shape((402, 306, 150, 93), soft=5), shape([(262, 350), (275, 480), (296, 590), (400, 604), (505, 590), (527, 480), (542, 350), (402, 300)], soft=5)), (238, 262), 610, (.34, 1.5, (.92, 1, 1.02)), .92, 2.6, .52)
put('roti', 'foodpics/roti', shape((398, 444.5, 350, 242)), rice, (800, 330), 660, (.62, 1.65, (.98, 1, 1.0)), .86, 1.9, .50)
put('dal', 'dishes/dal-makhani', shape((400, 412, 286, 196), [(116, 425), (124, 460), (150, 520), (205, 590), (265, 636), (330, 660), (400, 667), (480, 660), (550, 632), (612, 575), (655, 515), (678, 460), (684, 425), (400, 380)]),
    shape((402, 429, 254, 172), soft=2.2), (470, 640), 860, (.17, 2.1, (.94, 1, 1.03)), 1.18, 0, .52)

# ---------- the lens and the film ----------
glow = blur(np.clip(img - .55, 0, None), 16); img = img + glow * .25
img *= np.clip(1.22 - np.hypot((u - .47) * 1.05, (v - .52) * .98) * 1.16, .05, 1)[..., None]
img = img * 1.12; img = img * (1 + img / 2.1 ** 2) / (1 + img)
g = lum(img); img = g + (img - g) * 1.08
shadow = np.clip(1 - g * 9, 0, 1); img = img + shadow * np.array([.0012, .0014, .0010]) * .8
out = np.clip(img, 0, 1) ** (1 / 2.2) * 255 + rng.normal(0, 1.5, (H, W, 1))
cv2.imwrite(sys.argv[1], np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
