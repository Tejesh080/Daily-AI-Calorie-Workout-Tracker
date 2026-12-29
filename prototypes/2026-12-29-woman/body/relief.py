"""fit.npz -> rest.npz: his relief at a part of its height on her shape, stood up on the skeleton she will move with."""
import numpy as np, json, scipy.sparse as sp; from load import *; from draw import *
sm = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1)); d = np.load(W + 'fit.npz'); x, f, h, rim, new = (d[k] for k in ('x', 'f', 'h', 'rim', 'new')); bones = list(d['bones']); hb = {b: h[:, i] for i, b in enumerate(bones)}; N = len(x)
rough, fine = d['K5'], d['X']; arm = hb['arm'] + hb['fore']; leg = hb['thigh'] + hb['shin']; low = hb['fore'] * sm(0, 1, (10.9 - rough[:, 2]) / .8); t = .50 + .12 * hb['fore'] + .22 * low - .06 * leg + .35 * sm(13.9, 14.5, rough[:, 2]) * (rough[:, 0] < .9)
X = rough * (1 - t[:, None]) + fine * t[:, None]
S = {q: (np.array(a), np.array(c)) for q, a, c in json.load(open(W + 'bones.json'))['S']}
J = {k: np.array(v) for k, v in dict(sh=(1.48, .47, 13.72), el=(2.38, .86, 11.55), wr=(3.02, .06, 9.72), hip=(.94, -.15, 8.90), knee=(1.19, -.28, 4.98), ankle=(1.36, .10, .87)).items()}
sh = np.array([1.50, .50, 13.70]); el = sh + (S['arm'][1] - S['arm'][0]); wr = el + (S['fore'][1] - S['fore'][0])
R = dict(hips=[0, .05, 8.85], spine=[0, .2, 10], chest=[0, .25, 11.6], neck=[0, .5, 14.4], head=[0, .25, 15.45], clav=[.22, .28, 13.88], sh=sh, el=el, wr=wr, hip=[.94, .05, 8.85], knee=[1.18, -.05, 4.95], ankle=[1.42, .42, .85], toe=[1.42 + .32 * .9, .42 - 1.42 * .95, .25])
R = {k: np.array(v, float) for k, v in R.items()}
def frame(u, n): u = u / np.linalg.norm(u); n = n - u * (n @ u); n = n / np.linalg.norm(n); return np.stack([u, n, np.cross(u, n)], 1)
def seg(a, c, a2, c2, k=1.): F, G = frame(c - a, np.array([0, 1., 0])), frame(c2 - a2, np.array([0, 1., 0])); A = G @ np.diag([np.linalg.norm(c2 - a2) / np.linalg.norm(c - a), k, k]) @ F.T; return lambda p: a2 + (p - a) @ A.T
up = np.array([0, .20, 0.]); B = {b: (lambda p: p + up) for b in ('pelvis', 'spine', 'chest', 'neck', 'head')}; B['pelvis'] = lambda p: p + np.array([0, .20, -.05]); B['clav'] = lambda p: p + np.array([.0, .12, -.01])
B['arm'] = seg(J['sh'], J['el'], sh, el, 1.03); B['fore'] = seg(J['el'], J['wr'], el, wr, 1.02); B['thigh'] = seg(J['hip'], J['knee'], R['hip'], R['knee']); B['shin'] = seg(J['knee'], J['ankle'], R['knee'], R['ankle'])
HAND = lambda p: wr + (p - S['fore'][1]) * .88; FOOT = lambda p: R['ankle'] + (p - S['foot'][0]) * np.array([.86, .95, 1.])
Y = np.zeros_like(X)
for i, b in enumerate(bones): Y += h[:, i:i + 1] * (HAND(x) if b in ('hand', 'i1', 'i2', 'm1', 'm2', 'r1', 'r2', 'p1', 'p2', 't1', 't2', 't3') else FOOT(x) if b in ('foot', 'toe') else B[b](X))
# slimmer fingers: each point comes nearer to the line of its own bone
for b in ('i1', 'i2', 'm1', 'm2', 'r1', 'r2', 'p1', 'p2', 't1', 't2', 't3'):
    a_, c_ = HAND(S[b][0]), HAND(S[b][1]); u = (c_ - a_) / np.linalg.norm(c_ - a_); w = Y - a_; Y = Y - (h[:, bones.index(b)] * .13)[:, None] * (w - (w @ u)[:, None] * u)
Y[rim, 0] = 0
def graph(f, n): e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2); e = np.r_[e, e[:, ::-1]]; A = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); A.data[:] = 1; return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
G = graph(f, N)
# the armpit: he hides its edge in a fold, she shows it. Calm there, the more the nearer to the cut
from scipy.spatial import cKDTree
near = cKDTree(Y[new]).query(Y)[0]; pit = ((1 - sm(.0, .42, near)) * (Y[:, 0] > .6))[:, None]
for _ in range(120): Y = Y + .55 * pit * (G @ Y - Y); Y[rim, 0] = 0
np.savez(W + 'rest.npz', Y=Y, f=f, h=h, x=x, first=d['first'], inv=d['inv'], rim=rim, new=new, bones=d['bones'], **{'J_' + k: v for k, v in R.items()})
draw(Y, f, W + '../shots/rest.png', half=True); print({k: v.round(3).tolist() for k, v in R.items()})
