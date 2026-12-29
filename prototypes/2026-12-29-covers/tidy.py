# Her surface, made calm. All of it before anything bends, but for light(), which runs again after each pose:
#   tidy(body); calm = Calm(body); calm.unfold(); hem(body)   ...   calm.light()
# Skin of the arms, shoulders and neck is a smooth thing and is ironed as a whole. Hair, top and tights keep their folds: only a point that
# sticks out of its surroundings is laid level. Face, hands and shoes stay as they are.
import numpy as np, scipy.sparse as sp

sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def tidy(body, skin=True, say=True):
    me = body.data; n = len(me.vertices); x = np.empty(n * 3); me.vertices.foreach_get('co', x); x = x.reshape(-1, 3)
    names = [g.name.replace('mixamorig', '') for g in body.vertex_groups]; W = np.zeros((n, len(names)))
    for v in me.vertices:
        for g in v.groups: W[v.index, g.group] = g.weight
    # points that lie on each other are one point, or the seams of the skin picture would open
    _, first, inv = np.unique(np.round(x * 2e5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); m = len(first)
    e = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', e); e = inv[e.reshape(-1, 2)]; e = e[e[:, 0] != e[:, 1]]
    A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr(); A.data[:] = 1
    deg = np.asarray(A.sum(1)).ravel(); L = sp.diags(1 / np.maximum(1, deg)) @ A; p = x[first].copy(); w = W[first]
    of = lambda *k: w[:, [i for i, g in enumerate(names) if any(q in g for q in k)]].sum(1)
    hand, head, foot = of('Hand'), of('Head'), of('Foot', 'Toe'); bare = colour(body, m, inv, L)
    me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles) * 3, np.int64); me.loop_triangles.foreach_get('vertices', t); t = inv[t.reshape(-1, 3)]

    def normals(q):
        c = np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]); N = np.zeros((m, 3))
        for k in range(3): np.add.at(N, t[:, k], c)
        return N / np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))

    def iron(q, share, rounds, back=-.52):
        for _ in range(rounds):
            q = q + share[:, None] * .5 * (L @ q - q); q = q + share[:, None] * back * (L @ q - q)  # out and in again, so that nothing gets thinner
        return q

    keep = np.clip(1 - sm(.35, .75, hand) - foot, 0, 1)
    if head.any(): keep *= 1 - face(p, head)
    total = np.zeros(m)
    for turn in range(3):
        N = normals(p); far = N
        for _ in range(10): far = L @ far
        far /= np.maximum(1e-12, np.linalg.norm(far, axis=1, keepdims=True)); q = iron(p, np.ones(m), 12); off = np.linalg.norm(q - p, axis=1)
        near = off
        for _ in range(14): near = L @ near
        bad = ((off > 1.9 * near + 1.2e-4) & ((N * far).sum(1) < .965)).astype(float)
        for _ in range(4): bad = np.maximum(bad, .999 * (L @ bad > .12))
        for _ in range(3): bad = np.maximum(bad * .6, L @ bad)
        share = np.clip(bad * 1.6, 0, 1) * keep; total = np.maximum(total, share); p = iron(p, share, 26, -.5)
    far = bare
    for _ in range(4): far = L @ far
    arms = sm(.8, .97, far) * keep; hair = keep * (head > .5) * (1 - sm(.0, .1, far))
    if skin: p = iron(p, np.maximum(arms, .6 * hair), 40)
    if say: print('tidy: points', m, 'laid level', int((total > .5).sum()), 'arms', int((arms > .5).sum()), 'moved most', round(float(np.linalg.norm(p - x[first], axis=1).max()), 4))
    me.vertices.foreach_set('co', p[inv].ravel()); me.update(); return total[inv], arms[inv]


