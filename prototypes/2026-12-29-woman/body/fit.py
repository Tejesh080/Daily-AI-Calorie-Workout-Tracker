"""The man's surface laid over her shape: his mesh is moved bone by bone to her joints, then pulled smoothly onto her skin. -> fit.npz"""
import numpy as np, scipy.sparse as sp, time, json; from scipy.sparse.linalg import splu; from scipy.spatial import cKDTree; from load import *; from draw import normals
t0 = time.time(); say = lambda *a: print(*a, round(time.time() - t0, 1), flush=True); sm = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1))
m = man(); d = np.load(W + 'w.npz'); H = d['H']; bones = list(d['bones']); r16 = m['raw'].view(np.int16)[:, :3].astype(np.int64)
key = ((r16 + 40000) @ np.array([1, 100000, 10 ** 10])) * 2 + np.load(W + 'light2.side.npy'); _, first, inv = np.unique(key, return_index=True, return_inverse=True); x = m['v'][first]; f = inv[m['f']]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; h = H[first]; h = h / h.sum(1, keepdims=True); N = len(x); rim = x[:, 0] < 1e-6
used = np.zeros(N, bool); used[f.ravel()] = True; say('points', N, 'unused', (~used).sum())
S = {q: (np.array(a), np.array(c)) for q, a, c in json.load(open(W + 'bones.json'))['S']}; C = {q: (np.array(a), np.array(c)) for q, a, c in json.load(open(W + 'bones.json'))['C']}
# her joints as she stands (muscles.mjs), her ankle put as low as his is on the malleoli
J = dict(sh=(1.48, .47, 13.72), el=(2.38, .86, 11.55), wr=(3.02, .06, 9.72), hip=(.94, -.15, 8.90), knee=(1.19, -.28, 4.98), ankle=(1.36, .10, .87), toe=(1.62, -1.18, .24)); J = {k: np.array(v) for k, v in J.items()}
def frame(u, n): u = u / np.linalg.norm(u); n = n - u * (n @ u); n = n / np.linalg.norm(n); return np.stack([u, n, np.cross(u, n)], 1)
def seg(a, c, a2, c2, k, ref=(0., 1., 0.)):
    F, G = frame(c - a, np.array(ref)), frame(c2 - a2, np.array(ref)); s = np.linalg.norm(c2 - a2) / np.linalg.norm(c - a); A = G @ np.diag([s, k, k]) @ F.T; return lambda p: a2 + (p - a) @ A.T
T = {}
shift = lambda a, a2, s: (lambda p: np.array(a2) + (p - np.array(a)) * np.array(s))
T['pelvis'] = shift((0, .05, 8.85), (0, -.10, 8.90), (1.0, .98, 1.)); T['spine'] = shift((0, .2, 10.), (0, -.08, 10.05), (.90, .95, 1.)); T['chest'] = shift((0, .25, 11.6), (0, -.05, 11.62), (.82, .92, .98)); T['neck'] = shift((0, .5, 14.4), (0, .18, 14.35), (.78, .86, 1.)); T['head'] = shift((0, .05, 15.6), (0, .05, 15.35), (.95, .95, .95))
T['clav'] = lambda p: np.array([.22, .1, 13.85]) + (p - np.array([.25, .25, 13.95])) * np.array([(1.48 - .22) / 1.60, .85, .95])
T['arm'] = seg(*S['arm'], J['sh'], J['el'], .80); T['fore'] = seg(*S['fore'], J['el'], J['wr'], .82)
hd = S['hand'][1] - S['hand'][0]; hd2 = np.array([.45, -.38, -.92]); hd2 = hd2 / np.linalg.norm(hd2) * np.linalg.norm(hd) * .88
hand = seg(*S['hand'], J['wr'], J['wr'] + hd2, .82)
for b in ('hand', 'i1', 'i2', 'm1', 'm2', 'r1', 'r2', 'p1', 'p2', 't1', 't2', 't3'): T[b] = hand
T['thigh'] = seg(*S['thigh'], J['hip'], J['knee'], .97); T['shin'] = seg(*S['shin'], J['knee'], J['ankle'], .90)
foot = lambda p: J['ankle'] + (p - S['foot'][0]) * np.array([.86, .95, .87 / .85]); T['foot'] = foot; T['toe'] = foot
X = sum(h[:, i:i + 1] * T[b](x) for i, b in enumerate(bones)); X[rim, 0] = 0; X0 = X.copy()
# ---- her skin: the half that also gives the head, a little calmer than it is so that no seam of the clothes is copied
v, fw, _ = woman(); v = v * [-1, 1, 1]; fw = fw[:, ::-1]; k = (v[:, 0] > -.25)[fw].all(1); g = fw[k]; u, gi = np.unique(g, return_inverse=True); v = v[u]; g = gi.reshape(-1, 3)
def graph(f, n):
    e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2); e = np.r_[e, e[:, ::-1]]; A = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); A.data[:] = 1; return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
