from arm import *
LIME, IVORY, PLASTER, CORAL = o3.lin('#CDF22B'), o3.lin('#EFE6D6'), o3.lin('#EDE7DB'), o3.lin('#E4503A')
def done(name=None): o3.shoot(f'{OUT}/{name or STYLE}.png')
def carved(levels=3, line=.05, width=.035, bic=.055):
    """The arm with every muscle set off from the next by a soft furrow."""
    o = flex(arm_mesh(levels)); p, lab, near, ten, t, a, r, ft, fa, fr, d, up = parts(o); n = normals(o); soft = np.where(up, sm(-.02, .10, t), 1 - sm(.55, .95, ft))
    soft = soft * (1 - np.where(up, sm(.50, .34, t) * sm(.25, .75, np.cos(a + .35)), 0))
    dig = line * np.exp(-(near / width) ** 2) * soft; dig = np.maximum(dig, bic * np.exp(-(d / width) ** 2)); swell = .035 * sm(0, .16, near) * soft
    put(o, p + n * (swell - dig)[:, None]); melt(o, np.where(np.abs(d) < .12, 1.0, .35), 5, .5); attr(o, 'd', d); attr(o, 'near', near); attr(o, 'ten', ten)
    ang = np.where(up, a, fa); attr(o, 'cx', np.cos(ang)); attr(o, 'cy', np.sin(ang)); attr(o, 'cz', np.where(up, t, 2 + ft) + lab * 7.0); attr(o, 'hand', np.where(up, 0, sm(.88, 1.02, ft))); return o
def clay():
    s = reset(); o3.world((1, 1, 1), .35); o = carved(); n = N('clay'); k = n.step(n.attr('d'), -.006, .010); g = n.noise(n.node('NewGeometry').outputs['Position'], 14, 6, .6)
    n.set(Base_Color=n.mix(k, PLASTER, CORAL), Roughness=n.math('SUBTRACT', .78, n.math('MULTIPLY', k, .38)), Subsurface_Weight=.08, Subsurface_Radius=(.1, .06, .04), Normal=n.bump(g, .10, .01)); o.data.materials.append(n.m)
    studio(view(s), 700, 420, 120); done()
def anatomy():
    s = reset(); o3.world((1, .98, .95), .28); o = carved(line=.075, width=.030, bic=.085); n = flesh(None, None, None, **RED, ten=None) if False else None
    m = N('ecorche'); x, y, z = (m.attr(q) for q in ('cx', 'cy', 'cz')); big = m.noise(m.vec(m.math('MULTIPLY', x, 4.2), m.math('MULTIPLY', y, 4.2), m.math('MULTIPLY', z, .55)), 1.7, 3); thin = m.noise(m.vec(m.math('MULTIPLY', x, 20), m.math('MULTIPLY', y, 20), m.math('MULTIPLY', z, .9)), 2.2, 5, .62)
    k = m.step(m.attr('d'), -.006, .012); hot = m.mix(m.step(big, .3, .7), o3.lin('#8E1216'), o3.lin('#DA3429')); cold = m.mix(m.step(big, .3, .7), o3.lin('#74433C'), o3.lin('#A56A5E')); c = m.mix(k, cold, hot); c = m.mix(m.math('MULTIPLY', m.step(thin, .52, .74), .38), c, o3.lin('#EDB6A4'))
    ten = m.step(m.math('ADD', m.math('MAXIMUM', m.attr('ten'), m.attr('hand')), m.math('MULTIPLY', m.math('SUBTRACT', thin, .5), .9)), .34, .74); c = m.mix(ten, c, o3.lin('#E9DCC6')); c = m.mix(m.math('MULTIPLY', m.math('SUBTRACT', 1, m.step(m.attr('near'), 0, .035)), m.math('SUBTRACT', .75, m.math('MULTIPLY', m.attr('hand'), .75))), c, o3.lin('#3A1512'))
    m.set(Base_Color=c, Roughness=m.math('ADD', .32, m.math('MULTIPLY', thin, .22)), Subsurface_Weight=.14, Subsurface_Radius=(.09, .025, .015), Coat_Weight=.45, Coat_Roughness=.18, Normal=m.bump(thin, .55, .014, m.bump(big, .7, .05))); o.data.materials.append(m.m)
    studio(view(s), 760, 700, 130); done()