def points(body):
    """Points that lie on each other as one, and the middle of each one's neighbours."""
    me = body.data; n = len(me.vertices); x = np.empty(n * 3); me.vertices.foreach_get('co', x); x = x.reshape(-1, 3)
    _, first, inv = np.unique(np.round(x * 2e5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); m = len(first)
    e = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', e); e = inv[e.reshape(-1, 2)]; e = e[e[:, 0] != e[:, 1]]
    A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr(); A.data[:] = 1
    return first, inv, m, sp.diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A


def hem(body, say=True):
    """Draws the line where cloth meets skin afresh. In the picture it is frayed. Within a finger's width of it the colour is mixed from the skin
    and the cloth around it, along a line that was smoothed over the surface. Head and hands stay as they are."""
    import bpy
    me = body.data; first, inv, m, L = points(body); nt = me.materials[0].node_tree; pb = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); old = pb.inputs['Base Color'].links[0].from_socket
    c, is_ = seen(body, m, inv); names = [g.name for g in body.vertex_groups]; w = np.zeros(len(me.vertices))
    for v in me.vertices: w[v.index] = sum(g.weight for g in v.groups if 'Head' in names[g.group] or 'Hand' in names[g.group])
    off = w[first]; s = is_.copy(); up = np.zeros(len(me.vertices))
    for v in me.vertices: up[v.index] = sum(g.weight for g in v.groups if 'Arm' in names[g.group])
    for _ in range(9): s = s + .5 * (L @ s - s)
    s = s + 1.2 * (s - (L @ (L @ s)))  # a narrow place, such as a strap, does not get thinner

    def spread(mask):
        k = mask.astype(float); q = c * k[:, None]
        for _ in range(40): k = np.where(mask, 1, L @ k); q = np.where(mask[:, None], c, L @ q)
        q = q / np.maximum(1e-6, k)[:, None]
        for _ in range(4): q = L @ q
        return q
    far = is_.copy()
    for _ in range(6): far = L @ far
    skin, cloth = spread((far > .985) & (off < .5)), spread((far < .015) & (off < .5)); near = 1 - np.abs(2 * far - 1)
    for _ in range(2): near = np.maximum(near, L @ near)
    x = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', x); x = x.reshape(-1, 3)[first]; z = x[:, 2]; tall = z.max()
    edge = sm(.02, .16, near) * (1 - sm(.12, .45, off)) * sm(.2, .24, z / tall)
    # in the picture her armholes reach far down her sides. Here they end in a round line just under the armpit, as on an ordinary gym top
    ahead = x[:, 0] / tall + .012; line, side = tall * np.minimum(.734 + np.where(ahead > 0, 14, 6) * ahead ** 2, .775), (up[first] < .5) & (off < .05) & (z > .5 * tall)
    low = (z - line) / (.02 * tall) + .5; s = np.where(side, -np.log(np.exp(-7 * np.clip(s, -1, 2)) + np.exp(-7 * np.clip(low, -1, 2))) / 7, s); wide = (side & (far > .02) & (z < line + .012 * tall)).astype(float)
    for _ in range(2): wide = np.maximum(wide, L @ wide)
    edge = np.maximum(edge, sm(0, .4, wide))
    # and her tights end at one height all round, just above the shoe
    q = z / tall; low = q < .2; s = np.where(low, np.clip((.0829 - q) / .004 + .5, 0, 1), s); edge = np.maximum(edge, sm(.0765, .079, q) * (1 - sm(.093, .097, q)))
    skin = np.where(low[:, None], c[(is_ > .95) & (q > .056) & (q < .08)].mean(0), skin)
    for name, val in (('hem_skin', skin), ('hem_cloth', cloth)):
        a = me.attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[val[inv], np.ones(len(inv))].astype(np.float32).ravel())
    for name, val in (('hem_line', s), ('hem_edge', edge)):
        a = me.attributes.new(name, 'FLOAT', 'POINT'); a.data.foreach_set('value', val[inv].astype(np.float32))
    at = {}
    for name in ('hem_skin', 'hem_cloth', 'hem_line', 'hem_edge'): x = nt.nodes.new('ShaderNodeAttribute'); x.attribute_name = name; at[name] = x
    step = nt.nodes.new('ShaderNodeMapRange'); step.interpolation_type = 'SMOOTHSTEP'; step.inputs['From Min'].default_value = .44; step.inputs['From Max'].default_value = .56; nt.links.new(at['hem_line'].outputs['Fac'], step.inputs['Value'])
    def mix(f, a, b):
        x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; nt.links.new(f, x.inputs['Factor']); q = [i for i in x.inputs if i.type == 'RGBA']; nt.links.new(a, q[0]); nt.links.new(b, q[1]); return [o for o in x.outputs if o.type == 'RGBA'][0]
    line = mix(step.outputs['Result'], at['hem_cloth'].outputs['Color'], at['hem_skin'].outputs['Color'])
    nt.links.new(mix(at['hem_edge'].outputs['Fac'], old, line), pb.inputs['Base Color'])
    if say: print('hem: points at the line', int((edge > .5).sum()))


