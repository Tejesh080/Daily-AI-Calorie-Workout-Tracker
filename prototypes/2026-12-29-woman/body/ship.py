"""her.pts, her.tri, her.w -> two small files that the app's own readers read: her-body.bin (readBody) and her-bones.bin (readSkin, with no new skin of its own). ship.py FOLDER"""
import sys, numpy as np, zlib; from collections import deque; from load import W
R = np.fromfile(W + 'her.pts', np.uint8).reshape(-1, 20); I = R.view(np.int16); F = np.fromfile(W + 'her.tri', np.uint32).reshape(-1, 3).astype(int); B = np.fromfile(W + 'her.w', np.uint8).reshape(-1, 8).astype(int); P = I[:, :3].astype(int); g = R[:, 6].astype(int); n = len(R); part = g[F].min(1); mid = P[F].mean(1)
# the triangles one after the other as neighbours, the points as they are first met: small steps from one to the next
e = np.sort(np.stack([F, np.roll(F, -1, 1)], 2).reshape(-1, 2), 1); k = e[:, 0].astype(np.int64) * n + e[:, 1]; o = np.argsort(k, kind='stable'); s = k[o]; sa = np.flatnonzero(s[1:] == s[:-1]); adj = [[] for _ in range(len(F))]
for p, r in zip((o[sa] // 3).tolist(), (o[sa + 1] // 3).tolist()): adj[p].append(r); adj[r].append(p)
seen = bytearray(len(F)); order = []; pl = part.tolist()
for s0 in np.lexsort((-mid[:, 2], part)).tolist():
    if seen[s0]: continue
    Q = deque([s0]); seen[s0] = 1; mine = pl[s0]
    while Q:
        t = Q.popleft(); order.append(t)
        for r in adj[t]:
            if not seen[r] and pl[r] == mine: seen[r] = 1; Q.append(r)
new = [-1] * n; u = []; ix = []; FL = F.tolist()
for t in order:
    for p in FL[t]:
        if new[p] < 0: new[p] = len(u); u.append(p); ix.append(0)
        else: ix.append(len(u) - new[p])
u = np.array(u); q3 = lambda a, k: np.round(a * k).astype(int); nn = I[u, 4:7] / 32767.; nn = np.where((np.abs(nn).sum(1) > .1)[:, None], nn, [0, -1., 0]); oc = nn / np.abs(nn).sum(1)[:, None]; ox, oy = oc[:, 0].copy(), oc[:, 1].copy(); m = oc[:, 2] < 0; ox[m], oy[m] = (1 - np.abs(oc[m, 1])) * np.where(oc[m, 0] >= 0, 1, -1), (1 - np.abs(oc[m, 0])) * np.where(oc[m, 1] >= 0, 1, -1)
def var(a): a = np.asarray(a, np.int64); V = np.stack([(a >> (7 * i)) & 127 for i in range(4)], 1); L = 1 + (a > 127) + (a > 16383) + (a > 2097151); keep = np.arange(4) < L[:, None]; V = V | np.where(np.arange(4) < (L - 1)[:, None], 128, 0); return V[keep].astype(np.uint8).tobytes()
zz = lambda a: np.where(a >= 0, 2 * a, -2 * a - 1); dl = lambda a: zz(np.diff(np.r_[0, a]))
def runs(a):  # a step of nothing is followed by how many more of them come
    d = dl(a); out = []; z = d == 0; st = np.flatnonzero(z & ~np.r_[False, z[:-1]]); en = np.flatnonzero(z & ~np.r_[z[1:], False]); ln = dict(zip(st.tolist(), (en - st).tolist())); i = 0; D = d.tolist(); N = len(D)
    while i < N:
        out.append(D[i]); i += 1
        if D[i - 1] == 0: k = ln[i - 1]; out.append(k); i += k
    return var(out)
rows = [P[u, 0], P[u, 1], P[u, 2], q3(ox, 1000), q3(oy, 1000), g[u], np.round(R[u, 7] / 2).astype(int), np.round(R[u, 14] / 2).astype(int), np.round(R[u, 15] / 4).astype(int), I[u, 8].astype(int), I[u, 9].astype(int)]
fr = (g[u] >= 16) & (g[u] < 32); body = var([len(u), len(order)]) + b''.join(var(dl(r)) for r in rows) + var(ix); b, w = B[u, :4].copy(), B[u, 4:]; b[w == 0] = 0; bones = var([len(u), 0, 0]) + b''.join(runs(b[:, k]) for k in range(4)) + b''.join(runs(w[:, k]) for k in (1, 2, 3))
for name, x in (('her-body', body), ('her-bones', bones)): open(f'{sys.argv[1]}/{name}.bin', 'wb').write(x); print(name, len(x), 'bytes, packed', len(zlib.compress(x, 6)))
print(len(u), 'points', len(order), 'faces')
