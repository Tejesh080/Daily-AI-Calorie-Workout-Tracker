"""One bent arm in several looks. python arm.py STYLE [size] [samples]"""
import sys, os, math; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import numpy as np, bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import objects_3d as o3
from body import Body, unit, rot
STYLE = sys.argv[1]; PX = int(sys.argv[2]) if len(sys.argv) > 2 else 480; SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 48
OUT = os.environ.get('OUT', '/tmp/muscles'); os.makedirs(OUT, exist_ok=True)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
B = Body([('arms/l-upperarm-muscle-incr', .9), ('arms/l-upperarm-shoulder-muscle-incr', .8), ('arms/l-lowerarm-muscle-incr', .8), ('arms/l-upperarm-fat-decr', .5), ('arms/l-lowerarm-fat-decr', .4)])
B.bend('L', 112); V = B.posed(); S, E, W = (B.at(b) for b in ('upperarm01.L', 'lowerarm01.L', 'wrist.L'))
AX = unit(E - S); LEN = np.linalg.norm(E - S); FA = unit(W - E); FL = np.linalg.norm(W - E); ANT = unit(FA - (FA @ AX) * AX); LAT = -unit(B.hinge - (B.hinge @ AX) * AX); LAT = unit(LAT - (LAT @ ANT) * ANT)
FANT = unit(-AX - (-AX @ FA) * FA)                        # the inner side of the forearm, towards the upper arm
TOP, DOME = -.08, .20
def reset():
    s = o3.reset(PX, PX, samples=SPP, pitch=0, target=(0, 0, 0), size=1); s.render.threads = 4; return s
def mesh(name, v, f, m=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v], [], f); me.update()
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
def frame(p):
    """Where a point is on the upper arm: along it (0 shoulder, 1 elbow), its angle from the front towards the outside, its distance; the same for the forearm."""
    d = p - S; t = d @ AX; r = d - t[:, None] * AX; a = np.arctan2(r @ LAT, r @ ANT)
    e = p - E; ft = e @ FA; fr = e - ft[:, None] * FA; fa = np.arctan2(fr @ LAT, fr @ FANT)
    return t / LEN, a, np.linalg.norm(r, axis=1), ft / FL, fa, np.linalg.norm(fr, axis=1)
def arm_mesh(levels=3):
    share = B.share(['shoulder01.L', 'upperarm01.L', 'upperarm02.L', 'lowerarm01.L', 'lowerarm02.L', 'wrist.L', 'clavicle.L'] + [b for b in B.w if b.endswith('.L') and (b.startswith('finger') or b.startswith('metacarpal'))])
    keep = [q for q in B.f if max(share[i] for i in q) > .02]; use = sorted({i for q in keep for i in q}); at = {i: k for k, i in enumerate(use)}
    o = mesh('arm', V[use], [[at[i] for i in q] for q in keep]); m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = levels
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s')
    bm = bmesh.new(); bm.from_mesh(o.data)
    P, N = S + np.array([-.30, 0, -.30]), unit(np.array([.80, .0, .60]))
    g = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=tuple(P), plane_no=tuple(N), clear_inner=True)
    g = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=tuple(S + AX * LEN * TOP), plane_no=tuple(AX), clear_inner=True)
    # only the piece the hand is on
    bm.verts.ensure_lookup_table(); far = max(bm.verts, key=lambda v: (np.array(v.co) - E) @ FA); seen, todo = {far}, [far]
    while todo:
        x = todo.pop()
        for e in x.link_edges:
            y = e.other_vert(x)
            if y not in seen: seen.add(y); todo.append(y)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in seen], context='VERTS')
    # the chest pulls the front of the shoulder out: without the body it is drawn back in
    v = np.array([x.co for x in bm.verts]); t, a, r, *_ = frame(v); up = (v - E) @ unit(FA + AX) < 0; lim = .50 + .17 * np.clip(np.sin(a), 0, 1) + .10 * np.clip(-np.cos(a), 0, 1); w = np.where(up, sm(.62, .34, t), 0); nr = np.where(r > lim, lim + .10 * np.tanh((r - lim) / .5), r); nr = r + (nr - r) * w
    q = (v - S) @ AX; base = S + q[:, None] * AX; v = base + (v - base) * (nr / np.maximum(r, 1e-6))[:, None]
    for x, k in zip(bm.verts, v): x.co = k
    # and it ends in a dome, where the body would go on
    v = np.array([x.co for x in bm.verts]); t = (v - S) @ AX / LEN; ring = v[np.abs(t - DOME) < .02]; mid = ring.mean(0); mid = mid - ((mid - S) @ AX) * AX; k = np.sqrt(np.clip(1 - ((DOME - t) / (DOME - TOP)) ** 2, 0, 1)); m = t < DOME
    ax = ((v - S) @ AX)[:, None] * AX + mid; w = np.where(m[:, None], ax + (v - ax) * np.maximum(k, .02)[:, None], v)
    for x, q in zip(bm.verts, w): x.co = q
    edge = [e for e in bm.edges if e.is_boundary]; bmesh.ops.holes_fill(bm, edges=edge, sides=0); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.data.update()
    p = co(o); t, a, r, *_ = frame(p); w = np.where((p - E) @ unit(FA + AX) < 0, sm(.02, .16, t) * sm(.60, .40, t) * sm(-.35, .15, np.cos(a - .2)), 0); melt(o, w, 90 if levels > 2 else 24); return o
