"""her.npz -> her.npz: the middle seam of the cloth runs as even as the cloth beside it, without small dents. After finish.py, before rig2.py"""
import numpy as np; from scipy.spatial import cKDTree; from load import *
d = dict(np.load(W + 'her.npz')); P, F, kind, place, N, ao = d['P'].copy(), d['F'], d['kind'], d['place'], d['n'].copy(), d['ao'].copy()
clo = np.zeros(len(P), bool); clo[np.unique(F[kind == 1])] = True; first = np.full(len(P), -1); first[place[::-1]] = np.arange(len(place))[::-1]; at = {}
for a, p in enumerate(place): at.setdefault(int(p), []).append(a)


def even(strip, near, far, reach):
    """The points of a narrow strip along the seam, laid level with the cloth that is `near` to `far` from it."""
    side = np.flatnonzero(clo & (P[:, 0] >= near) & (P[:, 0] < far)); T = cKDTree(P[side][:, 1:]); done = []
    for i in strip:
        j = side[T.query_ball_point(P[i, 1:], reach * 2.5)]
        if len(j) < 6: continue
        q = P[j][:, 1:]; w = np.exp(-((P[j][:, 0] - near) / .07) ** 2 - ((q - P[i, 1:]) ** 2).sum(1) / reach ** 2) + 1e-9; m = (q * w[:, None]).sum(0) / w.sum(); C = ((q - m) * w[:, None]).T @ (q - m); val, vec = np.linalg.eigh(C)
        if val[0] > .2 * val[1]: continue
        done.append((i, (P[i, 1:] - m) @ vec[:, 0], vec[:, 0], j[np.argsort(((P[j] - P[i]) ** 2).sum(1))[:6]]))
    for i, off, v, _ in done:
        if abs(off) > .003: P[i, 1:] -= v * off * (1 - (P[i, 0] / near) ** 4)
    print('strip', len(strip), 'moved', sum(abs(t[1]) > .003 for t in done), 'most', round(max(abs(t[1]) for t in done), 3))
    # its light and its shadow are those of the cloth beside it
    for i, off, v, j in done:
        n = N[first[j]].sum(0); n[0] *= P[i, 0] / near; n /= np.linalg.norm(n)
        for a in at[int(i)]: N[a] = n
        ao[i] = max(ao[i], ao[j].mean())


# not between the legs, where the seam is round; the groove of the breastbone on the front of the top is wider
even(np.flatnonzero(clo & (P[:, 0] < .022) & (P[:, 2] > 8.6)), .022, .2, .08)
even(np.flatnonzero(clo & (P[:, 0] < .11) & (P[:, 2] > 11.9) & (P[:, 1] < 0)), .11, .32, .10)
d['P'], d['n'], d['ao'] = P, N, ao; np.savez(W + 'her.npz', **d)
