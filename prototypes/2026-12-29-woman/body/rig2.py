"""her.npz -> her.pts her.tri her.w her.json: which of the 26 bones each point follows"""
import bpy, numpy as np, scipy.sparse as sp, json, time; from scipy.sparse.linalg import splu; from load import *
t0 = time.time(); say = lambda *a: print(*a, round(time.time() - t0, 1), flush=True); sm = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1))
d = np.load(W + 'her.npz'); P, F, rim, place, grp = d['P'], d['F'], d['rim'], d['place'], d['grp']; J = {k[2:]: d[k] for k in d.files if k.startswith('J_')}; S0 = {q: (np.array(a), np.array(c)) for q, a, c in json.load(open(W + 'bones.json'))['S']}; wr0 = S0['fore'][1]; HAND = lambda p: J['wr'] + (p - wr0) * .88
S = {'clav': (J['clav'], J['sh']), 'arm': (J['sh'], J['el']), 'fore': (J['el'], J['wr']), 'hand': (J['wr'], HAND(S0['hand'][1]))}
for b in ('i1', 'i2', 'm1', 'm2', 'r1', 'r2', 'p1', 'p2', 't1', 't2', 't3'): S[b] = tuple(HAND(q) for q in S0[b])
S |= {'thigh': (J['hip'], J['knee']), 'shin': (J['knee'], J['ankle']), 'foot': (J['ankle'], J['toe']), 'toe': (J['toe'], J['toe'] + np.array([.11, -.55, -.05]))}
C = {'pelvis': ((0, .25, 9.0), (0, .2, 10.0)), 'spine': ((0, .2, 10.0), (0, .25, 11.6)), 'chest': ((0, .25, 11.6), (0, .5, 14.4)), 'neck': ((0, .5, 14.4), J['head']), 'head': (J['head'], (0, .1, 17.0))}
n = len(P); m2 = np.arange(n) + n; m2[rim] = np.flatnonzero(rim); av = np.r_[P, P * [-1, 1, 1]]; af = np.r_[F, m2[F][:, ::-1]]; used = np.unique(af); re = -np.ones(2 * n, int); re[used] = np.arange(len(used)); av, af = av[used], re[af]
bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('b'); me.from_pydata(av.tolist(), [], af.tolist()); ob = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(ob); ar = bpy.data.armatures.new('a'); ao = bpy.data.objects.new('a', ar); bpy.context.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for nm, a, b in [(k, *v) for k, v in C.items()] + [(q + s, np.array(a) * [k, 1, 1], np.array(b) * [k, 1, 1]) for s, k in (('.L', 1), ('.R', -1)) for q, (a, b) in S.items()]: e = ar.edit_bones.new(nm); e.head = a; e.tail = b
bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao; bpy.ops.object.parent_set(type='ARMATURE_AUTO'); names = [g.name for g in ob.vertex_groups]; Wt = np.zeros((len(av), len(names)))
for x in me.vertices:
    for g in x.groups: Wt[x.index, g.group] = g.weight
say('heat; none:', (Wt.sum(1) < 1e-4).sum(), 'of', len(Wt)); bones = list(C) + list(S); H = np.zeros((len(av), len(bones)))
for j, nm in enumerate(names): H[:, bones.index(nm.split('.')[0])] += Wt[:, j]
H = H[re[np.arange(n)]]; lone = H.sum(1) < 1e-4; H[lone] = 0
if lone.any(): from scipy.spatial import cKDTree; H[lone] = H[~lone][cKDTree(P[~lone]).query(P[lone])[1]]
H /= H.sum(1, keepdims=True)
def graph(f, n): e = np.stack([f, np.roll(f, -1, 1)], 2).reshape(-1, 2); e = np.r_[e, e[:, ::-1]]; A = sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); A.data[:] = 1; return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
A = graph(F, n); x = P; ix = bones.index
# the skin in the fold under the arm: from the arm to the back, as evenly as it can be
fresh = np.zeros(n, bool); fresh[place[(grp >= 16) & (grp < 32)]] = True; old = np.zeros(n, bool); old[place[(grp < 16)]] = True; fresh &= ~old; L = (sp.identity(n) - A).tocsr(); U, K = np.flatnonzero(fresh), np.flatnonzero(~fresh); H[U] = splu(L[U][:, U].tocsc()).solve(-(L[U][:, K] @ H[K])); H = np.maximum(H, 0); say('fold', len(U))
# the middle line belongs to the middle bones
leg = [ix(k) for k in ('thigh', 'shin', 'foot', 'toe')]; side = [ix(k) for k in S]; mid = 1 - sm(.0, .55, x[:, 0])
for k in side:
    m = H[:, k] * (mid * (x[:, 2] > 9.6) if k not in leg else (1 - sm(0, .30, x[:, 0])) * sm(8.15, 8.7, x[:, 2])); H[:, k] -= m; H[:, ix('pelvis' if k in leg else 'chest')] += m
