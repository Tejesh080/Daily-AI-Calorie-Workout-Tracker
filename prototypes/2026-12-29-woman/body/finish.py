"""dressed.npz + head.npz -> her.pts, her.tri, her.w, her.json: what the app draws, with her 26 bones"""
import bpy, numpy as np, scipy.sparse as sp, time, json; from scipy.spatial import cKDTree; from load import *; from draw import *
t0 = time.time(); say = lambda *a: print(*a, round(time.time() - t0, 1), flush=True); sm = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1))
d = np.load(W + 'dressed.npz'); hd = np.load(W + 'head.npz'); r = np.load(W + 'rest.npz'); CUT, SLOPE, Y0 = hd['cut']; UP = np.array([0, .20, 0.]); V, fp, f, cloth, pl, dh, on, hem = (d[k] for k in ('V', 'fp', 'f', 'cloth', 'pl', 'dh', 'on', 'hem')); A = {k[2:]: d[k] for k in d.files if k.startswith('A_')}; N = len(V)
def graph(f, n): e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2); e = np.r_[e, e[:, ::-1]]; A = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); A.data[:] = 1; return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def rimloop(F, V, low):
    e = np.stack([F, np.roll(F, -1, 1)], 2).reshape(-1, 2); k = np.sort(e, 1); key = k[:, 0].astype(np.int64) * len(V) + k[:, 1]; u, i, c = np.unique(key, return_index=True, return_counts=True); b = e[i[c == 1]]; b = b[(np.abs(low[b]) < .02).all(1)]; p = np.unique(b); q = V[p]; th = np.arctan2(q[:, 0], -(q[:, 1] - np.median(q[:, 1]))); return p[np.argsort(th)], np.sort(th)
# ---- the neck: his column meets hers, then a zip between the two edges
hv, hf, hn, hp = hd['V'] + UP, hd['F'], hd['n'], hd['p']; low = lambda v: v[:, 2] + SLOPE * (v[:, 1] - UP[1] - Y0) - CUT
La, _ = rimloop(fp, V, low(V)); Lb, _ = rimloop(hf, hv, low(hv)); c = np.array([0, (hv[Lb, 1].min() + hv[Lb, 1].max()) / 2]); ang = lambda v: np.arctan2(v[:, 0], -(v[:, 1] - c[1])); La, Lb = La[np.argsort(ang(V[La]))], Lb[np.argsort(ang(hv[Lb]))]; say('neck', len(La), len(Lb), V[La].min(0).round(2), V[La].max(0).round(2), hv[Lb].min(0).round(2), hv[Lb].max(0).round(2))
ta, tb = ang(V[La]), ang(hv[Lb]); at = np.stack([np.interp(ta, tb, hv[Lb, k]) for k in range(3)], 1); gap = at - V[La]; print('gap at the neck', np.linalg.norm(gap, axis=1).max().round(3)); nb = cKDTree(V[La]); q = (V[:, 2] > 13.4) & (np.hypot(V[:, 0], V[:, 1] - c[1]) < 1.6); D, I = nb.query(V[q], 8); w = np.exp(-(D / (D[:, :1] + .02)) ** 2); w /= w.sum(1, keepdims=True); V[q] += (gap[I] * w[..., None]).sum(1) * (1 - sm(0, .55, D[:, 0]))[:, None]
for _ in range(3):  # loose flaps that making her lighter left on the skin
    e = np.sort(np.stack([hf, np.roll(hf, -1, 1)], 2).reshape(-1, 2), 1); key = e[:, 0].astype(np.int64) * len(hv) + e[:, 1]; u_, inv, cnt = np.unique(key, return_inverse=True, return_counts=True); free_ = (cnt[inv] == 1) & ~((hv[e][:, :, 0].max(1) < 1e-5) | (np.abs(low(hv)[e]).max(1) < .02)); flap = free_.reshape(-1, 3).sum(1) >= 2; hf = hf[~flap]
