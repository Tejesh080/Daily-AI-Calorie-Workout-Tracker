"""Her head from the model: one half, lighter, with what is hair and what is skin. -> head.npz"""
import bpy, bmesh, numpy as np, scipy.sparse as sp, time; from scipy.sparse.linalg import spsolve, cg; from scipy.spatial import cKDTree; from load import *; from draw import *
t0 = time.time(); CUT, SLOPE, Y0 = 14.52, .14, .4; v, f, _ = woman(); v = v * [-1, 1, 1]; f = f[:, ::-1]; k = ((v[:, 0] > -.3) & (v[:, 2] > 13.9))[f].all(1); u, g = np.unique(f[k], return_inverse=True); v = v[u]; f = g.reshape(-1, 3)
bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('h'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('h', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, Y0, CUT), plane_no=(0, SLOPE, 1), clear_inner=True); bmesh.ops.triangulate(b, faces=b.faces)
# only what hangs together with the face
b.verts.ensure_lookup_table(); seen = set(); best = []
for s in b.verts:
    if s.index in seen: continue
    st = [s]; seen.add(s.index); c = [s]
    while st:
        q = st.pop()
        for e in q.link_edges:
            o = e.other_vert(q)
            if o.index not in seen: seen.add(o.index); st.append(o); c.append(o)
    if len(c) > len(best): best = c
keep = set(x.index for x in best); print('parts: kept', len(best), 'of', len(b.verts)); bmesh.ops.delete(b, geom=[x for x in b.verts if x.index not in keep], context='VERTS'); b.to_mesh(me); b.free()
def arrays():
    V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); F = np.empty(len(me.polygons) * 3, int); me.loops.foreach_get('vertex_index', F); return V.reshape(-1, 3), F.reshape(-1, 3)
V, F = arrays(); q = V[:, 1] > .72; V[q, 1] = .72 + (V[q, 1] - .72) * (1 - .52 * np.clip((V[q, 2] - 14.55) / .5, 0, 1)); me.vertices.foreach_set('co', V.ravel()); me.update(); print('full', V.shape, F.shape, round(time.time() - t0, 1)); full_n = None
def nrm(V, F, rim): c = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n = np.stack([np.bincount(F.ravel(), np.repeat(c[:, k], 3), len(V)) for k in range(3)], 1); n[rim, 0] = 0; return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
rim = np.abs(V[:, 0]) < 1e-5; n = nrm(V, F, rim)
# hair or skin: a walk over the surface that crosses a crease only with difficulty
E = np.unique(np.sort(np.r_[F[:, :2], F[:, 1:], F[:, [0, 2]]], 1), axis=0); i, j = E.T; d = V[j] - V[i]; l = np.linalg.norm(d, axis=1); conc = ((n[j] - n[i]) * d).sum(1) / np.maximum(l, 1e-6)
A0 = sp.csr_matrix((np.ones(2 * len(E)), (np.r_[i, j], np.r_[j, i])), (len(V),) * 2); D0 = sp.diags(1 / np.asarray(A0.sum(1)).ravel()) @ A0; sn = n.copy()
for _ in range(3): sn = .5 * sn + .5 * (D0 @ sn)
conc = ((sn[j] - sn[i]) * d).sum(1) / np.maximum(l, 1e-6); w = np.exp(-np.clip(-conc, 0, 2) * 14) + 1e-4
x, y, z = V.T; hair = (z > 17.0) | ((y > .0) & (z > 16.6)) | ((y > .55) & (z > 15.9)) | ((y > 1.0) & (z > 14.75)); face = ((y < -.55) & (z < 16.45) & (x < .42)) | ((y < -.62) & (z < 16.0)) | ((y < -.35) & (z < 15.4)) | (z < 14.55) | ((y < .55) & (z < 15.05)); ear = (np.abs(y - .12) < .16) & (np.abs(z - 15.52) < .16) & (x > .8); face |= ear
print('seeds', hair.sum(), face.sum(), ear.sum()); W_ = sp.csr_matrix((np.r_[w, w], (np.r_[i, j], np.r_[j, i])), (len(V),) * 2); La = sp.diags(np.asarray(W_.sum(1)).ravel()) - W_; fix = hair | face; un = np.flatnonzero(~fix); fx = np.flatnonzero(fix); rhs = -(La[un][:, fx] @ hair[fx].astype(float)); p = hair.astype(float); p[un] = spsolve(La[un][:, un].tocsc(), rhs); print('walk', round(time.time() - t0, 1))
np.savez(W + 'head-full.npz', V=V, F=F, n=n, p=p); full = (V, F, n, p)
q = ob.modifiers.new('d', 'DECIMATE'); q.ratio = 15000 / len(F); bpy.ops.object.modifier_apply(modifier='d'); V, F = arrays(); e = np.sort(np.r_[F[:, :2], F[:, 1:], F[:, [0, 2]]], 1); u, c = np.unique(e, axis=0, return_counts=True); edge = np.unique(u[c == 1]); V[edge[np.abs(V[edge, 0]) < .03], 0] = 0; lo = V[:, 2] + SLOPE * (V[:, 1] - Y0) - CUT; q_ = edge[np.abs(lo[edge]) < .03]; V[q_, 2] -= lo[q_]; rim = V[:, 0] < 1e-6
T = cKDTree(full[0]); D, I = T.query(V, 4); ww = 1 / (D + .002); ww /= ww.sum(1, keepdims=True); N = (full[2][I] * ww[..., None]).sum(1); N[rim, 0] = 0; N /= np.linalg.norm(N, axis=1)[:, None]; P = (full[3][I] * ww).sum(1); print('light', V.shape, F.shape, 'open edges', len(u[c == 1]), round(time.time() - t0, 1))
np.savez(W + 'head.npz', V=V, F=F, n=N, p=P, cut=np.array([CUT, SLOPE, Y0])); rgb = np.where(P[:, None] > .5, np.array([[.05, .055, .065]]), np.array([[.34, .34, .34]])); draw(V, F, W + '../shots/head-light.png', rgb=rgb, yaws=(0, 45, 90, 135, 180), W=390, H=470, cz=15.6, s=125, half=True)