body = (x[:, 2] > 9.6) | (x[:, 0] < 2.6)
for _ in range(10): s = A @ H; H = np.where(body[:, None], .45 * H + .55 * s, H)
# the top stretches evenly from the ribs to the arm: under a raised arm it must not crumple
Fcl = F[d['kind'] == 1]; clo = np.zeros(n, bool); clo[np.unique(Fcl)] = True; sk_ = np.zeros(n, bool); sk_[np.unique(F[d['kind'] != 1])] = True; inn = clo & ~sk_ & (x[:, 2] > 11.4); near_ = inn & (x[:, 0] > .55); Lc = (sp.identity(n) - graph(Fcl, n)).tocsr(); U, K = np.flatnonzero(near_), np.flatnonzero(clo & ~near_)
even = splu((Lc[U][:, U] + sp.identity(len(U)) * 2e-4).tocsc()).solve(-(Lc[U][:, K] @ H[K]) + 2e-4 * H[U]); H[U] = np.maximum(even, 0); H[U] /= H[U].sum(1, keepdims=True)
# the head is one piece: nothing of the hair or the chin bends with the neck
hi = sm(14.62, 15.25, x[:, 2] + .30 * np.clip(x[:, 1] - .55, 0, 1) + .5 * np.clip(-.30 - x[:, 1], 0, .4)); hi[np.unique(place[grp == 12])] = 1.; al = H.sum(1); H = H * (1 - hi)[:, None]; H[:, ix('head')] += hi * al
ORDER = ['pelvis', 'spine', 'chest', 'neck', 'head', 'clav', 'armA', 'armB', 'foreA', 'foreB', 'hand', 'i1', 'i2', 'm1', 'm2', 'r1', 'r2', 'p1', 'p2', 't1', 't2', 't3', 'thigh', 'shin', 'foot', 'toe']; O = np.zeros((n, 26))
for i, q in enumerate(ORDER):
    if q in bones: O[:, i] = H[:, ix(q)]
for q, a_, b_, lo, hi in (('arm', 6, 7, .10, .75), ('fore', 8, 9, .15, .85)): a, c = S[q]; t = ((P - a) @ (c - a)) / ((c - a) @ (c - a)); k = sm(lo, hi, t); w = H[:, ix(q)]; k = k * (sm(.30, .75, w) if q == 'arm' else 1); O[:, a_] = w * (1 - k); O[:, b_] = w * k
O = O[place]; o = np.argsort(-O, 1)[:, :5]; w = np.take_along_axis(O, o, 1); w = np.maximum(w[:, :4] - w[:, 4:], 0); o = o[:, :4]; w /= w.sum(1)[:, None]; q = np.floor(w * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1); o[q == 0] = 0; np.c_[o, q].astype(np.uint8).tofile(W + 'her.w')
R = np.zeros((len(place), 20), np.uint8); R16 = R.view(np.int16); R16[:, :3] = np.round(P[place] * 1500); R[:, 6] = grp; R[:, 7] = np.round(np.clip(d['e'] / .4, 0, 1) * 254); fr = (grp >= 16) & (grp < 32); R[fr, 7] = np.clip(R[fr, 7], 200, 218); R16[:, 4:7] = np.round(d['n'] * 32767); R[:, 14] = np.round(np.clip(d['ao'][place], 0, 1) * 254); R[:, 15] = np.round(np.clip(d['fu'], 0, 1) * 252); R16[:, 8] = np.round(np.clip(d['fib'], -16, 16) * 1000); R16[:, 9] = np.round(np.clip(d['lon'], -16, 16) * 100); R.tofile(W + 'her.pts'); d['faces'].astype(np.uint32).tofile(W + 'her.tri')
f3 = lambda v: [round(float(q), 4) for q in v]; json.dump(dict(rest={k: f3(J[k]) for k in ('hips', 'spine', 'chest', 'neck', 'head', 'clav', 'sh', 'el', 'wr', 'hip', 'knee', 'ankle', 'toe')}, fingers=[[f3(S[b + '1'][0]), f3(S[b + '2'][0])] for b in 'imrp'], thumb=[f3(S[t][0]) for t in ('t1', 't2', 't3')], hang=f3(HAND(np.array([3.9, -.5, 8.15])))), open(W + 'her.json', 'w')); say('written', len(place), open(W + 'her.json').read())