split_ = hp > .5; hF = []; hP = {}  # the hairline is cut as a smooth line
def cut(V, F, ex, phi):
    s = phi > 0; n0 = len(V); sf = s[F]; pure = sf.all(1) | (~sf).all(1); X = F[~pure]; e = np.concatenate([X[:, [0, 1]], X[:, [1, 2]], X[:, [2, 0]]]); e = np.unique(np.sort(e[s[e[:, 0]] != s[e[:, 1]]], 1), axis=0); i, j = e.T; t = np.clip(phi[i] / (phi[i] - phi[j]), .05, .95)[:, None]; key = {(a, b): n0 + k for k, (a, b) in enumerate(e.tolist())}; mid = lambda a, b: key[(a, b) if a < b else (b, a)]; tri, lab = [], []
    for a, b, c_ in X.tolist():
        while not (s[a] != s[b] and s[a] != s[c_]): a, b, c_ = b, c_, a
        p, q = mid(a, b), mid(a, c_); tri += [(a, p, q), (p, b, c_), (p, c_, q)]; lab += [s[a], s[b], s[b]]
    return np.r_[V, V[i] * (1 - t) + V[j] * t], np.r_[F[pure], np.array(tri, int).reshape(-1, 3)], np.r_[sf[pure, 0], np.array(lab, bool)], [np.r_[x, x[i] * (1 - t) + x[j] * t] for x in ex]
Gh = graph(hf, len(hv)); phi = hp - .5
for _ in range(4): phi = .5 * phi + .5 * (Gh @ phi)
hv, hf, hair, (hn,) = cut(hv, hf, [hn], phi); hn /= np.linalg.norm(hn, axis=1)[:, None]
i = j = 0; Z = []; Pa, Pb = La, Lb + N; Q = np.r_[V, hv]
while i < len(Pa) - 1 or j < len(Pb) - 1:
    if j == len(Pb) - 1 or (i < len(Pa) - 1 and np.linalg.norm(Q[Pa[i + 1]] - Q[Pb[j]]) < np.linalg.norm(Q[Pa[i]] - Q[Pb[j + 1]])): Z.append((Pa[i], Pa[i + 1], Pb[j])); i += 1
    else: Z.append((Pa[i], Pb[j + 1], Pb[j])); j += 1
Z = np.array(Z); own = set((np.stack([fp, np.roll(fp, -1, 1)], 2).reshape(-1, 2) @ [1 << 32, 1]).tolist()); same = np.mean([(int(a) << 32) + int(b) in own for a, b in zip(Pa[:-1], Pa[1:])]); say('strip: its edges run as the neck\'s own do', same.round(2)); Z = Z[:, ::-1] if same > .5 else Z  # a strip that runs the same way as its neighbour is inside out
P = Q; F_all = np.r_[fp, Z, hf + N]; kind = np.r_[np.where(cloth, 1, 0), np.zeros(len(Z), int), np.where(hair, 2, 0)]; M = len(P); rim = P[:, 0] < 1e-6; P[rim, 0] = 0   # 0 skin, 1 cloth, 2 hair
# the middle line is where the half ends, and nothing else is: points that were pressed flat onto it go back beside it
e = np.sort(np.stack([F_all, np.roll(F_all, -1, 1)], 2).reshape(-1, 2), 1); key = e[:, 0].astype(np.int64) * M + e[:, 1]; u_, i_, c_ = np.unique(key, return_index=True, return_counts=True); end = np.zeros(M, bool); end[e[i_[c_ == 1]].ravel()] = True; end &= P[:, 0] < .06; flat = rim & ~end; say('pressed flat', flat.sum(), 'ends put on the line', (end & ~rim).sum()); rim = end; P[rim, 0] = 0
G0 = graph(F_all, M); free = np.zeros(M); free[flat] = 1
for _ in range(3): free = np.maximum(free, G0 @ free)
free = np.where(free > 0, np.minimum(1, free * 3), 0)
for _ in range(120): P = P + (.6 * free)[:, None] * (G0 @ P - P); P[rim, 0] = 0
say('still flat', ((P[:, 0] < 1e-4) & ~rim).sum())
seam = cKDTree(np.r_[P[La], P[Lb + N]]).query(P)[0]; ring = 1 - sm(.02, .16, seam); skinF = F_all[kind != 1]; Gs = graph(skinF, M); has = np.zeros(M, bool); has[np.unique(skinF)] = True; ring[~has] = 0
for _ in range(8): P = P + (ring * .6)[:, None] * (Gs @ P - P); P[rim, 0] = 0
# the cloth ironed: no face of it stands across its neighbours (it showed as specks under a raised arm)
Fc_ = F_all[kind == 1]; Gk, Gf = graph(Fc_, M), graph(F_all, M); arm = lambda P: 1 - sm(.0, .25, np.maximum(np.abs(P[:, 0] - 1.45) - .45, np.maximum(np.abs(P[:, 2] - 12.45) - .55, 0)))
clo = np.zeros(M, bool); clo[np.unique(Fc_)] = True; hem_ = np.zeros(M, bool); hem_[:N] = hem; soft = np.where(clo & ~hem_, arm(P), 0.)
for _ in range(40): P = P + (.5 * soft)[:, None] * (Gf @ P - P)
P[rim, 0] = 0
for t_ in range(80):
    c_ = np.cross(P[Fc_[:, 1]] - P[Fc_[:, 0]], P[Fc_[:, 2]] - P[Fc_[:, 0]]); u = c_ / np.maximum(np.linalg.norm(c_, axis=1), 1e-12)[:, None]; s_ = np.stack([np.bincount(Fc_.ravel(), np.repeat(c_[:, k], 3), M) for k in range(3)], 1); s_ /= np.maximum(np.linalg.norm(s_, axis=1), 1e-12)[:, None]
    for _ in range(8): s_ = .4 * s_ + .6 * (Gk @ s_)
    s_ /= np.maximum(np.linalg.norm(s_, axis=1), 1e-12)[:, None]; bad = (u * s_[Fc_].mean(1)).sum(1) < .55
    if t_ in (0, 79) or not bad.any(): say('cloth faces across', bad.sum(), 'round', t_)
    if not bad.any(): break
    mk = np.zeros(M); mk[np.unique(Fc_[bad])] = 1; mk = np.minimum(1, mk + Gf @ mk); P = P + (.5 * mk)[:, None] * (Gf @ P - P); P[rim, 0] = 0
