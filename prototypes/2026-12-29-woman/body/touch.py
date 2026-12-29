"""How deep the body goes into what is around it, and how far it is from it: hers beside his. python touch.py [KEY...]"""
import json, sys, numpy as np; from multiprocessing import Pool; from scipy.spatial import cKDTree
W = __import__('os').environ.get('HER', '.') + '/'  # the folder with the models; HAND = set(range(10, 22)); NAMES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'clav', 'arm', 'arm', 'fore', 'fore', 'hand'] + ['hand'] * 11 + ['thigh', 'shin', 'foot', 'toe']
def body(who):
    p = np.fromfile(W + ('her.pts' if who == 'her' else 'skin.pts'), np.uint8).reshape(-1, 20); w = np.fromfile(W + ('her.w' if who == 'her' else 'skin.w'), np.uint8).reshape(-1, 8); v = p.view(np.int16).reshape(-1, 10)[:, :3] / 1500; _, i = np.unique(np.round(v * 200), axis=0, return_index=True); g = p[i, 6]; i = i[(g < 16) | (g >= 32)]; return v[i], w[i, :4].astype(int), w[i, 4:] / 255
def rot(q, v): u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:] * t + np.cross(u, t)
def skin(b, dq):
    v, o, w = b; Q = np.array(dq).reshape(26, 8)[o]; s = np.sign((Q[:, :, :4] * Q[:, :1, :4]).sum(-1)); s[s == 0] = 1; D = (Q * (s * w)[..., None]).sum(1); D /= np.linalg.norm(D[:, :4], axis=1)[:, None]; r, d = D[:, :4], D[:, 4:]; return rot(r, v) + 2 * (r[:, 3:] * d[:, :3] - d[:, 3:] * r[:, :3] + np.cross(r[:, :3], d[:, :3]))
def samples(m, p, rng):
    V = np.array(m['v']).reshape(-1, 7); F = np.array(m['f']).reshape(-1, 3); s = np.array(p['size']) * [p['side'], 1, 1]; X = rot(np.array(p['turn'], float)[None], V[:, :3] * s) + p['at']; N = V[:, 3:6] / np.where(np.abs(s) < 1e-6, 1, s); N = rot(np.array(p['turn'], float)[None], N); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
    a = np.linalg.norm(np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]), axis=1) / 2; n = int(min(26000, max(1500, a.sum() / .0035))); f = rng.choice(len(F), n, p=a / a.sum()); u = rng.random((n, 2)); k = u.sum(1) > 1; u[k] = 1 - u[k]; w = np.c_[1 - u.sum(1), u]; return (X[F[f]] * w[..., None]).sum(1), (N[F[f]] * w[..., None]).sum(1)
def one(a):
    name, i = a; r = {}
    for who in ('him', 'her'):
        d = D[who]['out'][name][i]; b = B[who]; dom = b[1][:, 0]; L, R = skin(b, d['l']), skin(b, d['r']) * [-1, 1, 1]; P = np.r_[L, R]; dd = np.r_[dom, dom]
        if d['roll']: c, s = np.cos(np.radians(d['roll'][0])), np.sin(np.radians(d['roll'][0])); P = np.c_[P[:, 0] * c + P[:, 2] * s, P[:, 1], P[:, 2] * c - P[:, 0] * s + d['roll'][1]]
        j = P[:, 2].argmin(); r['floor', who] = (P[j, 2], NAMES[dd[j]]); h = (dd >= 10) & (dd < 22); rng = np.random.default_rng(1); seen = {}
        for p in d['puts']:
            m = D[who]['meshes'][p['mesh']]; S, N = samples(m, p, rng); T = cKDTree(S); Pn = P[~h]; near = (Pn > S.min(0) - .8).all(1) & (Pn < S.max(0) + .8).all(1)
            if not near.any(): continue
            Q = Pn[near]; q, k = T.query(Q); sg = ((Q - S[k]) * N[k]).sum(1); q = np.where(sg < 0, -q, q); q = np.where((sg < 0) & (q < -.9), 9, q); j = q.argmin(); key = p['mesh']; v = (q[j], NAMES[dd[~h][near][j]], tuple(Q[j].round(2)))
            if key not in seen or v[0] < seen[key][0]: seen[key] = v
        for k, v in seen.items(): r[k, who] = v
    return name, i, r
D = {w: json.load(open(W + f'd-{w}.json')) for w in ('him', 'her')}; B = {w: body(w) for w in ('him', 'her')}
if __name__ == '__main__':
    only = sys.argv[1:]; jobs = [(n, i) for n, l in D['her']['out'].items() if not only or n in only for i in range(len(l))]
    with Pool(4) as pool: res = pool.map(one, jobs, 4)
    worst = {}
    for n, i, r in res:
        for t in sorted({k[0] for k in r}):
            a, b = r.get((t, 'him')), r.get((t, 'her')); x = (a[0] if a else 9), (b[0] if b else 9); w = max(min(x[0], .3) - x[1], min(x[1], .5) - x[0] if x[0] < .06 else 0)
            if only or w > .09: worst.setdefault((n, t), []).append((w, i, x, a[1:] if a else None, b[1:] if b else None))
    for (n, t), l in sorted(worst.items(), key=lambda q: -max(z[0] for z in q[1])):
        w, i, x, a, b = max(l); print(f'{n:12s} {t:10s} moment {i}  his {x[0]:6.2f}  hers {x[1]:6.2f}   {a[0] if a else "":7s}{b[0] if b else "":7s} {b[1] if b and len(b) > 1 else ""}')
    print(len(res), 'moments')