def shell(name, tint, k=.92, glow=.0, rough=.12):
    """Skin like thin glass: clear where you look straight at it, bright along its edge."""
    n = N(name); lw = n.node('LayerWeight'); lw.inputs[0].default_value = .32; f = n.math('MULTIPLY', n.math('POWER', lw.outputs['Facing'], 1.7), k); tr = n.node('BsdfTransparent'); tr.inputs[0].default_value = (*[1 - (1 - c) * .12 for c in tint], 1); mx = n.node('MixShader'); n.link(f, mx.inputs[0]); n.link(tr.outputs[0], mx.inputs[1]); n.link(n.b.outputs[0], mx.inputs[2]); n.link(mx.outputs[0], n.out.inputs['Surface'])
    n.set(Base_Color=tint, Roughness=rough, Coat_Weight=1.0, Coat_Roughness=.04, Emission_Color=tint, Emission_Strength=glow); return n
def rod(a, b, prof, m, name='bone', seg=48, bow=None):
    a, b = np.array(a), np.array(b); z = unit(b - a); x = unit(np.cross(z, B.hinge)); y = np.cross(z, x); L = np.linalg.norm(b - a); v = []
    for u, rx, ry in prof:
        c = a + z * L * u + (bow * math.sin(math.pi * u) if bow is not None else 0)
        for j in range(seg): q = 2 * math.pi * j / seg; v.append(c + x * rx * math.cos(q) + y * ry * math.sin(q))
    f = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(len(prof) - 1) for j in range(seg)] + [tuple(range(seg))[::-1], tuple((len(prof) - 1) * seg + j for j in range(seg))]
    o = mesh(name, v, f, m); q = o.modifiers.new('s', 'SUBSURF'); q.render_levels = 2; return o
def bones(m):
    ball = [(-.055, .06, .06), (-.045, .15, .15), (-.01, .21, .21), (.035, .215, .21), (.075, .16, .16), (.12, .115, .115)]
    rod(S, E, ball + [(.3, .095, .10), (.55, .09, .095), (.78, .10, .12), (.90, .11, .21), (.965, .13, .27), (1.0, .11, .25), (1.02, .05, .15)], m, 'humerus')
    side = LAT * .13; W2 = W - FA * .05
    rod(E + side + FA * .16, W2 + side * .9, [(0, .08, .08), (.01, .11, .11), (.045, .115, .115), (.09, .075, .075), (.2, .08, .08), (.6, .075, .085), (.9, .10, .12), (.97, .12, .15), (1, .09, .12)], m, 'radius', bow=LAT * .05)
    rod(E - side * .8 - FA * .20, W2 - side * .8, [(0, .06, .06), (.01, .12, .11), (.06, .14, .12), (.12, .115, .10), (.3, .08, .08), (.8, .06, .06), (.97, .075, .075), (1, .05, .05)], m, 'ulna', bow=-LAT * .03)
def bone_mat():
    n = N('bone'); g = n.noise(n.node('NewGeometry').outputs['Position'], 9, 6, .6); n.set(Base_Color=n.mix(n.step(g, .3, .75), o3.lin('#EADFC8'), o3.lin('#D2C09D')), Roughness=.55, Subsurface_Weight=.12, Subsurface_Radius=(.08, .06, .04), Normal=n.bump(g, .2, .01)); return n.m
def muscle_mat(name='muscle', **k):
    n = N('x'); bpy.data.materials.remove(n.m); q = dict(RED); q.update(k); m = N(name); return m, q
def real(fine=1.0, deep='#8A1115', bright='#D63A30'):
    m = N('real'); x, y, z, ten = (m.attr(q) for q in ('acx', 'acy', 'along', 'ten')); big = m.noise(m.vec(m.math('MULTIPLY', x, 3.6 * fine), m.math('MULTIPLY', y, 3.6 * fine), m.math('MULTIPLY', z, .8)), 1.7, 3); thin = m.noise(m.vec(m.math('MULTIPLY', x, 22 * fine), m.math('MULTIPLY', y, 22 * fine), m.math('MULTIPLY', z, 1.3)), 2.2, 6, .62)
    c = m.mix(m.step(big, .3, .7), o3.lin(deep), o3.lin(bright)); c = m.mix(m.math('MULTIPLY', m.step(thin, .52, .74), .42), c, o3.lin('#F0B7A5')); k = m.step(m.math('ADD', ten, m.math('MULTIPLY', m.math('SUBTRACT', thin, .5), 1.2)), .32, .72)
    m.set(Base_Color=m.mix(k, c, o3.lin('#F2E8D6')), Roughness=m.math('ADD', .28, m.math('MULTIPLY', thin, .22)), Subsurface_Weight=.18, Subsurface_Radius=(.09, .025, .015), Coat_Weight=.6, Coat_Roughness=.14, Normal=m.bump(thin, .6, .014, m.bump(big, .8, .055))); return m.m