def seen(body, m, inv):
    """The colour of each point in the picture (as light, not as stored), and whether it is skin."""
    me = body.data; nt = me.materials[0].node_tree; pb = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); im = pb.inputs['Base Color'].links[0].from_node.image
    w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)
    u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', u); u = u.reshape(-1, 2); k = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', k)
    c = a[np.clip((u[:, 1] * h).astype(int), 0, h - 1), np.clip((u[:, 0] * w).astype(int), 0, w - 1), :3]; f = ((c[:, 0] > .5) & (c[:, 1] < c[:, 0] * .82)).astype(float)
    n = np.zeros(m); s = np.zeros(m); q = np.zeros((m, 3)); np.add.at(n, inv[k], 1); np.add.at(s, inv[k], f); np.add.at(q, inv[k], np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)); n = np.maximum(1, n)
    return q / n[:, None], s / n


def colour(body, m, inv, L):
    """1 where the picture shows bare skin, 0 on cloth and hair, softly between."""
    s = seen(body, m, inv)[1]
    for _ in range(3): s = L @ s
    return s


def face(p, head):
    """1 in the face, where a nostril or an eyelid is meant to be there; hair and neck are 0. x looks forward."""
    h = p[head > .9]
    if not len(h): return np.zeros(len(p))
    front = h[:, 0].max()
    return (head > .5) * sm(.0, .25, (p[:, 0] - h[:, 0].mean()) / (front - h[:, 0].mean()))