# ---- which way the skin looks, cloth and skin apart where they meet
def nm(F): c_ = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); n = np.stack([np.bincount(F.ravel(), np.repeat(c_[:, k], 3), M) for k in range(3)], 1); n[rim, 0] = 0; return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
n0, n1 = nm(F_all[kind != 1]), nm(F_all[kind == 1]); k = np.arange(N, M); near = 1 - sm(0, .12, cKDTree(P[Lb + N]).query(P[k])[0]); n0[k] = hn * (1 - near)[:, None] + n0[k] * near[:, None]; n0 /= np.maximum(np.linalg.norm(n0, axis=1), 1e-12)[:, None]; wide = 1 - sm(.05, .42, seam); wide[~has] = 0
for _ in range(14): n0 = n0 + (wide * .7)[:, None] * (Gs @ n0 - n0); n0[rim, 0] = 0
n0 /= np.maximum(np.linalg.norm(n0, axis=1), 1e-12)[:, None]
# ---- under the cloth: which muscle, and how far inside it
g_at = np.full(N, 10); g_at[pl] = A['g'].astype(int); x, y, z = P[:N].T; trunk = (z < 10.25) & on; th = np.arctan2(x, -y + .05); g_at[trunk] = np.where((z[trunk] > 9.0) & (th[trunk] < 1.25), 9, 10)
front = trunk & (z < 7.98 + 1.0 * np.clip(x - .08, 0, 2)) & (z < 9.45) & (y < .28); g_at[front] = 5; seat = trunk & (y > .22) & (z > 7.90) & (z < 9.62 - .25 * sm(.9, 1.7, x)); g_at[seat] = 7; g_at[trunk & (y > .22) & (z < 7.84)] = 6
Gc = graph(fp[cloth], N); O = np.eye(11)[np.minimum(g_at, 10)]
for _ in range(14): O = .4 * O + .6 * (Gc @ O)
under = O[:, :10].argmax(1); ins = sm(.30, .95, O[np.arange(N), under]); ins = np.where(under == 0, ins * (.25 + .75 * sm(12.15, 13.0, z)), ins); ins[~on] = 0
# no edge that looks like a second garment: over the thigh it fades towards the hip, over the seat towards its own rim, the waistband stays dark
ins = np.where(under == 5, sm(.0, 1.05, (8.62 - z) / 1.1 + .20 * sm(.5, 1.5, x)) * sm(.38, 1.12, x) * np.sqrt(np.clip(ins, 0, 1)), ins)
seat_ = np.sqrt(((x - .86) / 1.02) ** 2 + ((z - 8.72) / 1.02) ** 2); ins = np.where(under == 7, 1 - sm(.35, 1.0, seat_), ins); ins = np.where((under == 9) & (z < 11), 0, ins); ins = np.where(under == 6, 0, ins)
for _ in range(12): ins = .5 * ins + .5 * (Gc @ ins)
top2 = np.sort(O, 1); ins = ins * sm(.03, .38, top2[:, -1] - top2[:, -2])
# ---- the points of the file: one for each place and each thing it belongs to
aw = P[f if False else fp]; skinf = ~cloth; pts = []; faces = []
ps = np.unique(f[skinf]); ns = {p: i for i, p in enumerate(ps.tolist())}; a = np.full(len(A['g']), -1); a[ps] = np.arange(len(ps)); faces.append(a[f[skinf]]); place = [pl[ps]]; grp = [A['g'][ps].astype(int) + 16 * (A['fresh'][ps] > .5)]; hd_ = cKDTree(P[:N][hem]).query(P[pl[ps]])[0]
e_ = [np.where(grp[0] % 16 < 10, np.minimum(A['e'][ps], hd_), np.minimum(A['e'][ps], .36))]; fu = [np.clip(A['fu'][ps] * .8, 0, 1)]; fib = [A['fib'][ps]]; lon = [A['lon'][ps]]; nn = [n0[pl[ps]]]; tot = len(ps); e_[0] = np.where(A['fresh'][ps] > .5, np.maximum(A['e'][ps], .3152), e_[0])
cp = np.unique(fp[cloth]); a = np.full(M, -1); a[cp] = np.arange(len(cp)) + tot; faces.append(a[fp[cloth]]); place.append(cp); lit = ins[cp] > .02; grp.append(np.where(lit, 32 + under[cp], 11)); e_.append(dh[cp]); fu.append(ins[cp]); xx, yy, zz = P[cp].T; fib.append(np.arctan2(xx, -yy + .1) * 1.3); lon.append(zz); nn.append(n1[cp]); tot += len(cp)
sk = np.r_[Z, hf[~hair] + N]; cp = np.unique(sk); a = np.full(M, -1); a[cp] = np.arange(len(cp)) + tot; faces.append(a[sk]); place.append(cp); grp.append(np.full(len(cp), 10)); hl = np.unique(hf[hair]) ; both_ = np.intersect1d(np.unique(hf[hair]), np.unique(hf[~hair])) + N; line = cKDTree(P[both_]); e_.append(line.query(P[cp])[0]); fu.append(np.zeros(len(cp))); fib.append(P[cp, 0]); lon.append(P[cp, 2]); nn.append(n0[cp]); tot += len(cp)
hf_ = hf[hair] + N; cp = np.unique(hf_); a = np.full(M, -1); a[cp] = np.arange(len(cp)) + tot; faces.append(a[hf_]); place.append(cp); grp.append(np.full(len(cp), 12)); e_.append(line.query(P[cp])[0]); fu.append(np.zeros(len(cp))); fib.append(P[cp, 0]); lon.append(P[cp, 2]); nn.append(n0[cp]); tot += len(cp)
place, grp, e_, fu, fib, lon, nn, faces = (np.concatenate(q) for q in (place, grp, e_, fu, fib, lon, nn, faces)); say('points', tot, 'faces', len(faces)); fade = 1 - sm(.04, .46, seam[place]); fade[(grp == 12) | (grp == 11) | (grp >= 16)] = 0; e_ = np.maximum(e_, .37 * fade); fu = fu * (1 - fade)
# ---- soft shadow, worked out on the whole of her
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; PV, PF = both(P, F_all); me = bpy.data.meshes.new('b'); me.from_pydata(PV.tolist(), [], PF.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(PF)); o = bpy.data.objects.new('b', me); s.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
at = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = at; mt = bpy.data.materials.new('m'); mt.use_nodes = True; me.materials.append(mt); s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.world = bpy.data.worlds.new('w'); s.world.light_settings.distance = 4.; s.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='AO'); ao = np.empty(len(PV) * 4, np.float32); at.data.foreach_get('color', ao); ao = ao.reshape(-1, 4)[:, 0]; ao = .5 * ao[:M] + .5 * ao[M:]; Ga = graph(F_all, M)
for _ in range(2): ao = .5 * ao + .5 * (Ga @ ao)
for _ in range(60): ao = ao + wide * .8 * (Ga @ ao - ao)
say('shadow', np.percentile(ao, [1, 10, 50, 90]).round(2))
np.savez(W + 'her.npz', P=P, F=F_all, kind=kind, place=place, grp=grp, e=e_, fu=fu, fib=fib, lon=lon, n=nn, faces=faces, ao=ao, rim=rim, **{k: r[k] for k in r.files if k.startswith('J_')}); C_ = np.full((tot, 3), .33); C_[grp == 12] = (.03, .033, .04); C_[(grp == 11) | (grp >= 32)] = (.05, .055, .065); u = (grp >= 32); C_[u] = C_[u] * (1 - fu[u][:, None] * .7) + np.array([[.5, .75, .05]]) * fu[u][:, None] * .5; draw(P[place], faces, W + '../shots/her.png', rgb=C_ * ao[place][:, None] ** .7, half=True)