def glass():
    """Clear skin over the real muscle. The skin is a picture of its own with a clean edge: seen through in one go it came out as dots."""
    from PIL import Image
    s = reset(); o3.world((1, 1, 1), .30); o = flex(arm_mesh(3)); b = biceps(o); b.data.materials.append(real()); bones(bone_mat()); f = view(s); studio(f, 760, 800, 160); o.hide_render = True; done('g-in')
    for q in s.objects:
        if q.type == 'MESH': q.hide_render = q is not o
    n = N('skin'); n.set(Base_Color=o3.lin('#9FBBCB'), Roughness=.16, Coat_Weight=1.0, Coat_Roughness=.05); o.data.materials.append(n.m); done('g-skin')
    e = N('edge'); lw = e.node('LayerWeight'); lw.inputs[0].default_value = .30; em = e.node('Emission'); k = e.math('ADD', e.math('MULTIPLY', e.math('POWER', lw.outputs['Facing'], 1.6), .92), .10); e.link(k, em.inputs[0]); e.link(em.outputs[0], e.out.inputs['Surface']); o.data.materials[0] = e.m; s.view_settings.view_transform = 'Raw'; s.cycles.samples = 24; done('g-edge')
    a, k, m = (Image.open(f'{OUT}/g-{q}.png').convert('RGBA') for q in ('in', 'skin', 'edge')); S1 = np.asarray(k).astype(float); A = np.asarray(m).astype(float)[:, :, 0] / 255 * S1[:, :, 3] / 255; hi = np.clip((S1[:, :, :3].max(2) - 238) / 17, 0, 1) * .45 * S1[:, :, 3] / 255; S1[:, :, 3] = np.maximum(np.clip(A, 0, 1) * .95, hi) * 255; out = Image.alpha_composite(a, Image.fromarray(S1.astype('uint8'), 'RGBA')); out.save(f'{OUT}/glass.png')
def solo():
    s = reset(); o3.world((1, .98, .95), .28); o = flex(arm_mesh(3)); b = biceps(o); b.data.materials.append(real()); bpy.data.objects.remove(o); bones(bone_mat()); studio(view(s), 760, 700, 130); done()
def night():
    s = reset(); o3.world((.9, .95, 1), .12); o = carved(line=.045, bic=.07); n = N('night'); k = n.step(n.attr('d'), -.004, .010)
    n.set(Base_Color=n.mix(k, o3.lin('#1B1D19'), LIME), Roughness=n.math('SUBTRACT', .42, n.math('MULTIPLY', k, .26)), Coat_Weight=.5, Coat_Roughness=.08, Emission_Color=LIME, Emission_Strength=n.math('MULTIPLY', k, .28)); o.data.materials.append(n.m); studio(view(s), 620, 1500, 90); done()
def facets():
    s = reset(); o3.world((1, 1, 1), .35); o = flex(arm_mesh(2), .36); q = o.modifiers.new('d', 'DECIMATE'); q.ratio = 620 / max(1, len(o.data.polygons) * 2); q.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
    p, t, a, r, ft, fa, fr, d = regions(o); me = o.data; a1, a2 = N('paper'), N('colour'); a1.set(Base_Color=o3.lin('#E9E2D4'), Roughness=.7); a2.set(Base_Color=CORAL, Roughness=.5); me.materials.append(a1.m); me.materials.append(a2.m)
    for f in me.polygons: f.use_smooth = False; f.material_index = int(np.mean([d[i] for i in f.vertices]) > .02)
    studio(view(s), 900, 420, 70); done()
