"""The things of titanium and steel: the bathroom scale and the thali (Molten Sun, the look the owner chose on 31 December 2026), and the covered
steel bowl that stands on the thali for a food without a picture of its own. The studio is the one of scripts/objects_3d.py, which says how to install it.

    b3d/bin/python scripts/metal_3d.py scale thali katori   # one picture, or none named for all of them, into $OUT (objects3d)
    b3d/bin/python scripts/metal_3d.py --pack               # the pictures of the app: src/objects/scale, thali, plate (the thali, small) and katori.webp

The scale is one picture for every weight: src/views/things.ts draws the number on its display.
"""
import math, os, re, sys
from pathlib import Path
import objects_3d as o
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view as see

OUT, FAST = os.path.abspath(os.environ.get('OUT', 'objects3d')), os.environ.get('FAST')
TI = '#B9B2A6'  # titanium: warmer and darker than steel

# ---------- metal and light ----------
def titanium(rough=.30):
    return o.mat('ti', Base_Color=o.lin(TI), Metallic=1.0, Roughness=rough)
def brushed(m, along='X', k=.16):
    n = m.node_tree; co = n.nodes.new('ShaderNodeTexCoord'); mp = n.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.35, 60, 60) if along == 'X' else (60, .35, 60)
    no = n.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 3; no.inputs['Detail'].default_value = 4
    n.links.new(co.outputs['Object'], mp.inputs[0]); n.links.new(mp.outputs[0], no.inputs['Vector'])
    r = n.nodes.new('ShaderNodeMapRange'); b = n.nodes['Principled BSDF']; v = b.inputs['Roughness'].default_value; r.inputs['To Min'].default_value = v - k; r.inputs['To Max'].default_value = v + k
    n.links.new(no.outputs[0], r.inputs[0]); n.links.new(r.outputs[0], b.inputs['Roughness'])
    bu = n.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .10; bu.inputs['Distance'].default_value = .01; n.links.new(no.outputs[0], bu.inputs['Height']); n.links.new(bu.outputs[0], b.inputs['Normal'])
    return m
def at(s, x, y, z):
    bpy.context.view_layer.update(); p = see(s, s.camera, Vector((x, y, z))); return p.x, 1 - p.y
def sun(at_, k=1):
    # low sun from the back left, as in the photographs of the food; a big soft room, and a little from the front
    o.area((-9, 9, 11), at_, 3.4, 3.4, 1500 * k, (1, .94, .85)); o.area((10, 2, 8), at_, 3, 9, 330 * k, (.86, .92, 1)); o.area((0, -12, 9), at_, 9, 3, 420 * k)
