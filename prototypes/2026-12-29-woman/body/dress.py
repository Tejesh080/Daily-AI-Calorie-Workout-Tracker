"""rest.npz + head.npz -> her whole half, dressed: sports top, shorts, head and hair, with what the light needs on every point. -> her.npz"""
import numpy as np, scipy.sparse as sp, time; from scipy.spatial import cKDTree; from load import *; from draw import *
t0 = time.time(); say = lambda *a: print(*a, round(time.time() - t0, 1), flush=True); sm = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1))
m = man(); d = np.load(W + 'rest.npz'); Y, inv, H = d['Y'].copy(), d['inv'], d['h']; hd = np.load(W + 'head.npz'); CUT, SLOPE, Y0 = hd['cut']; UP = np.array([0, .20, 0.])
def graph(f, n): e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2); e = np.r_[e, e[:, ::-1]]; A = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); A.data[:] = 1; return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def poly(P, Q):
    """how far inside the polygon Q each point lies (less than 0: outside)"""
    A = Q; B = np.roll(Q, -1, 0); D = np.full(len(P), 1e9); ins = np.zeros(len(P), bool)
    for a, b in zip(A, B):
        e = b - a; w = P - a; t = np.clip((w @ e) / max(e @ e, 1e-12), 0, 1); D = np.minimum(D, np.linalg.norm(w - t[:, None] * e, axis=1)); c = ((a[1] > P[:, 1]) != (b[1] > P[:, 1])) & (P[:, 0] < (b[0] - a[0]) * (P[:, 1] - a[1]) / (b[1] - a[1] + 1e-15) + a[0]); ins ^= c
    return np.where(ins, D, -D)
def curve(P, n=14):
    """a smooth line through these places (Catmull-Rom)"""
    P = np.array(P, float); Q = np.r_[[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]; out = []
    for i in range(1, len(Q) - 2):
        t = np.linspace(0, 1, n, endpoint=False)[:, None]; a, b, c, e = Q[i - 1:i + 3]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t ** 2 + (3 * b - a - 3 * c + e) * t ** 3))
    return np.r_[np.concatenate(out), P[-1:]]
LOW, SIDE = 11.78, 12.76
F_ = np.r_[[(-3, LOW), (3, LOW), (3, SIDE)], curve([(1.80, SIDE), (1.52, 12.80), (1.33, 12.96), (1.19, 13.22), (1.08, 13.52), (.99, 13.82), (.95, 14.1)]), [(.95, 16), (.52, 16)], curve([(.52, 14.1), (.48, 13.78), (.37, 13.52), (.20, 13.37), (0, 13.32)]), [(-3, 13.32)]]
B_ = np.r_[[(-3, LOW), (3, LOW), (3, SIDE)], curve([(1.80, SIDE), (1.40, 12.70), (1.05, 12.70), (.79, 12.84), (.67, 13.08), (.68, 13.36), (.79, 13.64), (.90, 13.87), (.95, 14.1)]), [(.95, 16), (.52, 16)], curve([(.52, 14.1), (.45, 13.92), (.30, 13.76), (.14, 13.69), (0, 13.67)]), [(-3, 13.67)]]
def top(v): xz = v[:, [0, 2]]; s = v[:, 1] - np.where(v[:, 2] > 13.4, .55, .25); k = sm(-.06, .06, s); return poly(xz, F_) * (1 - k) + poly(xz, B_) * k
def shorts(v): x, y, z = v.T; th = np.arctan2(x, -y); return np.minimum(10.16 - .10 * np.cos(th) - z, z - (7.52 + .10 * x + .04 * np.cos(th * 2) * sm(.2, .8, x)))
arms = sum(H[:, list(d['bones']).index(b)] for b in ('arm', 'fore', 'hand', 'i1', 'i2', 'm1', 'm2', 'r1', 'r2', 'p1', 'p2', 't1', 't2', 't3')); isarm = arms > .5; Gb = graph(d['f'], len(Y)); sarm = arms.copy()
for _ in range(25): sarm = .5 * sarm + .5 * (Gb @ sarm)
# the points as he has them: one for each muscle that meets at a place
A = dict(v=Y[inv], g=m['g'].astype(float), e=m['e'] / 254 * .4 * .9, fu=m['fu'] / 252, fib=m['fib'].astype(float), lon=m['lon'].astype(float), H=H[inv], arm=isarm[inv].astype(float), armw=sarm[inv], at=inv.astype(float)); f = m['f']; A['e'][m['e'] >= 200] = m['e'][m['e'] >= 200] / 254 * .4
fresh = A['g'] >= 16; A['g'] = np.where(fresh, A['g'] - 16, A['g']); A['fresh'] = fresh.astype(float)
def split(A, f, phi, inside):
    """every triangle ends up on one side of phi = 0; gives the faces with True where phi > 0"""
    s = phi > 0; n0 = len(phi); sf = s[f]; pure = sf.all(1) | (~sf).all(1); F = [f[pure]]; Q = [sf[pure, 0]]; X = f[~pure]
    e = np.concatenate([X[:, [0, 1]], X[:, [1, 2]], X[:, [2, 0]]]); e = e[s[e[:, 0]] != s[e[:, 1]]]; e = np.unique(np.sort(e, 1), axis=0); i, j = e.T; t = np.clip(phi[i] / (phi[i] - phi[j]), .03, .97); key = {(a, b): n0 + k for k, (a, b) in enumerate(e.tolist())}
    out = {k: np.concatenate([a, a[i] * (1 - t.reshape(-1, *[1] * (a.ndim - 1))) + a[j] * t.reshape(-1, *[1] * (a.ndim - 1))]) for k, a in A.items()}
    for k in ('g', 'fresh', 'arm'): out[k][n0:] = A[k][i]
    out['at'][n0:] = -1; mid = lambda a, b: key[(a, b) if a < b else (b, a)]; tri, lab = [], []
    for a, b, c in X.tolist():
        while not (s[a] != s[b] and s[a] != s[c]): a, b, c = b, c, a
        p, q = mid(a, b), mid(a, c); tri += [(a, p, q), (p, b, c), (p, c, q)]; lab += [s[a], s[b], s[b]]
    return out, np.r_[F[0], np.array(tri, int).reshape(-1, 3)], np.r_[Q[0], np.array(lab, bool)]
