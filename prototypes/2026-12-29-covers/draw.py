"""Draws the pictures of the workouts with one of the owner's two coaches, lit like in a photo studio.

    COACHES=folder OUT=folder python draw.py woman t-core,w-squat 1120 36
    COACHES=folder OUT=folder python draw.py man film 960 14          the squat, picture by picture

COACHES holds the two models (coach-man.glb, coach-woman.glb and a .json beside each with the length of every movement).
They are not in this repository, which is public; the owner has them. What each picture shows stands in shots.json.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
WHO, NAMES = sys.argv[1], sys.argv[2].split(',')
WIDTH = int(sys.argv[3]) if len(sys.argv) > 3 else 1120
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 36
FROM, OUT = os.environ['COACHES'], os.environ.get('OUT', '.')
HER = WHO == 'woman'
SHOTS = json.load(open(f'{HERE}/shots.json'))
FILM = SHOTS.pop('film')
FPS = 24


def light_of(h):
    """A colour as it is written in CSS, as light."""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (1,)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'{FROM}/coach-{WHO}.glb', merge_vertices=HER)
INFO = json.load(open(f'{FROM}/coach-{WHO}.json'))
scene = bpy.context.scene
for o in [o for o in bpy.data.objects if o.name.startswith('Icosphere')]:
    bpy.data.objects.remove(o)
things = list(bpy.data.objects)
bones = next(o for o in things if o.type == 'ARMATURE')
body = next(o for o in things if o.name == 'body')
update = bpy.context.view_layer.update

if HER:
    # Her surface has small dents, folded slivers and a frayed line between cloth and skin; the relief picture frays it even more
    from tidy import Calm, hem, tidy
    tidy(body)
    calm = Calm(body)
    calm.unfold()
    hem(body)
    body.shadow_terminator_shading_offset, body.shadow_terminator_geometry_offset = .15, .2
    nodes = body.data.materials[0].node_tree
    look = next(x for x in nodes.nodes if x.type == 'BSDF_PRINCIPLED')
    for link in list(look.inputs['Normal'].links):
        nodes.links.remove(link)
    link = look.inputs['Roughness'].links[0]
    less = nodes.nodes.new('ShaderNodeMath')
    less.operation = 'MULTIPLY_ADD'
    less.inputs[1].default_value, less.inputs[2].default_value = .75, .25
    nodes.links.new(link.from_socket, less.inputs[0])
    nodes.links.new(less.outputs[0], look.inputs['Roughness'])

REST = {b.name: b.matrix_basis.copy() for b in bones.pose.bones}
soft = None
if HER:
    from soft import Soft
    soft = Soft(body, bones)
    for m in list(body.modifiers):
        if m.type == 'ARMATURE':
            body.modifiers.remove(m)
if 'custom_normal' in body.data.attributes and HER:
    body.data.attributes.remove(body.data.attributes['custom_normal'])
if HER:
    body.data.shade_smooth()
HOME = bones.location.copy()
BASE = {o.name: o.matrix_basis.copy() for o in things}
mat = bpy.data.objects['mat'].data
MAT_X = [v.co.x for v in mat.vertices]


def bend():
    if soft:
        soft.pose()
        calm.light(tuck)
        update()


def moves(o):
    """What moves an object: its own tracks and those of its bones."""
    for d in (o, o.data if o.type == 'ARMATURE' else None):
        ad = getattr(d, 'animation_data', None) if d else None
        if ad:
            yield ad


def clean(clip):
    for o in things:
        for ad in moves(o):
            for t in ad.nla_tracks:
                t.mute = True
    update()
    for o in things:
        o.matrix_basis = BASE[o.name].copy()
    for b in bones.pose.bones:
        b.matrix_basis = REST[b.name].copy()
    # in a plank the forearms reach further than the mat of the other movements
    for v, x in zip(mat.vertices, MAT_X):
        v.co.x = x * 1.06 + .2 if clip == 'plank' else x
    mat.update()
    update()


def pick(clip):
    for o in things:
        for ad in moves(o):
            ad.action = None
            for t in ad.nla_tracks:
                t.mute = not (t.name == clip or any(s.name == clip or (s.action and s.action.name.split('_')[0] == clip) for s in t.strips))


def at(clip, x):
    """0 is the start of a movement, 1 the far end, 2 the start again."""
    i = INFO[clip]
    f = 1 + scene.render.fps * (i['down'] * x if x <= 1 else i['down'] + i['hold'] + i['up'] * (x - 1))
    scene.frame_set(int(f), subframe=f - int(f))
    update()
    bend()


def surface(o):
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    m = np.array(e.matrix_world)
    e.to_mesh_clear()
    return a.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]


def aim(s):
    """A pose that is no exercise (a walk, a run, a jump): each limb is pointed, and the lowest point set on the floor."""
    keep = {b.name: b.matrix_basis.copy() for b in bones.pose.bones}
    for o in things:
        for ad in moves(o):
            for t in ad.nla_tracks:
                t.mute = True
    for b in bones.pose.bones:
        b.matrix_basis = keep[b.name]
    update()
    own = s.get('own', {}).get(WHO, {})
    for name, to in s['aim']:
        b = bones.pose.bones['mixamorig' + name]
        q = (b.tail - b.head).normalized().rotation_difference(Vector(own.get(name, to)).normalized())
        b.matrix = Matrix.Translation(b.head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-b.head) @ b.matrix
        update()
    bend()
    bones.location.z += s.get('lift', 0) - float(surface(body)[:, 2].min())
    update()


def area(name, where, to, size, power, color=(1, 1, 1), tall=None):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.color, data.shape, data.size, data.size_y = power, color, 'RECTANGLE', size, tall or size
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.location = where
    o.rotation_euler = (Vector(to) - Vector(where)).to_track_quat('-Z', 'Y').to_euler()
    return o


def ground(color):
    """Back wall and floor in one piece."""
    import bmesh
    me, b = bpy.data.meshes.new('ground'), bmesh.new()
    line = [(-9, 0)] + [(3.2 + 2.2 * math.sin(a), 2.2 - 2.2 * math.cos(a)) for a in [i * math.pi / 2 / 16 for i in range(17)]] + [(5.4, 9)]
    rows = [[b.verts.new((x, y, z)) for x, z in line] for y in (-14, 14)]
    for i in range(len(line) - 1):
        b.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i])).smooth = True
    b.to_mesh(me)
    o = bpy.data.objects.new('ground', me)
    scene.collection.objects.link(o)
    m = bpy.data.materials.new('ground')
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value, p.inputs['Roughness'].default_value = light_of(color), .78
    me.materials.append(m)
    return o


camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.lens, camera.data.sensor_width, camera.data.sensor_fit, camera.data.clip_end = 62, 36, 'HORIZONTAL', 60
world = bpy.data.worlds.new('world')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = .22
scene.render.engine = 'CYCLES'
c = scene.cycles
c.device, c.samples, c.use_denoising, c.denoiser, c.max_bounces = 'CPU', SAMPLES, True, 'OPENIMAGEDENOISE', 5
if HER:
    c.sample_clamp_direct = 3  # no jagged white line where the light from behind meets an edge
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.render.image_settings.file_format = 'PNG'
figure, back = bpy.data.collections.new('figure'), bpy.data.collections.new('back')
for o in things:
    figure.objects.link(o)
stage = []
tuck = False


def draw(name, s):
    global stage, tuck
    tuck = s.get('tuck', False)
    s = {**s, **{k: v for k, v in s.get('own', {}).get(WHO, {}).items() if k in ('up', 'floor')}}
    clip = s['clip']
    clean(clip)
    pick(clip)
    at(clip, s.get('ref', s['at']))
    bones.location = HOME.copy()
    if s.get('aim'):
        aim(s)
    here = lambda o: o.type == 'MESH' and min(abs(x) for x in o.matrix_world.to_scale()) >= .02  # what is not in use is shrunk to nothing
    alone = s.get('aim') or s.get('fit') == 'body'
    p = np.concatenate([a[::max(1, len(a) // 600)] for a in (surface(o) for o in things if here(o) and (o.name == 'body' or not alone)) if len(a)])
    lo, hi = Vector(p.min(0).tolist()), Vector(p.max(0).tolist())
    for o in things:
        o.hide_render = o.type == 'MESH' and (not here(o) or bool(s.get('aim') and o.name != 'body'))
    if 'ref' in s:
        at(clip, s['at'])
    size, yaw, up = hi - lo, math.radians(s['yaw']), math.radians(s['el'])
    look_at = (lo + hi) / 2 + Vector((0, 0, s.get('up', 0)))
    to = Vector((math.cos(yaw) * math.cos(up), math.sin(yaw) * math.cos(up), math.sin(up)))
    shape = s.get('asp', 4 / 3)
    wide = 2 * math.atan(18 / camera.data.lens)
    tall = 2 * math.atan(math.tan(wide / 2) / shape)
    across = abs(size.x * math.sin(yaw)) + abs(size.y * math.cos(yaw))
    far = max(size.z / 2 / math.tan(tall / 2), across / 2 / math.tan(wide / 2)) * s.get('far', 1.25) + .3
    camera.location = look_at + to * far
    camera.rotation_euler = (-to).to_track_quat('-Z', 'Y').to_euler()
    camera.data.shift_x = -s.get('right', .12)
    for o in stage:
        bpy.data.objects.remove(o)
    g = ground(s['color'])
    g.rotation_euler = (0, 0, yaw + math.pi)
    g.location = (look_at.x, look_at.y, s.get('floor', 0) - .001)
    back.objects.link(g)
    round_ = lambda a, r, z: (look_at.x + math.cos(yaw + math.radians(a)) * r, look_at.y + math.sin(yaw + math.radians(a)) * r, z)
    on = [
        area('key', round_(48, 3.4, 3.1), look_at, 2.4, 430, (1, .94, .86)),
        area('fill', round_(-50, 4.2, 1.8), look_at, 3.2, 80, (.86, .93, 1)),
        area('rim', round_(-140, 2.9, 2.9), look_at, 1.0, 420, (1, .98, .94), 1.8),
        area('rim2', round_(150, 3.1, 2.4), look_at, .8, 190, (.85, .93, 1), 1.8),
    ]
    off = [
        area('ground', round_(48, 3.4, 3.1), look_at, 2.0, 95),
        area('wall', round_(178, 1.2, 5.0), (look_at.x - to.x * 4.4, look_at.y - to.y * 4.4, 1.6), 3.0, 230),
    ]
    for o in on:
        o.light_linking.receiver_collection = figure
    for o in off:
        o.light_linking.receiver_collection = back
    stage = [g, *on, *off]
    r = scene.render
    r.resolution_x = WIDTH if shape > 1 else int(WIDTH * .6)
    r.resolution_y, r.resolution_percentage = int(r.resolution_x / shape), 100
    r.filepath = f'{OUT}/{name}-{"f" if HER else "m"}.png'
    bpy.ops.render.render(write_still=True)
    print('done', name, flush=True)


for name in NAMES:
    if name != 'film':
        draw(name, SHOTS[name])
        continue
    # one rep for the page of a workout: up from the bottom, a breath, down again, 24 pictures a second
    i = INFO[FILM['clip']]
    steps = [k / FPS / i['down'] for k in range(round(i['down'] * FPS))] + [1] * round(i['hold'] * FPS) + [1 + k / FPS / i['up'] for k in range(round(i['up'] * FPS) + 1)]
    turn = round(i['down'] * FPS)
    for n, x in enumerate(steps[turn:] + [0] * 10 + steps[:turn] + [1] * 6):
        draw(f'film-{n:03d}', {**FILM, 'at': min(x, 2), 'ref': 0})