G = graph(g, len(v)); vs = v.copy(); edge = np.linalg.norm(v[g[:, 0]] - v[g[:, 1]], axis=1).mean(); say('her points', len(v), 'edge', edge.round(3))
for _ in range(60): vs = .4 * vs + .6 * (G @ vs)
nw = normals(vs, g); tree = cKDTree(vs); say('her skin')
# ---- pulled onto it
L = (graph(f, N) - sp.identity(N)).tocsr(); L = sp.diags(used.astype(float)) @ L; e_ = np.linalg.norm(x[f[:, 0]] - x[f[:, 1]], axis=1).mean(); hb = {b: h[:, i] for i, b in enumerate(bones)}; fingers = sum(hb[b] for b in ('hand', 'i1', 'i2', 'm1', 'm2', 'r1', 'r2', 'p1', 'p2', 't1', 't2', 't3')); toes = hb['toe'] + .0 * hb['foot']
new = np.zeros(N, bool); new[inv[len(np.frombuffer(open(W + 'light.pts', 'rb').read(), np.uint8)) // 20:]] = True   # the skin of the armpit: it follows
# the lowest places of his trunks on the middle line go to where her legs part
mark = np.flatnonzero(rim & (x[:, 2] < 7.72) & (x[:, 2] > 7.2)); AT = np.c_[np.zeros(len(mark)), X0[mark, 1] * .75, 8.13 + .10 * (np.abs(x[mark, 1] - .05) / .45) ** 2]; say('marks', len(mark), x[mark].min(0).round(2), x[mark].max(0).round(2)); keep = {}
P = (L.T @ L).tocsc(); mirror = rim
for it, (len_, far) in enumerate([(3.2, 1.2), (2.4, 1.0), (1.8, .8), (1.3, .7), (1.0, .6), (.8, .5), (.6, .45), (.5, .4), (.42, .35), (.36, .3)]):
    n = normals(X, f); D, I = tree.query(X, 16); ok = (nw[I] * n[:, None]).sum(2) > .55; cost = np.where(ok, D, 9.); j = cost.argmin(1); q = I[np.arange(N), j]; dist = cost[np.arange(N), j]; good = dist < far
    w = good * (1 - sm(.15, .6, fingers)) * (1 - sm(.10, .45, toes + hb['foot'])) * (1 - sm(15.0, 15.4, X[:, 2])) * ~new * np.clip((nw[q] * n).sum(1), 0, 1)
    shorts = sm(7.25, 7.5, X[:, 2]) * (1 - sm(8.2, 8.7, X[:, 2])) * (X[:, 0] < 2.3); w = w * (1 - .97 * shorts); pit = (np.abs(X[:, 2] - 12.6) < .7) * (X[:, 0] > 1.05) * (X[:, 0] < 1.9); w = w * (1 - .8 * pit)
    move = n * ((vs[q] - X) * n).sum(1)[:, None]; aim = np.where(good[:, None], X + move, X0) - X0; w = np.maximum(w, .004); aim[mark] = AT - X0[mark]; w[mark] = 6; al = (len_ / e_) ** 4 * .02
    A = (al * P + sp.diags(w + 1e-9)).tocsc(); lu = splu(A, permc_spec='MMD_AT_PLUS_A', diag_pivot_thresh=0., options=dict(SymmetricMode=True)); Dn = np.zeros_like(X)
    for c in range(3):
        if c == 0: big = sp.diags(w + 1e-9 + 1e7 * rim); lu0 = splu((al * P + big).tocsc(), permc_spec='MMD_AT_PLUS_A', diag_pivot_thresh=0., options=dict(SymmetricMode=True)); Dn[:, 0] = lu0.solve(w * aim[:, 0])
        else: Dn[:, c] = lu.solve(w * aim[:, c])
    X = X0 + Dn; X[rim, 0] = 0; keep[it] = X.copy(); r = np.abs(((vs[q] - X) * nw[q]).sum(1))[(w > .3)]; say('round', it, 'fits', good.mean().round(3), 'gap', np.percentile(r, [50, 90, 99]).round(3))
np.savez(W + 'fit.npz', X=X, K4=keep[4], K5=keep[5], K7=keep[7], X0=X0, x=x, f=f, h=h, first=first, inv=inv, rim=rim, new=new, bones=np.array(bones), vs=vs, g=g); say('done')