# ---- his head away
A, f, up = split(A, f, A['v'][:, 2] + SLOPE * (A['v'][:, 1] - UP[1] - Y0) - CUT, None); f = f[~up]; say('neck cut', len(A['v']), len(f))
phi = np.minimum(top(A['v']), (.42 - A['armw']) * 1.1); A, f, T_ = split(A, f, phi, None); ph2 = np.where(A['arm'] > .5, -1., shorts(A['v'])); lab = T_.copy(); A, f2, S_ = split({**A, 'k': np.zeros(len(A['v']))}, f, ph2, None)
cen = cKDTree(A['v'][f2].mean(1)); T_ = (lambda q: lab[q])(cKDTree(A['v'][:len(phi)][f].mean(1) if False else np.array([A['v'][t].mean(0) for t in f])).query(A['v'][f2].mean(1))[1]) & (A['v'][f2].mean(1)[:, 2] > 11); f = f2; cloth = T_ | S_; say('top', T_.sum(), 'shorts', S_.sum())
# ---- places, each once
P0 = np.round(A['v'] * 20000).astype(np.int64) + 2 ** 20; key = (P0 @ np.array([1, 2 ** 21, 2 ** 42])) * 1 + 0; side = (A['arm'] > .5).astype(np.int64); _, fst, pl = np.unique(np.stack([key, side], 1), axis=0, return_index=True, return_inverse=True); pl = pl.ravel(); V = A['v'][fst].copy(); fp = pl[f]; ok = (fp[:, 0] != fp[:, 1]) & (fp[:, 1] != fp[:, 2]) & (fp[:, 0] != fp[:, 2]); f, fp, cloth, T_, S_ = f[ok], fp[ok], cloth[ok], T_[ok], S_[ok]; N = len(V); rim = V[:, 0] < 1e-6
on = np.zeros(N, bool); on[fp[cloth].ravel()] = True; off_ = np.zeros(N, bool); off_[fp[~cloth].ravel()] = True; hem = on & off_; say('places', N, 'hem', hem.sum())
G = graph(fp, N); Gc = graph(fp[cloth], N); used = on | off_
# the cloth lies smooth: no muscle and no old hem shows through; its own hems stay where they were cut
inner = on & ~hem; dh = np.full(N, 9.); T = cKDTree(V[hem]); dh[on | off_] = T.query(V[on | off_])[0]; a = (inner * sm(.0, .10, dh))[:, None]; old = V.copy()
from scipy.sparse.linalg import splu
Lc = (Gc - sp.identity(N)).tocsr()[inner]; U = np.flatnonzero(inner); K_ = np.flatnonzero(~inner); M_ = Lc.T @ Lc; edge = np.linalg.norm(V[fp[:, 0]] - V[fp[:, 1]], axis=1).mean(); al = (np.where(V[:, 2] < 11, .75, .40) / edge) ** 4 * .1; Du = sp.diags(1 / al[U])
for c in range(3):
    if c == 0: u_ = np.flatnonzero(inner & ~rim); k_ = np.flatnonzero(~(inner & ~rim))
    else: u_, k_ = U, K_
    V[u_, c] = splu((M_[u_][:, u_] + sp.diags(1 / al[u_])).tocsc(), permc_spec='MMD_AT_PLUS_A').solve(V[u_, c] / al[u_] - M_[u_][:, k_] @ V[k_, c])
V[rim, 0] = 0
# a hem is a calm line too
E = np.stack([fp, np.roll(fp, -1, 1)], 2).reshape(-1, 2); hh = hem[E].all(1); eh = E[hh]; Hm = sp.csr_matrix((np.ones(2 * len(eh)), (np.r_[eh[:, 0], eh[:, 1]], np.r_[eh[:, 1], eh[:, 0]])), (N, N)); Hm.data[:] = 1; dg = np.asarray(Hm.sum(1)).ravel()
def nm(V, F): c = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n = np.stack([np.bincount(F.ravel(), np.repeat(c[:, k], 3), N) for k in range(3)], 1); n[rim, 0] = 0; return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
n = nm(V, fp); lift = np.where(on, .040 * np.sqrt(1 - (1 - np.clip(dh / .05, 0, 1)) ** 2), 0.); V = V + n * lift[:, None]; V[rim, 0] = 0; V[:, 0] = np.maximum(V[:, 0], 0)
np.savez(W + 'dressed.npz', V=V, fp=fp, f=f, cloth=cloth, T=T_, S=S_, pl=pl, rim=rim, dh=dh, on=on, hem=hem, **{'A_' + k: a for k, a in A.items()}); rgb = np.full((N, 3), .33); rgb[on] = (.05, .055, .065)
draw(V, fp, W + '../shots/dressed.png', rgb=rgb, half=True); say('drawn')