def scale():
    W, H = 1080, 900
    s = o.reset(W, H, 40 if FAST else 200, pitch=60, target=(0, 0, .5), size=8.35, yaw=0, lens=110)
    s.render.threads = 4; s.cycles.film_transparent_glass = False
    sun((0, 0, 1)); o.world((1, .98, .96), .38)
    o.slab('frame', 9.3, 8.7, .66, 1.75, .22, brushed(titanium(.27)), z=.40)
    G = o.mat('g', Base_Color=o.lin('#101316'), Roughness=.09, Coat_Weight=1.0, Coat_Roughness=.03)
    o.slab('glass', 8.86, 8.26, .15, 1.54, .07, G, z=1.0)
    # where the feet go: the footprints of the app's own scale, in the same metal
    T = brushed(titanium(.36), 'Y'); kk = 1.0
    for sx in (-1, 1):
        f = o.spl([(-1, 0), (-.93, .34), (-.75, .52), (-.45, .50), (-.1, .47), (.3, .66), (.65, .80), (.85, .70), (.96, .42), (1, 0)]); ys = [-math.cos(math.pi * k / 60) for k in range(61)]
        a = [(f(y) * .92 + .10 * max(0, -y + .1) * -1 + .10, y * 1.72) for y in ys] + [(-f(y) * .92 + .26 * math.exp(-((y + .02) / .38) ** 2) + .10 * max(0, -y + .1) * -1 + .02, y * 1.72) for y in ys[-2:0:-1]]
        vs = [(x * -sx * kk, y * kk, 0) for x, y in a] + [(x * -sx * kk, y * kk, .06) for x, y in a]; n = len(a)
        m = o.mesh('plate', vs, [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], T, smooth=False)
        g = -sx * .09; m.location = (sx * 1.85, -1.74, 1.12); m.rotation_euler = (0, 0, g); b = m.modifiers.new('b', 'BEVEL'); b.width = .035; b.segments = 4; b.limit_method = 'ANGLE'
        for x, y, q, l in ((-.52, 2.02, .29, .36), (.02, 2.12, .21, .27), (.40, 1.98, .18, .23), (.70, 1.74, .165, .2), (.93, 1.42, .15, .18)):
            x *= sx * kk; y *= kk; t = o.disc('toe', 1, .06, T, sx * 1.85 + x * math.cos(g) - y * math.sin(g), -1.74 + x * math.sin(g) + y * math.cos(g), 1.12, .03); t.scale = (q * kk, l * kk, 1); t.rotation_euler = (0, 0, g)
    D = o.mat('d', Base_Color=o.lin('#030404'), Roughness=.16)
    o.slab('shown', 7.0, 2.75, .012, .62, .004, D, z=1.142).location = (0, 2.25, 0)
    K = o.mat('k', Base_Color=o.lin('#22241f'), Roughness=.8)
    for sx in (-1, 1):
        for sy in (-1, 1): o.disc('foot', .7, .44, K, sx * 3.2, sy * 3.0, 0, .08)
    q = [at(s, x, y, 1.16) for x, y in ((-3.5, 3.625), (3.5, 3.625), (3.5, .875), (-3.5, .875))]
    print('scale: the display', [(round(x, 4), round(y, 4)) for x, y in q], 'foot', at(s, 0, 0, 0), 'px a dm', W * (at(s, 1, 0, 0)[0] - at(s, 0, 0, 0)[0]))
    o.shoot(f'{OUT}/scale.png')
def thali():
    W, H = 1100, 860
    s = o.reset(W, H, 40 if FAST else 150, pitch=45, target=(0, 0, .3), size=8.6, yaw=0, lens=110)
    s.render.threads = 4
    sun((0, 0, 0), .8); o.world((1, .97, .93), .42)
    # turned on a lathe: rings so fine that the light runs out from the middle in fans, as on a thali
    S = o.mat('spun', Base_Color=o.lin('#C9C5BE'), Metallic=1.0, Roughness=.30, Anisotropic=.86, Anisotropic_Rotation=.25); n = S.node_tree; b = n.nodes['Principled BSDF']
    t = n.nodes.new('ShaderNodeTangent'); t.direction_type = 'RADIAL'; t.axis = 'Z'; n.links.new(t.outputs[0], b.inputs['Tangent'])
    co = n.nodes.new('ShaderNodeTexCoord'); sp = n.nodes.new('ShaderNodeVectorMath'); sp.operation = 'LENGTH'; no = n.nodes.new('ShaderNodeTexNoise'); no.noise_dimensions = '1D'; no.inputs['Scale'].default_value = 26; no.inputs['Detail'].default_value = 5
    r = n.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = .20; r.inputs['To Max'].default_value = .42
    n.links.new(co.outputs['Object'], sp.inputs[0]); n.links.new(sp.outputs['Value'], no.inputs['W']); n.links.new(no.outputs[0], r.inputs[0]); n.links.new(r.outputs[0], b.inputs['Roughness'])
    o.lathe('thali', [(0.001, .0), (4.25, .0), (4.5, .10), (4.74, .62)] + o.arc(4.80, .66, .085, -20, 170, 10) + [(4.62, .62), (4.40, .20), (4.18, .10), (0.001, .10)], S)
    # its rim is titanium
    o.lathe('rim', o.arc(4.80, .69, .10, -40, 190, 14), titanium(.24))
    print('thali: the middle', at(s, 0, 0, .1), 'half', at(s, 4.88, 0, .66), 'near', at(s, 0, -4.88, .66), 'far', at(s, 0, 4.88, .66))
    o.shoot(f'{OUT}/thali.png')