def melt(o, w, n, k=.6):
    """Smooths a part of a mesh, by how much each point takes part."""
    g = o.vertex_groups.new(name='melt')
    for i in np.nonzero(w > .01)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
    m = o.modifiers.new('melt', 'SMOOTH'); m.vertex_group = 'melt'; m.factor = k; m.iterations = n; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='melt'); o.vertex_groups.clear()
def co(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def normals(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3)
def put(o, v): o.data.vertices.foreach_set('co', v.ravel()); o.data.update()
def attr(o, name, a):
    x = o.data.attributes.new(name, 'FLOAT', 'POINT'); x.data.foreach_set('value', np.asarray(a, dtype=np.float32))
def half(t):
    """Half the width of the biceps on the skin, as an angle, along the upper arm."""
    x = np.clip((t - .20) / (1.0 - .20), 0, 1); return np.radians(66) * np.sin(np.pi * x ** 1.12) ** .62
def regions(o):
    p = co(o); t, a, r, ft, fa, fr = frame(p); fold = (p - E) @ unit(FA + AX)   # above 0 it is the forearm
    c = np.radians(4); d = (half(t) - np.abs(a - c)) * np.maximum(r, .15)      # decimetres inside the edge of the biceps
    d = np.where((t > .18) & (t < 1.05), np.minimum(d, .04 - fold), -1.0); return p, t, a, r, ft, fa, fr, d
def flex(o, k=.30):
    """The biceps stands up when the arm is bent, and the rest is a little drawn in along its edge."""
    p, t, a, r, ft, fa, fr, d = regions(o); n = normals(o); x = np.clip((t - .24) / (.96 - .24), 0, 1)
    peak = np.sin(np.pi * x ** 1.25) ** 1.3 * sm(-.02, .42, d); v = p + n * (k * peak)[:, None]; put(o, v)
    return o
def parts(o):
    """Which muscle every point of the skin lies over, as a number, and how near it is to the next one."""
    p, t, a, r, ft, fa, fr, d = regions(o); R = np.maximum(r, .2); deg = np.degrees; up = (p - E) @ unit(FA + AX) < 0
    away = lambda x, c: np.abs((x - np.radians(c) + np.pi) % (2 * np.pi) - np.pi)
    delt = (.50 - .40 * (deg(away(a, 82)) / 105) ** 1.15 - t) * LEN; tri1 = (np.radians(38) - away(a, 138)) * R + .10 * sm(.1, .5, t); tri2 = (np.radians(40) - away(a, 212)) * R + .02
    brach = (np.radians(26) - away(a, 88)) * R - .30 * sm(.75, .35, t); inner = (np.radians(26) - away(a, -82)) * R - .05
    U = np.stack([d, delt, tri1, tri2, brach, inner], 1)
    tw = np.radians(24) * ft; c = [38, 82, 122, 165, 212, 262, 312, 352]; F = np.stack([-away(fa - tw, q) * np.maximum(fr, .15) for q in c], 1)
    lab, near = np.zeros(len(p), int), np.zeros(len(p))
    for X, m, base in ((U, up, 0), (F, ~up, 10)):
        q = np.sort(X, 1); lab[m] = base + X.argmax(1)[m]; near[m] = (q[:, -1] - q[:, -2])[m]
    near = np.where(up, near, near + .5 * sm(.78, 1.0, ft)); ten = np.where(up, .75 * sm(.90, 1.02, t) * (away(a, 180) < 1.1), sm(.42, .86, ft + .05 * np.cos(fa * 3)))
    return p, lab, near, ten, t, a, r, ft, fa, fr, d, up
# ---------- the biceps as a thing of its own ----------
def biceps(skin, inset=.05, seg=160, rings=260):
    tree = BVHTree.FromObject(skin, bpy.context.evaluated_depsgraph_get()); v = []; T = np.linspace(-.02, 1.16, rings)
    def reach(c, d):
        h = tree.ray_cast(Vector(tuple(c)), Vector(tuple(d))); return h[3] if h[3] else .5
    top = np.array([reach(S + AX * LEN * min(max(x, .22), .60), ANT) for x in T]); top = np.convolve(np.pad(top, 9, 'edge'), np.ones(19) / 19, 'valid'); top = np.where(T > .58, top * (1 - .50 * sm(.58, .95, T)), top)
    x = np.clip((T - .13) / (.90 - .13), 0, 1); belly = np.sin(np.pi * x ** 1.10) ** .95
    hd, hw = .04 + .33 * belly, .055 + .41 * belly; att = E + FA * FL * .17 + FANT * .10; centres = []
    for i, q in enumerate(T):
        c = S + AX * LEN * q + ANT * (top[i] - inset - hd[i])
        if q > .84:                                                        # the tendon goes over to the forearm
            s = sm(.84, 1.16, np.array([q]))[0]; c = c * (1 - s) + att * s
        if q < .16: c = c + ANT * .10 * (1 - q / .16) + AX * 0
        centres.append(c)
    centres = np.array(centres)
    for _ in range(12): centres[1:-1] = (centres[:-2] + 2 * centres[1:-1] + centres[2:]) / 4
    al, ac, te = [], [], []
    for i in range(rings):
        tan = unit(centres[min(i + 1, rings - 1)] - centres[max(i - 1, 0)]); u = unit(ANT - (ANT @ tan) * tan) if abs(ANT @ tan) < .9 else unit(-AX - (-AX @ tan) * tan); w = unit(np.cross(tan, u)); w = w if w @ LAT > 0 else -w
        split = (1 - sm(.55, .86, np.array([T[i]]))[0]) * (.10 + .34 * (1 - sm(.18, .62, np.array([T[i]]))[0]))
        for j in range(seg):
            q = 2 * math.pi * j / seg; g = math.exp(-((q if q < math.pi else q - 2 * math.pi) - .10) ** 2 / .035); k = 1 - split * g
            v.append(centres[i] + u * math.cos(q) * hd[i] * k * (1 if math.cos(q) > 0 else .72) + w * math.sin(q) * hw[i] * (1 - .25 * split * g)); al.append(T[i]); ac.append(q); te.append(1 - sm(.10, .30, np.array([belly[i]]))[0])
    f = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(rings - 1) for j in range(seg)] + [tuple(range(seg))[::-1], tuple((rings - 1) * seg + j for j in range(seg))]
    o = mesh('biceps', np.array(v), f); attr(o, 'along', al); attr(o, 'acx', np.cos(ac)); attr(o, 'acy', np.sin(ac)); attr(o, 'ten', te); return o
