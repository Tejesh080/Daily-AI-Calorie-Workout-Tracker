"""A quick picture of a mesh from several sides, with a plain light: draw(v, f, 'out.png', rgb per point or None)"""
import numpy as np; from PIL import Image
def raster(v, f, n, rgb, yaw, W, H, cx, cz, s, pitch=0.):
    a = np.radians(yaw); x = v[:, 0] * np.cos(a) + v[:, 1] * np.sin(a); y = -v[:, 0] * np.sin(a) + v[:, 1] * np.cos(a); z = v[:, 2]; nx = n[:, 0] * np.cos(a) + n[:, 1] * np.sin(a); ny = -n[:, 0] * np.sin(a) + n[:, 1] * np.cos(a); nz = n[:, 2]
    if pitch: p = np.radians(pitch); y, z = y * np.cos(p) - (z - cz) * np.sin(p), (z - cz) * np.cos(p) + y * np.sin(p) + cz; ny, nz = ny * np.cos(p) - nz * np.sin(p), nz * np.cos(p) + ny * np.sin(p)
    u = (x - cx) * s + W / 2; w = H / 2 - (z - cz) * s; img = np.zeros((H, W, 3)); img[:] = (.09, .095, .10); dep = np.full((H, W), 1e9)
    lit = np.clip(.16 + .75 * np.clip(-nx * .5 - ny * .62 + nz * .6, 0, 1) + .30 * np.clip(nx * .84 - ny * .5, 0, 1) + .12 * nz, 0, 1.2); col = rgb * lit[:, None]
    # splat triangles as small sample points: enough points on each for the size of a pixel
    A, B, C = f.T; e = np.maximum(np.hypot(u[A] - u[B], w[A] - w[B]), np.hypot(u[A] - u[C], w[A] - w[C])); e = np.maximum(e, np.hypot(u[B] - u[C], w[B] - w[C]))
    for k in np.unique(np.clip(np.ceil(e * 1.5), 1, 40).astype(int)):
        q = np.flatnonzero(np.clip(np.ceil(e * 1.5), 1, 40).astype(int) == k); i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); m = i + j <= k; i, j = (i[m] + .0) / k, (j[m] + .0) / k
        for a_, b_ in zip(i, j):
            c_ = 1 - a_ - b_; uu = (u[A[q]] * a_ + u[B[q]] * b_ + u[C[q]] * c_).astype(int); ww = (w[A[q]] * a_ + w[B[q]] * b_ + w[C[q]] * c_).astype(int); d = y[A[q]] * a_ + y[B[q]] * b_ + y[C[q]] * c_
            ok = (uu >= 0) & (uu < W) & (ww >= 0) & (ww < H); uu, ww, d, t = uu[ok], ww[ok], d[ok], q[ok]; o = np.argsort(-d); uu, ww, d, t = uu[o], ww[o], d[o], t[o]; near = d < dep[ww, uu]; uu, ww, d, t = uu[near], ww[near], d[near], t[near]
            dep[ww, uu] = d; img[ww, uu] = col[A[t]] * a_ + col[B[t]] * b_ + col[C[t]] * c_
    return Image.fromarray((np.clip(img, 0, 1) ** .4545 * 255).astype('uint8'))
def normals(v, f):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.stack([np.bincount(f.ravel(), np.repeat(c[:, k], 3), len(v)) for k in range(3)], 1); return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
def both(v, f):
    """the half and its mirror image"""
    return np.r_[v, v * [-1, 1, 1]], np.r_[f, f[:, ::-1] + len(v)]
def draw(v, f, out, rgb=None, yaws=(0, 40, 90, 140, 180), W=380, H=760, cz=8.7, s=42, cx=0, half=False, pitch=0.):
    if half: v, f = both(v, f); rgb = None if rgb is None else np.r_[rgb, rgb]
    rgb = np.full((len(v), 3), .32) if rgb is None else rgb; n = normals(v, f); I = [raster(v, f, n, rgb, y, W, H, cx, cz, s, pitch) for y in yaws]; im = Image.new('RGB', (W * len(I), H)); [im.paste(i, (k * W, 0)) for k, i in enumerate(I)]; im.save(out); return im
if __name__ == '__main__':
    from load import *; m = man(); draw(m['v'], m['f'], W + '../shots/raw-man.png', half=True); v, f, _ = woman(); draw(v, f, W + '../shots/raw-woman.png')
