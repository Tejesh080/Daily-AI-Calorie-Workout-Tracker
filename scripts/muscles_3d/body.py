"""The body the muscles stand on: the MakeHuman base mesh (CC0), muscular, with the left arm bent. Units are decimetres; +x is the body's left, -y its front, z up."""
import gzip, json, math, os
import numpy as np
D = os.environ.get('MPFB', 'mpfb2')
def base():
    v, f, g, cur = [], [], {}, None
    for l in open(f'{D}/3dobjs/base.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'g': cur = p[1]
        elif p[0] == 'f':
            q = [int(x.split('/')[0]) - 1 for x in p[1:]]
            g.setdefault(cur, set()).update(q)
            if cur == 'body': f.append(q)
    return np.array(v), f, {k: np.array(sorted(x)) for k, x in g.items()}
def target(v, name, k=1.0):
    for l in gzip.open(f'{D}/targets/{name}.target.gz', 'rt'):
        p = l.split()
        if len(p) == 4 and p[0][0] != '#': v[int(p[0])] += k * np.array([float(x) for x in p[1:]])
def rot(axis, a):
    x, y, z = axis / np.linalg.norm(axis); c, s = math.cos(a), math.sin(a); C = 1 - c
    return np.array([[c+x*x*C, x*y*C-z*s, x*z*C+y*s], [y*x*C+z*s, c+y*y*C, y*z*C-x*s], [z*x*C-y*s, z*y*C+x*s, c+z*z*C]])
def unit(a): return a / np.linalg.norm(a)
class Body:
    def __init__(s, extra=()):
        v, s.f, s.g = base()
        for n, k in [('macrodetails/caucasian-male-young', 1), ('macrodetails/universal-male-young-maxmuscle-averageweight', 1), ('macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions', .7), *extra]: target(v, n, k)
        s.v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
        s.rig = json.load(open(f'{D}/rigs/standard/rig.default.json')); s.rig = s.rig.get('bones', s.rig)
        s.w = json.load(open(f'{D}/rigs/standard/weights.default.json'))['weights']
        s.head = {b: s.point(r['head']) for b, r in s.rig.items()}; s.tail = {b: s.point(r['tail']) for b, r in s.rig.items()}
        s.turn = {}
    def point(s, e):
        k = e['strategy']
        if k == 'CUBE': return s.v[s.g[e['cube_name']]].mean(0)
        if k == 'MEAN': return s.v[e['vertex_indices']].mean(0)
        return s.v[e['vertex_index']].copy()
    def matrix(s, b, memo):
        if b in memo: return memo[b]
        p = s.rig[b].get('parent'); M = s.matrix(p, memo) if p and p in s.rig else np.eye(4)
        if b in s.turn:
            R = np.eye(4); R[:3, :3] = s.turn[b]; T = np.eye(4); T[:3, 3] = s.head[b]; U = np.eye(4); U[:3, 3] = -s.head[b]; M = M @ T @ R @ U
        memo[b] = M; return M
    def posed(s):
        n = len(s.v); out = np.zeros((n, 3)); tot = np.zeros(n); memo = {}; h = np.c_[s.v, np.ones(n)]
        for b, l in s.w.items():
            if not l: continue
            a = np.array(l); i = a[:, 0].astype(int); w = a[:, 1]; M = s.matrix(b, memo)
            np.add.at(out, i, w[:, None] * (h[i] @ M.T)[:, :3]); np.add.at(tot, i, w)
        ok = tot > 1e-6; out[ok] /= tot[ok][:, None]; out[~ok] = s.v[~ok]
        s.at = lambda b, end='head': (s.matrix(b, memo) @ np.r_[getattr(s, end)[b], 1])[:3]
        return out
    def share(s, names):
        a = np.zeros(len(s.v))
        for b in names:
            for i, w in s.w.get(b, []): a[int(i)] += w
        return a
    def bend(s, side='L', elbow=95, fist=1.0):
        """The elbow bends in the plane it bends in; the fingers close."""
        S, E, W = s.head[f'upperarm01.{side}'], s.head[f'lowerarm01.{side}'], s.head[f'wrist.{side}']
        u, f = unit(E - S), unit(W - E); n = unit(np.cross(u, f)); now = math.degrees(math.acos(np.clip(u @ f, -1, 1)))
        s.turn[f'lowerarm01.{side}'] = rot(n, math.radians(elbow - now) * .55); s.turn[f'lowerarm02.{side}'] = np.eye(3)
        s.turn[f'lowerarm01.{side}'] = rot(n, math.radians(elbow - now)); s.hinge = n
        k = {q: s.head[f'finger{q}-1.{side}'] for q in (2, 5)}; m = unit(s.head[f'finger3-1.{side}'] - W); c = k[2] - k[5]; c = unit(c - (c @ m) * m); n = np.cross(c, m); ball = s.head[f'finger1-2.{side}'] - s.head[f'finger3-1.{side}']; n = n if n @ ball > 0 else -n
        a = lambda q: math.cos(math.radians(q)) * m + math.sin(math.radians(q)) * n
        for q in (2, 3, 4, 5): s.close(q, [a(78 + 2 * q), a(172 + 2 * q), a(238)], side, fist)
        s.close(1, [.62 * m + .22 * c + .62 * n, .80 * m - .30 * c + .55 * n, .35 * m - .95 * c + .10 * n], side, fist)
    def close(s, q, want, side, k):
        """Turns the bones of a finger, each on the one before, until they point where they should."""
        R = np.eye(3)
        for j, w in enumerate(want, 1):
            b = f'finger{q}-{j}.{side}'; d = unit((s.head.get(f'finger{q}-{j + 1}.{side}') if j < 3 else s.tail[b]) - s.head[b]); w = R.T @ unit(w); x = np.cross(d, w); g = math.atan2(np.linalg.norm(x), d @ w); r = rot(x, g * k) if np.linalg.norm(x) > 1e-6 else np.eye(3); s.turn[b] = r; R = R @ r
    def sign(s, across, mid, palm, side):
        # towards the side the thumb's ball is on
        t = s.head[f'finger1-2.{side}'] - s.head[f'finger3-1.{side}']; d = np.cross(across, mid)
        return 1 if d @ (t - (t @ mid) * mid - (t @ across) * across) > 0 else -1