# ---------- materials ----------
class N:
    """A few short words for the nodes of a material."""
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = s.t.nodes['Principled BSDF']; s.out = s.t.nodes['Material Output']
    def node(s, k, **p):
        n = s.t.nodes.new('ShaderNode' + k)
        for a, v in p.items(): setattr(n, a, v)
        return n
    def link(s, a, b): s.t.links.new(a, b)
    def attr(s, n): return s.node('Attribute', attribute_name=n).outputs['Fac']
    def math(s, op, a, b=None, c=None):
        n = s.node('Math', operation=op)
        for i, x in enumerate((a, b, c)):
            if x is None: continue
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: s.link(x, n.inputs[i])
        return n.outputs[0]
    def step(s, x, a, b):
        n = s.node('MapRange', interpolation_type='SMOOTHSTEP'); s.link(x, n.inputs[0]); n.inputs[1].default_value, n.inputs[2].default_value = a, b; return n.outputs[0]
    def mix(s, f, a, b):
        n = s.node('Mix', data_type='RGBA')
        for x, q in ((f, n.inputs[0]), (a, n.inputs[6]), (b, n.inputs[7])):
            if isinstance(x, tuple): q.default_value = (*x, 1)
            elif isinstance(x, (int, float)): q.default_value = x
            else: s.link(x, q)
        return n.outputs[2]
    def vec(s, *c):
        n = s.node('CombineXYZ')
        for i, x in enumerate(c):
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: s.link(x, n.inputs[i])
        return n.outputs[0]
    def noise(s, v, scale, detail=4, rough=.55):
        n = s.node('TexNoise'); s.link(v, n.inputs['Vector']); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; return n.outputs[0]
    def bump(s, h, k, d=.02, base=None):
        n = s.node('Bump'); n.inputs['Strength'].default_value = k; n.inputs['Distance'].default_value = d; s.link(h, n.inputs['Height'])
        if base: s.link(base, n.inputs['Normal'])
        return n.outputs[0]
    def set(s, **k):
        for a, v in k.items():
            i = s.b.inputs[a.replace('_', ' ')]
            if isinstance(v, tuple): i.default_value = v if len(v) == 4 or len(i.default_value) == 3 else (*v, 1)
            elif isinstance(v, (int, float)): i.default_value = v
            else: s.link(v, i)
        return s