class Calm:
    """Her surface has thousands of slivers, and some of them are folded over. Each spoils the light on the large parts around it: a dark speck.
    unfold() lays the folded spots flat, once, in the rest pose. light() works out from the large parts how each point catches light, after each pose."""

    def __init__(self, body):
        import scipy.sparse.csgraph as cg
        me = body.data; self.me, self.cg = me, cg; self.first, self.inv, m, self.L = points(body); inv = self.inv; self.m = m
        me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles) * 3, np.int64); me.loop_triangles.foreach_get('vertices', t); q = inv[t.reshape(-1, 3)]
        self.q = q = q[(q[:, 0] != q[:, 1]) & (q[:, 1] != q[:, 2]) & (q[:, 0] != q[:, 2])]; r, c = np.r_[q[:, 0], q[:, 1], q[:, 2]], np.r_[q[:, 1], q[:, 2], q[:, 0]]
        self.A = sp.coo_matrix((np.ones(2 * len(r)), (np.r_[r, c], np.r_[c, r])), shape=(m, m)).tocsr(); self.A.data[:] = 1; self.deg = np.maximum(1, np.asarray(self.A.sum(1)).ravel())
        self.F = sp.coo_matrix((np.ones(3 * len(q)), (q.T.ravel(), np.tile(np.arange(len(q)), 3))), shape=(m, len(q))).tocsr()
        names = [g.name for g in body.vertex_groups]; w = {k: np.zeros(len(me.vertices)) for k in ('Head', 'Hand', 'Foot', 'Arm')}
        for v in me.vertices:
            for g in v.groups:
                for k in w:
                    if k in names[g.group] or (k == 'Foot' and 'Toe' in names[g.group]): w[k][v.index] += g.weight
        self.head, self.hand, self.foot, self.arm = (w[k][self.first] for k in ('Head', 'Hand', 'Foot', 'Arm'))
        far = seen(body, m, inv)[1]
        for _ in range(6): far = self.L @ far
        self.line = (1 - np.abs(2 * far - 1) > .06) & (self.head < .25) & (self.hand < .3)  # where cloth meets skin: its line would move along
        self.share = np.clip(1 - .7 * sm(.25, .5, self.head) - .7 * sm(.35, .7, self.hand) - sm(.2, .6, self.foot), 0, 1)

        x = self.at(); a = np.linalg.norm(np.cross(x[q[:, 1]] - x[q[:, 0]], x[q[:, 2]] - x[q[:, 0]]), axis=1); self.wide = np.zeros(m); np.maximum.at(self.wide, q.ravel(), np.repeat(a, 3))  # the largest triangle at each point

    def at(self):
        x = np.empty(len(self.me.vertices) * 3); self.me.vertices.foreach_get('co', x); return x.reshape(-1, 3)[self.first]

    def field(self, p, rounds, share=1):
        q = self.q; n = np.cross(p[q[:, 1]] - p[q[:, 0]], p[q[:, 2]] - p[q[:, 0]]); N = self.F @ n
        for _ in range(rounds): N = N + share * ((N + self.A @ N) / (self.deg[:, None] + 1) - N)
        return n, N / np.maximum(1e-20, np.linalg.norm(N, axis=1, keepdims=True))

    def turned(self, p, limit):
        """The points of triangles that look away from what is around them, in groups: points, group of each, size of each group."""
        q = self.q; n, N = self.field(p, 4); f = N[q].sum(1); f /= np.maximum(1e-20, np.linalg.norm(f, axis=1, keepdims=True)); u = n / np.maximum(1e-20, np.linalg.norm(n, axis=1, keepdims=True))
        v = np.zeros(self.m, bool); v[q[(u * f).sum(1) < limit].ravel()] = True; i = np.flatnonzero(v); l = self.cg.connected_components(self.A[i][:, i], directed=False)[1]; return i, l, np.bincount(l)

    def flat(self, p, go, wider):
        for _ in range(wider): go = go | (((self.A @ go) > 0) & ~self.line)
        j = np.flatnonzero(go); Lj = self.L[j]
        for _ in range(120): p[j] = Lj @ p

    def unfold(self, say=True):
        p = self.at(); was = p.copy(); most = np.where((self.foot > .3) | (self.head > .25) | self.line, 0, np.where(self.hand > .5, 30, 110)); count = []

        def once(limit, wider):
            i, l, size = self.turned(p, limit); room = np.full(len(size), 10 ** 6); np.minimum.at(room, l, most[i])
            go = np.zeros(self.m, bool); go[i[(size <= room)[l]]] = True; count.append(int((size <= room).sum())); self.flat(p, go, wider)

        for wider in (0, 0, 1, 1, 1): once(.1, wider)
        # in the face only a spot that stands alone: around eyes, nose, mouth and ears a fold is meant to be there
        from scipy.spatial import cKDTree
        front = face(self.at(), self.head) > .02; alone = 0
        for _ in range(2):
            i, l, size = self.turned(p, .78); go = np.zeros(self.m, bool); tree = cKDTree(p[i])
            for k in np.flatnonzero(size <= 14):
                s = i[l == k]; c = p[s].mean(0)
                if front[s].all() and np.linalg.norm(p[s] - c, axis=1).max() < .004 and set(l[tree.query_ball_point(c, .0095)]) == {k}: go[s] = True; alone += 1
            self.flat(p, go, 0)
        # at the nape the collar stands off her neck, and behind it is a pocket that one looks into when she leans on her hands
        from mathutils.bvhtree import BVHTree
        tree, q, behind = BVHTree.FromPolygons(p.tolist(), self.q.tolist()), p / p[:, 2].max(), np.zeros(self.m, bool)
        for i in np.flatnonzero((np.abs(q[:, 1]) < .075) & (q[:, 0] < -.015) & (q[:, 2] > .64) & (q[:, 2] < .83) & (self.head < .3)):
            behind[i] = tree.ray_cast((p[i, 0] - .001, p[i, 1], p[i, 2]), (-1, 0, 0), .05)[0] is not None
        p = self.close(p, behind)
        p = self.press(p, 3, 1)
        most = np.where((self.arm > .3) & (self.hand < .7), 12, 0) * (~self.line)
        for _ in range(2): once(0, 0)  # what turned over on the way, on the arms
        if say: print('unfold: behind the collar', int(behind.sum()), 'spots', count, 'in the face', alone, 'moved most', round(float(np.linalg.norm(p - was, axis=1).max()), 4))
        self.rest = p.copy(); self.me.vertices.foreach_set('co', p[self.inv].ravel()); self.me.update()

    def close(self, p, go):
        """These points are laid like a skin over a drum, held by the points around them."""
        from scipy.sparse.linalg import spsolve
        j, rest = np.flatnonzero(go), np.flatnonzero(~go); l = self.cg.connected_components(self.A[j][:, j], directed=False)[1]
        held = np.zeros(l.max(initial=-1) + 1, bool); held[l[np.asarray(self.A[j][:, rest].sum(1)).ravel() > 0]] = True; j = j[held[l]]  # a loose piece stays
        go = np.zeros(self.m, bool); go[j] = True; rest = np.flatnonzero(~go); L = self.L[j]; p = p.copy()
        if len(j): p[j] = spsolve((sp.eye(len(j)) - L[:, j]).tocsc(), L[:, rest] @ p[rest])
        return p

    def press(self, p, turns, where):
        """Grooves and wrinkles narrower than a finger are lifted straight out to the surface around them. Nothing moves sideways, or the colours would."""
        on = np.clip(1 - sm(.1, .3, self.head) - sm(.2, .5, self.hand) - sm(.1, .4, self.foot), 0, 1)[:, None] * np.reshape(where, (-1, 1))
        for _ in range(turns):
            t = p
            for _ in range(24): t = t + on * .5 * (self.L @ t - t); t = t - on * .52 * (self.L @ t - t)
            N = self.field(t, 4)[1]; p = p + on * N * ((t - p) * N).sum(1, keepdims=True)
        return p

    def tuck(self, p):
        """Where the waist turns against the hips, in a run, her top folds over itself. Those spots, and a little around them, are laid flat; the top is one colour there."""
        z = self.rest[:, 2] / self.rest[:, 2].max(); waist = (z > .6) & (z < .7) & (self.arm < .02) & ~self.line
        for _ in range(3):
            go = np.zeros(self.m, bool); go[self.turned(p, .35)[0]] = True; go &= waist
            if not go.any(): break
            for _ in range(2): go = go | (((self.A @ go) > 0) & waist)
            p = self.close(p, go)
        return p

    def light(self, tuck=False):
        p = self.press(self.tuck(self.at()) if tuck else self.at(), 3, 1 - sm(.05, .4, self.arm)); q = self.q; self.me.vertices.foreach_set('co', p[self.inv].ravel()); self.me.update()  # a bent hip makes new wrinkles; an elbow is a real edge
        n, N = self.field(p, 4); a = np.linalg.norm(n, axis=1); f = N[q].sum(1); f /= np.maximum(1e-20, np.linalg.norm(f, axis=1, keepdims=True))
        # a real crease, where much of the surface looks another way, keeps its own light
        g, w = self.F @ (a * (1 - (n * f).sum(1) / np.maximum(1e-20, a))), self.F @ a
        for _ in range(5): g, w = (g + self.A @ g) / (self.deg + 1), (w + self.A @ w) / (self.deg + 1)
        share = self.share * (1 - .85 * sm(.05, .16, g / np.maximum(1e-20, w)))
        N = self.field(p, 5, share[:, None])[1]; own = self.field(p, 0)[1]; big = a > .15 * self.wide[q].max(1)
        # and no point turns its light so far that a large part beside it would look away from it: that is drawn black
        for _ in range(3):
            c = (N[q] * (n / np.maximum(1e-20, a)[:, None])[:, None, :]).sum(2); worst = np.full((len(q), 3), 9.); worst[big] = c[big]; low = np.full(self.m, 9.); np.minimum.at(low, q.ravel(), worst.ravel()); back = 1 - sm(.2, .55, low)
            N = N * (1 - back[:, None]) + own * back[:, None]; N /= np.maximum(1e-20, np.linalg.norm(N, axis=1, keepdims=True))
        self.me.normals_split_custom_set_from_vertices(N[self.inv])