# ---------- the bowl ----------
def spun(name, col, rough=.26):
    S = o.mat(name, Base_Color=o.lin(col), Metallic=1.0, Roughness=rough, Anisotropic=.7); n = S.node_tree; b = n.nodes['Principled BSDF']
    k = n.nodes.new('ShaderNodeTangent'); k.direction_type = 'RADIAL'; k.axis = 'Z'; n.links.new(k.outputs[0], b.inputs['Tangent']); return S
def katori():
    """A covered steel bowl: what a food without a picture of its own is on the thali, never the picture of something else."""
    W, H = 620, 560
    s = o.reset(W, H, 40 if FAST else 180, pitch=42, target=(0, 0, 1.35), size=6.7, yaw=0, lens=110)
    s.render.threads = 4
    sun((0, 0, 1), .55); o.world((1, .97, .93), .5)
    S = spun('steel', '#CFCBC4')
    r, h = 2.55, 1.75
    side = [(r * (.60 + .40 * math.sin(a)), h * (1 - math.cos(a))) for a in [math.pi / 2 * i / 20 for i in range(1, 21)]]
    o.lathe('bowl', [(0, .0), (r * .58, .0)] + side + o.arc(r + .02, h + .02, .07, -60, 170, 10) + [(r - .10, h - .02), (r - .4, h - .4), (0, h - .5)], S)
    # the lid lies in the rim: a low dome with a step, and a knob to lift it by
    lid = [(r - .06, h + .06), (r - .02, h + .13), (r - .10, h + .20), (r - .34, h + .22)] + [((r - .36) * math.cos(a), h + .22 + .82 * math.sin(a)) for a in [math.pi / 2 * i / 22 for i in range(1, 22)]] + [(.0, h + 1.04)]
    o.lathe('lid', [(0, h + .02)] + lid, S)
    K = titanium(.22)
    o.lathe('knob', [(0, h + 1.0), (.17, h + 1.0), (.15, h + 1.12), (.20, h + 1.2)] + o.arc(.27, h + 1.33, .13, -80, 80, 10) + [(.18, h + 1.47), (0, h + 1.49)], K)
    o.shoot(f'{OUT}/katori.png')

# ---------- the pictures ----------
def pack():
    """Cut out, made small and saved. The bowl gets the soft shadow of every other food (stand() in scripts/food_pics.py)."""
    from PIL import Image, ImageEnhance
    to = Path(os.environ.get('TO', 'src/objects'))
    def save(im, name, size):
        im.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA').save(to / f'{name}.webp', quality=84, alpha_quality=88, method=6); print(name, size)
    def cut(name):
        im = Image.open(f'{OUT}/{name}.png').convert('RGBA'); return im.crop(im.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox())
    save(Image.open(f'{OUT}/scale.png').convert('RGBA'), 'scale', (396, 330))  # the whole picture: the place of the display was measured in it
    plate = cut('thali'); save(plate, 'thali', (900, 646)); save(plate, 'plate', (240, 172))
    here = Path(__file__).with_name('food_pics.py'); known = {'__file__': str(here), '__name__': 'food_pics'}
    argv, sys.argv = sys.argv, ['food_pics', '/nothing-to-cut']; exec(re.split(r'\nn = 0\n', here.read_text())[0], known); sys.argv = argv
    bowl = cut('katori'); light = ImageEnhance.Brightness(ImageEnhance.Contrast(bowl.convert('RGB')).enhance(1.12)).enhance(1.10)
    save(known['stand'](Image.merge('RGBA', [*light.split(), bowl.getchannel('A')])), 'katori', (400, 400))

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); names = sys.argv[1:]
    if names == ['--pack']: pack(); sys.exit()
    for n in names or ['scale', 'thali', 'katori']: {'scale': scale, 'thali': thali, 'katori': katori}[n]()