def torso(skin=PLASTER, colour=CORAL, name='body'):
    """The whole upper body, one arm bent: where the muscle is."""
    s = reset(); o3.world((1, 1, 1), .35); U = np.array([0, 0, 1.0]); T = Body([(f'arms/{q}-upperarm-muscle-incr', .8) for q in 'lr'] + [(f'arms/{q}-upperarm-shoulder-muscle-incr', .7) for q in 'lr'] + [(f'arms/{q}-lowerarm-muscle-incr', .6) for q in 'lr'] + [('torso/torso-muscle-pectoral-incr', .6), ('torso/torso-muscle-dorsi-incr', .6), ('torso/torso-vshape-incr', .5)])
    for side, el in (('L', 100), ('R', 100)): T.bend(side, el)
    drop = lambda side, k: rot(np.array([0, 1.0, 0]), math.radians(k if side == 'L' else -k))
    for side in 'LR': T.turn[f'upperarm01.{side}'] = drop(side, 22)
    v = T.posed(); P = {q: [T.at(f'{b}.{q}') for b in ('upperarm01', 'lowerarm01', 'wrist')] for q in 'LR'}; use = sorted({i for q in T.f for i in q}); at = {i: k for k, i in enumerate(use)}
    o = mesh('body', v[use], [[at[i] for i in q] for q in T.f]); m = o.modifiers.new('s', 'SUBSURF'); m.levels = 2; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s')
    # a mannequin has no face, and nothing below the waist
    neck = T.at('head'); p = co(o); top = p[:, 2].max(); chin = neck[2] - .92; h = p[p[:, 2] > neck[2] + .35]; c = np.array([0, (h[:, 1].min() + h[:, 1].max()) / 2 - .02, (top + chin) / 2]); R = np.array([.73, .90, (top - chin) / 2]); q = p - c; u = q / np.linalg.norm(q, axis=1)[:, None]; egg = c + u / np.linalg.norm(u / R, axis=1)[:, None]
    w = sm(chin - .05, chin + .50, p[:, 2] - .55 * (p[:, 1] - c[1] > .2) * 0); put(o, p + (egg - p) * w[:, None]); p = co(o); arms = np.abs(p[:, 0]) > 1.9
    melt(o, np.where(p[:, 2] > chin - .5, 1.0, np.where(arms, 0, .55)), 26)
    global S, E, W, AX, LEN, FA, FL, ANT, LAT, FANT; d = np.full(len(o.data.vertices), -1.0); import arm as A
    for q in 'LR':
        s1, e1, w1 = P[q]; A.S, A.E, A.W = s1, e1, w1; A.AX = unit(e1 - s1); A.LEN = np.linalg.norm(e1 - s1); A.FA = unit(w1 - e1); A.FL = np.linalg.norm(w1 - e1); A.ANT = unit(A.FA - (A.FA @ A.AX) * A.AX); L = np.cross(A.AX, A.ANT); L = L * (1 if L @ np.array([1 if q == 'L' else -1, 0, 0]) > 0 else -1); A.LAT = unit(L); A.FANT = unit(-A.AX - (-A.AX @ A.FA) * A.FA)
        p, t, a, r, ft, fa, fr, dd = regions(o); near = r < .85; dd = np.where(near, dd, -1.0); x = np.clip((t - .24) / .72, 0, 1); put(o, p + normals(o) * (.20 * np.sin(np.pi * x ** 1.25) ** 1.3 * sm(-.02, .42, dd) - .035 * np.exp(-(dd / .035) ** 2))[:, None]); d = np.maximum(d, dd)
    attr(o, 'd', d); hip = T.at('spine05')[2] - .15; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, hip), plane_no=(0, 0, 1), clear_inner=True); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bm.to_mesh(o.data); bm.free()
    n = N('b'); k = n.step(n.attr('d'), -.006, .012); n.set(Base_Color=n.mix(k, skin, colour), Roughness=n.math('SUBTRACT', .74, n.math('MULTIPLY', k, .34)), Subsurface_Weight=.06, Subsurface_Radius=(.1, .06, .04)); o.data.materials.append(n.m)
    p = co(o); c = (p.max(0) + p.min(0)) / 2; size = max(np.ptp(p[:, 0]), np.ptp(p[:, 2])) * 1.10; z = unit(np.array([.36, -1, .10])); f = look(s, z, U, c, size); q = (p - c) @ np.array(f).T; c = c + f[0] * (q[:, 0].max() + q[:, 0].min()) / 2 + f[1] * (q[:, 1].max() + q[:, 1].min()) / 2; f = look(s, z, U, c, max(np.ptp(q[:, 0]), np.ptp(q[:, 1])) * 1.08)
    for pos, w, h, e, col in [((-9, 11, 12), 9, 9, 3400, (1, .97, .93)), ((12, 6, -9), 4, 12, 3000, (.93, .97, 1)), ((-12, 0, -7), 4, 12, 1500, (.93, .97, 1)), ((8, -4, 14), 14, 14, 500, (1, 1, 1))]: o3.area(tuple(c + pos[0] * f[0] + pos[1] * f[1] + pos[2] * f[2]), tuple(c), w, h, e, col)
    done(name)
def body(): torso()
def knot():
    s = reset(); o3.world((1, 1, 1), .35); o = carved(); n = N('c'); k = n.step(n.attr('d'), -.006, .010); n.set(Base_Color=n.mix(k, PLASTER, CORAL)); o.data.materials.append(n.m); p, t, a, r, ft, fa, fr, d = regions(o); studio(view(s, pts=p[(t > .05) & (t < .5) & (np.abs(a) < 1.2) & (r < 1.2)]), 700, 420, 120); done()
def hand():
    s = reset(); o3.world((1, 1, 1), .4); o = arm_mesh(2); n = N('h'); n.set(Base_Color=PLASTER); o.data.materials.append(n.m); share = co(o); far = share[(share - E) @ FA > FL * .9]
    for i, turn in enumerate((30, 120, 210, 300)):
        for l in [q for q in s.collection.objects if q.type == 'LIGHT']: bpy.data.objects.remove(l)
        studio(view(s, turn=turn, pts=far, roll=0), 700, 420, 120); o3.shoot(f'{OUT}/h{i}.png')
if __name__ == '__main__': globals()[STYLE]()