def flesh(x, y, z, deep, bright, tendon, ten, name='flesh', wet=.55, fine=1.0):
    """Muscle: bundles that run its whole length, finer fibres in them, white where it turns into tendon."""
    n = N(name); big = n.noise(n.vec(n.math('MULTIPLY', x, 5.0 * fine), n.math('MULTIPLY', y, 5.0 * fine), n.math('MULTIPLY', z, .55)), 1.6, 3); thin = n.noise(n.vec(n.math('MULTIPLY', x, 26.0 * fine), n.math('MULTIPLY', y, 26.0 * fine), n.math('MULTIPLY', z, .8)), 2.2, 5, .6)
    c = n.mix(n.step(big, .32, .68), deep, bright); c = n.mix(n.math('MULTIPLY', n.step(thin, .52, .74), .34), c, (.86, .52, .44)); edge = n.math('ADD', ten, n.math('MULTIPLY', n.math('SUBTRACT', thin, .5), 1.1)); k = n.step(edge, .30, .72)
    n.set(Base_Color=n.mix(k, c, tendon), Roughness=n.math('ADD', .30, n.math('MULTIPLY', thin, .22)), Subsurface_Weight=.22, Subsurface_Radius=(.09, .025, .015), Subsurface_Scale=1.0, Coat_Weight=wet, Coat_Roughness=.16, Normal=n.bump(thin, .55, .012, n.bump(big, .75, .045))); return n
RED = dict(deep=o3.lin('#7E1518'), bright=o3.lin('#C8352F'), tendon=o3.lin('#EFE3CF'))
# ---------- the camera and the lights ----------
def look(scene, d, up, at, size, lens=110):
    z = unit(np.array(d)); x = unit(np.cross(up, z)); y = np.cross(z, x); cam = scene.camera; cam.data.lens = lens; p = np.array(at) + z * size * lens / 24
    cam.matrix_world = Matrix.Translation(tuple(p)) @ Matrix((tuple(x), tuple(y), tuple(z))).transposed().to_4x4(); return x, y, z
def light(c, f, x, y, z, w, h, power, col=(1, 1, 1), spread=180): o3.area(tuple(c + f[0] * x + f[1] * y + f[2] * z), tuple(c), w, h, power, col, spread=spread)
CENTRE = (S * .9 + E * 1.0 + W * .95) / 2.85
def view(scene, turn=32, tip=8, roll=15, pts=None, margin=1.10):
    """Looks at the outside of the arm, turned a little to its front, and stands as far off as it takes to see all of it."""
    d = rot(AX, math.radians(turn)) @ (-B.hinge); d = unit(d - AX * math.sin(math.radians(tip))); up = rot(d, math.radians(roll)) @ (-AX)
    x, y, z = look(scene, d, up, CENTRE, 6); q = (np.concatenate([co(o) for o in scene.objects if o.type == 'MESH']) if pts is None else pts) - CENTRE; a, b = q @ x, q @ y
    c = CENTRE + x * (a.max() + a.min()) / 2 + y * (b.max() + b.min()) / 2; return look(scene, d, up, c, max(np.ptp(a), np.ptp(b)) * margin)
def studio(f, key=900, rim=900, fill=160, warm=(1, .97, .93), cool=(.93, .97, 1)):
    light(CENTRE, f, -5, 6, 7, 5, 5, key, warm); light(CENTRE, f, 7, 3, -5, 2.5, 7, rim, cool); light(CENTRE, f, -7, -1, -4, 2, 6, rim * .45, cool); light(CENTRE, f, 5, -3, 8, 8, 8, fill)
