"""Where the body rests: how far each part of her is from what carries it, beside his. Two poses of each exercise."""
import json, sys, numpy as np; from multiprocessing import Pool; from scipy.spatial import cKDTree; import touch as t
PART = {'pelvis': 'seat', 'thigh': 'seat', 'spine': 'back', 'chest': 'back', 'clav': 'back', 'neck': 'head', 'head': 'head', 'shin': 'leg', 'foot': 'foot', 'toe': 'foot', 'arm': 'arm', 'fore': 'arm', 'hand': 'hand'}
WANT = ('bench', 'pad', 'chair', 'box', 'roller', 'board', 'wall', 'barbell', 'dumbbell', 'kettle', 'load', 'sleeve'); PN = np.array([PART[n] for n in t.NAMES])
def one(a):
    n, i = a; out = {}
    for who in ('him', 'her'):
        d = t.D[who]['out'][n][i]; b = t.B[who]; dom = PN[b[1][:, 0]]; L, R = t.skin(b, d['l']), t.skin(b, d['r']) * [-1, 1, 1]; P = np.r_[L, R]; dd = np.r_[dom, dom]
        if d['roll']: c, s = np.cos(np.radians(d['roll'][0])), np.sin(np.radians(d['roll'][0])); P = np.c_[P[:, 0] * c + P[:, 2] * s, P[:, 1], P[:, 2] * c - P[:, 0] * s + d['roll'][1]]
        for q in set(PN): k = dd == q; z = P[k, 2].min(); (z < .5) and out.setdefault(('floor', q), {}).update({who: (z, (0, 0, 1))})
        rng = np.random.default_rng(1)
        for p in d['puts']:
            if not p['mesh'].startswith(WANT): continue
            S, N = t.samples(t.D[who]['meshes'][p['mesh']], p, rng); near = (P > S.min(0) - .6).all(1) & (P < S.max(0) + .6).all(1)
            if not near.any(): continue
            Q, dq = P[near], dd[near]; q, k = cKDTree(S).query(Q); sg = ((Q - S[k]) * N[k]).sum(1); q = np.where(sg < 0, -q, q); q = np.where((sg < 0) & (q < -.9), 9, q)
            for w in set(dq) - {'hand'}:
                e = np.flatnonzero(dq == w); j = e[q[e].argmin()]; o = out.setdefault((p['mesh'], w), {}); v = (q[j], tuple(N[k[j]].round(1)))
                if who not in o or v[0] < o[who][0]: o[who] = v
    return n, i, out
if __name__ == '__main__':
    only = sys.argv[1:]; jobs = [(n, i) for n, l in t.D['her']['out'].items() if not only or n in only for i in ([0, 2] if len(l) > 2 else range(len(l)))]
    with Pool(4) as pool: res = pool.map(one, jobs, 3)
    for n, i, o in res:
        l = []
        for (m, w), v in sorted(o.items()):
            a, b = v.get('him', (9,))[0], v.get('her', (9,))[0]
            if min(a, b) < .30 and (only or abs(a - b) > .07): l.append(f"{m.split(' ')[0]}/{w} {a:.2f}>{b:.2f} {tuple(float(x) for x in v.get('her', v.get('him'))[1]) if m != 'floor' else ''}")
        if l: print(f'{n} {i}: ' + '; '.join(l))
