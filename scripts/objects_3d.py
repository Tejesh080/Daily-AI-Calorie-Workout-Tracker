"""The 3D things of the app: a glass of water, a running shoe and a bathroom scale, modelled here from nothing and rendered with Blender.

    python3 -m venv b3d && b3d/bin/pip install bpy pillow opencv-python-headless      # Blender as a Python package, about 430 MB; nothing of it goes into the app
    b3d/bin/python scripts/objects_3d.py glass-dark-empty ...  # one picture, or none named for all of them
    b3d/bin/python scripts/objects_3d.py --pack                # the pictures of the app, src/objects/*.webp, and the numbers of src/tumbler.ts

The glass is rendered twice, for a dark ground and for a light one, as a photographer would light it: bright edges on black, dark edges on
white. Each has three pictures: empty, full to the brim, and half full, from which the app takes the surface of the water. src/tumbler.ts
puts them together at any level, so the water can rise and swing.
"""
import math, os, sys
import bpy
import bmesh  # only there once bpy is
from mathutils import Vector

OUT = os.environ.get('OUT', 'objects3d')
FAST = os.environ.get('FAST')

# ---------- the studio ----------
def reset(w, h, samples=160, pitch=16, target=(0,0,5), size=13.0, yaw=0, lens=90):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples
    s.cycles.use_denoising = True; s.cycles.max_bounces = 24; s.cycles.transmission_bounces = 24; s.cycles.transparent_max_bounces = 24; s.cycles.glossy_bounces = 12
    s.cycles.caustics_refractive = True; s.cycles.caustics_reflective = True; s.cycles.blur_glossy = .5; s.cycles.sample_clamp_indirect = 6
    s.render.film_transparent = True; s.cycles.film_transparent_glass = True
    s.render.threads_mode='FIXED'; s.render.threads=2; s.render.resolution_x, s.render.resolution_y = w, h; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'
    s.view_settings.view_transform = 'Khronos PBR Neutral'; s.view_settings.look = 'None'
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); s.camera = o
    cam.type = 'PERSP'; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; cam.lens = lens
    d = size * lens / 24; p, y = math.radians(pitch), math.radians(yaw); t = Vector(target)
    o.location = t + Vector((math.sin(y)*math.cos(p), -math.cos(y)*math.cos(p), math.sin(p))) * d
    o.rotation_euler = (t - o.location).to_track_quat('-Z', 'Y').to_euler()
    return s
def world(c, k):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; b = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value = (*c, 1); b.inputs[1].default_value = k
    out = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(b.outputs[0], out.inputs[0])
def lin(h):
    v = [int(h[i:i+2], 16)/255 for i in (1,3,5)]; return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in v)
def area(loc, at, sx, sy, power, col=(1,1,1), cam=False, spread=180):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy, l.color = sx, sy, power, col; l.spread = math.radians(spread)
    o = bpy.data.objects.new('a', l); bpy.context.scene.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera = cam; return o
def mat(name, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for a, v in k.items(): b.inputs[a.replace('_', ' ')].default_value = v if not isinstance(v, tuple) or len(v) == 4 else (*v, 1)
    return m
def lathe(name, pts, m, seg=192, smooth=True):
    vs, fs = [], []; n = len(pts)
    for i in range(seg):
        a = 2*math.pi*i/seg
        for r, z in pts: vs.append((r*math.cos(a), r*math.sin(a), z))
    for i in range(seg):
        j = (i+1) % seg
        for k in range(n-1): fs.append((i*n+k, j*n+k, j*n+k+1, i*n+k+1))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(m); return o
def arc(cx, cz, r, a0, a1, n=8): return [(cx + r*math.cos(math.radians(a0+(a1-a0)*i/n)), cz + r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def shoot(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
def backdrop(stops, k, y=14, z=4.6, w=60, h=26):
    """A soft panel behind the glass that only the water and the glass see: light above, deep below."""
    me=bpy.data.meshes.new('bd'); me.from_pydata([(-w/2,y,z-h/2),(w/2,y,z-h/2),(w/2,y,z+h/2),(-w/2,y,z+h/2)],[],[(0,1,2,3)]); o=bpy.data.objects.new('bd',me); bpy.context.scene.collection.objects.link(o); o.visible_camera=False; o.visible_diffuse=False; o.visible_shadow=False
    m=bpy.data.materials.new('bd'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); g=n.nodes.new('ShaderNodeNewGeometry'); s=n.nodes.new('ShaderNodeSeparateXYZ'); r=n.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=z-h/2; r.inputs['From Max'].default_value=z+h/2; c=n.nodes.new('ShaderNodeValToRGB'); e=n.nodes.new('ShaderNodeEmission'); u=n.nodes.new('ShaderNodeOutputMaterial'); e.inputs[1].default_value=k
    n.links.new(g.outputs['Position'],s.inputs[0]); n.links.new(s.outputs['Z'],r.inputs[0]); n.links.new(r.outputs[0],c.inputs[0]); n.links.new(c.outputs[0],e.inputs[0]); n.links.new(e.outputs[0],u.inputs[0])
    el=c.color_ramp.elements
    while len(el)<len(stops): el.new(.5)
    for x,(p,h_) in zip(el,stops): x.position=p; x.color=(*lin(h_),1)
    me.materials.append(m); return o

# ---------- the glass and its water ----------
# a tumbler: heavy base, thin wall, slightly wider at the top
H, RT, RB, WALL, BASE = 10.0, 3.55, 2.85, .2, 1.15
def ro(z): return RB + (RT-RB)*z/H
def ri(z): return ro(z) - WALL
def glass():
    p = [(0,.16),(1.7,.13),(2.15,.04)]
    p += arc(ro(0)-.42,.42,.42,-90,-4,10); p += [(ro(z),z) for z in [1,2,3,4,5,6,7,8,9]]
    p += arc((ro(H)+ri(H))/2, H-WALL/2, WALL/2, 0, 180, 10); p += [(ri(z),z) for z in [9,8,7,6,5,4,3,2.4]]
    rb = ri(BASE); p += arc(rb-.75, BASE+.75, .75, 0, -90, 10); p += [(1,BASE-.03),(0,BASE-.05)]
    m = mat('glass', Base_Color=(1,1,1), Roughness=0.0, IOR=1.5, Transmission_Weight=1.0); return lathe('glass', p, m)
def water(z, tint):
    e = .015; rb = ri(BASE)+e; m = mat('water', Base_Color=tint, Roughness=0.0, IOR=1.33, Transmission_Weight=1.0)
    p = [(0,BASE-.05-e),(1,BASE-.03-e)] + arc(rb-.75, BASE+.75-e, .75, -90, 0, 10); k = 2.0
    while k < z-.2: p.append((ri(k)+e,k)); k += .5
    r = ri(z)+e; p += [(r,z+.1),(r-.05,z+.05),(r-.14,z+.012),(r-.3,z)] + [(r*(1-i/6),z) for i in range(1,7)]
    return lathe('water', p, m)

# ---------- the shoe ----------
def spl(pts):
    xs=[p[0] for p in pts]; ys=[p[1] for p in pts]; n=len(xs); d=[(ys[i+1]-ys[i])/(xs[i+1]-xs[i]) for i in range(n-1)]
    m=[d[0]]+[0 if d[i-1]*d[i]<=0 else 2*d[i-1]*d[i]/(d[i-1]+d[i]) for i in range(1,n-1)]+[d[-1]]
    def f(x):
        x=min(max(x,xs[0]),xs[-1]); i=max(0,min(n-2,next((k for k in range(n-1) if x<=xs[k+1]),n-2))); h=xs[i+1]-xs[i]; t=(x-xs[i])/h
        return (2*t**3-3*t*t+1)*ys[i]+(t**3-2*t*t+t)*h*m[i]+(-2*t**3+3*t*t)*ys[i+1]+(t**3-t*t)*h*m[i+1]
    return f
HW=spl([(0,1.2),(1,1.5),(3.5,1.36),(5.2,1.55),(7,1.95),(8.4,1.8),(9.4,1.45),(10.2,1.1)])   # half width before the ends are rounded
CY=spl([(0,0),(4,.05),(7,.0),(10.2,-.38)])
X0,X1=0.0,10.2
def wid(x,p0=1.25,p1=1.9):
    e=1.0
    if x<X0+p0: e*=max(0,1-((X0+p0-x)/p0)**2.3)**(1/2.3)
    if x>X1-p1: e*=max(0,1-((x-(X1-p1))/p1)**2.1)**(1/2.1)
    return HW(x)*e
ZB=spl([(0,.42),(1.2,.05),(2.5,0),(6.4,0),(8,.2),(9.2,.62),(10.2,1.15)])
ZT=spl([(0,2.0),(2,1.8),(4.5,1.5),(7,1.36),(9,1.62),(10.2,1.98)])
def stations(n): return [X0+(X1-X0)*(1-math.cos(math.pi*i/n))/2 for i in range(n+1)]
def mesh(name,vs,fs,m,sub=0,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); me.update(); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=smooth
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); me.materials.append(m)
    if sub: s=o.modifiers.new('s','SUBSURF'); s.levels=s.render_levels=sub
    return o
def loft(name,sec,n,k,m,closed=True,sub=1):
    vs,fs=[],[]
    for x in stations(n):
        for j in range(k): vs.append(sec(x,j/(k if closed else k-1)))
    for i in range(n):
        for j in range(k if closed else k-1):
            a=i*k+j; b=i*k+(j+1)%k; fs.append((a,b,b+k,a+k))
    return mesh(name,vs,fs,m,sub)
def sup(a,p): c,s=math.cos(a),math.sin(a); return math.copysign(abs(c)**(2/p),c),math.copysign(abs(s)**(2/p),s)
def sole_sec(z0,z1,grow,p=4.2):
    def f(x,t):
        c,s=sup(2*math.pi*t,p); lo,hi=z0(x),z1(x); mid,half=(lo+hi)/2,(hi-lo)/2; w=wid(x)*grow+.10*min(1,wid(x)/.6)
        w*=1+.05*(1-abs(s))   # a little bulge half way up
        return (x+(.10 if x>5 else -.10)*(1-abs(c))*0, CY(x)+c*w, mid+s*half)
    return f
HT=spl([(0,2.45),(.5,2.62),(1.6,2.42),(2.9,2.62),(3.9,2.92),(5,2.45),(6.6,1.62),(8.2,1.22),(9.3,.95),(10.2,.55)])
def up(x,u,off=0):
    """A point of the upper: u from 0 (outer side) over the top to 1 (inner side)."""
    c,s=sup(math.pi*u,2.35); w=wid(x,1.0,1.7)*.95; e=1.0
    if x>X1-1.5: e=max(0,1-((x-(X1-1.5))/1.5)**2.2)**(1/2.2)
    if x<.55: e=max(0,1-((.55-x)/.55)**2.6)**(1/2.6)*.25+.75
    lean=(1-.30*max(0,s)**1.4) if x<4.6 else 1-.12*max(0,s)
    return Vector((x+(.22*max(0,s) if x<1 else 0), CY(x)-c*w*lean, ZT(x)-.25+(HT(x)+.25)*e*max(0,s)))
def nrm(x,u):
    a=up(min(x+.02,X1),u)-up(max(x-.02,X0),u); b=up(x,min(u+.004,1))-up(x,max(u-.004,0)); n=a.cross(b)
    if n.length<1e-9: return Vector((0,0,1))
    n.normalize(); return n if n.z>=0 or n.dot(Vector((0,up(x,u).y-CY(x),0)))>0 else -n
def out(x,u,o):
    n=nrm(x,u); p=up(x,u); c=Vector((x,CY(x),ZT(x)));  n=n if n.dot(p-c)>0 else -n; return p+n*o
def patch(name,f,m,nx=40,nu=16,thick=.07):
    vs=[out(*f(i/nx,j/nu),.015) for i in range(nx+1) for j in range(nu+1)]; fs=[(i*(nu+1)+j,i*(nu+1)+j+1,(i+1)*(nu+1)+j+1,(i+1)*(nu+1)+j) for i in range(nx) for j in range(nu)]
    o=mesh(name,vs,fs,m); s=o.modifiers.new('t','SOLIDIFY'); s.thickness=thick; s.offset=1 if o.data.polygons[len(fs)//2].normal.dot(out(*f(.5,.5),1)-up(*f(.5,.5)))>0 else -1; b=o.modifiers.new('b','BEVEL'); b.width=.03; b.segments=3; return o
def tube(pts,r,m,cyc=False):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=6; s=cu.splines.new('NURBS'); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q,1)
    s.use_endpoint_u=not cyc; s.use_cyclic_u=cyc; s.order_u=4; cu.use_fill_caps=True; o=bpy.data.objects.new('c',cu); bpy.context.scene.collection.objects.link(o); cu.materials.append(m); return o
def shoe(cols):
    U=mat('u',Base_Color=lin(cols['upper']),Roughness=.62,Sheen_Weight=.25); F=mat('f',Base_Color=lin(cols['foam']),Roughness=.45,Subsurface_Weight=.15); O=mat('o',Base_Color=lin(cols['out']),Roughness=.5)
    D=mat('d',Base_Color=lin(cols['dark']),Roughness=.75); L=mat('l',Base_Color=lin(cols['lace']),Roughness=.6); A=mat('a',Base_Color=lin(cols['mark']),Roughness=.35)
    # fine knit on the upper
    n=U.node_tree; t=n.nodes.new('ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value=7.5; b=n.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.16; b.inputs['Distance'].default_value=.05; co=n.nodes.new('ShaderNodeTexCoord'); n.links.new(co.outputs['Object'],t.inputs['Vector']); n.links.new(t.outputs['Distance'],b.inputs['Height']); n.links.new(b.outputs[0],n.nodes['Principled BSDF'].inputs['Normal'])
    split=lambda x: ZB(x)+.30
    loft('foam',sole_sec(lambda x: ZB(x)+.16,ZT,1.06),64,48,F); loft('out',sole_sec(ZB,split,1.03),64,48,O)
    u=loft('upper',lambda x,t: (tuple(up(x,t/.62)) if t<=.62 else (x,CY(x)+wid(x,1.0,1.7)*.95*(1-2*(t-.62)/.38)*1.0,ZT(x)-.25)),72,64,U,sub=1)
    # the opening for the foot: a rounded shape taken out of the upper, lined in the dark colour
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=48,radius=1,location=(1.98,CY(2),5.35)); k=bpy.context.object; k.scale=(1.72,1.02,3.35); k.rotation_euler=(0,math.radians(-13),0); k.data.materials.append(D)
    for p in k.data.polygons: p.use_smooth=True
    q=u.modifiers.new('cut','BOOLEAN'); q.operation='DIFFERENCE'; q.object=k; q.solver='EXACT'; q.material_mode='TRANSFER'; k.hide_render=True; bv=u.modifiers.new('bv','BEVEL'); bv.width=.10; bv.segments=4; bv.limit_method='ANGLE'; bv.angle_limit=math.radians(40)
    # tongue and laces
    patch('tongue',lambda a,b:(3.75+2.75*a,.5+(b-.5)*(.30-.06*a)),D,thick=.05)
    for i in range(5):
        x=4.0+i*.56; h=.185-.008*i; pts=[out(x+.10*(1-abs(2*j/10-1)),.5-h+2*h*j/10,.03+.13*(1-abs(2*j/10-1)**3)) for j in range(11)]; tube(pts,.115,L)
    # one line that runs from the laces down to the sole and up to the heel, and a pull tab
    for side in (0,1):
        pts=[]
        for j in range(61):
            a=j/60; v=.285-.215*math.sin(math.pi*a**.92); pts.append(out(.28+5.6*a,v if side==0 else 1-v,.02))
        tube(pts,.085,A)
    pts=[out(.20,.5,.02)+Vector((-.02,0,-.55)),out(.20,.5,.05)+Vector((-.22,0,.05)),out(.25,.5,.05)+Vector((-.10,0,.42)),out(.4,.5,0)+Vector((.10,0,.05))]
    o=tube([Vector(q) for q in pts],.10,A); o.scale=(1,2.6,1)
    # a groove round the foam
    pts=[]
    n=160
    for j in range(n):
        t=2*math.pi*j/n; x=(X0+X1)/2+(X1-X0)/2*math.cos(t)*.999; sg=1 if math.sin(t)>=0 else -1; w=wid(x)*1.06*1.05+.10*min(1,wid(x)/.6); z=ZB(x)+.30+(ZT(x)-ZB(x)-.3)*.42; pts.append((x,CY(x)+sg*w,z))
    tube(pts,.05,mat('g',Base_Color=lin(cols['groove']),Roughness=.6),True)

# ---------- the scale ----------
def slab(name,w,d,h,r,bev,m,z=0,seg=20):
    v=[]
    for cx,cy,a0 in ((w/2-r,d/2-r,0),(-w/2+r,d/2-r,90),(-w/2+r,-d/2+r,180),(w/2-r,-d/2+r,270)):
        for i in range(seg+1): a=math.radians(a0+90*i/seg); v.append((cx+r*math.cos(a),cy+r*math.sin(a)))
    n=len(v); vs=[(x,y,z) for x,y in v]+[(x,y,z+h) for x,y in v]; fs=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); me.update(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); me.materials.append(m)
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=8; b.limit_method='ANGLE'; b.angle_limit=math.radians(50)
    for p in me.polygons: p.use_smooth=True
    w_=o.modifiers.new('w','WEIGHTED_NORMAL'); return o
def disc(name,r,h,m,x=0,y=0,z=0,bev=.05):
    bpy.ops.mesh.primitive_cylinder_add(vertices=160,radius=r,depth=h,location=(x,y,z+h/2)); o=bpy.context.object; o.data.materials.append(m)
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=5; b.limit_method='ANGLE'
    for p in o.data.polygons: p.use_smooth=True
    o.modifiers.new('w','WEIGHTED_NORMAL'); return o
def scale(cols,needle=28):
    B=mat('b',Base_Color=lin(cols['body']),Roughness=.32,Coat_Weight=.5,Coat_Roughness=.08); T=mat('t',Base_Color=lin(cols['top']),Roughness=.5); D=mat('d',Base_Color=lin(cols['dial']),Roughness=.35); K=mat('k',Base_Color=lin(cols['tick']),Roughness=.4,Emission_Color=lin(cols['tick']),Emission_Strength=.25); N=mat('n',Base_Color=lin(cols['needle']),Roughness=.3,Emission_Color=lin(cols['needle']),Emission_Strength=.5); R=mat('r',Base_Color=lin(cols['ring']),Roughness=.18,Metallic=1.0)
    slab('base',8.6,8.6,1.15,2.1,.42,B,z=.25); slab('foot',7.6,7.6,.3,1.8,.05,mat('f',Base_Color=lin('#2A2B27'),Roughness=.8))
    slab('mat',7.3,7.3,.07,1.6,.03,T,z=1.38)
    for i in range(7): slab('rib',5.6,.11,.06,.05,.02,B,z=1.44).location=(0,-2.9+i*.42,0)
    x,y=0,1.45; disc('ring',1.98,.30,R,x,y,1.36,.10); disc('dial',1.76,.06,D,x,y,1.63,.01)
    for i in range(25):
        a=math.radians(210-10*i); big=i%4==0; r0=1.62-(.34 if big else .20); bpy.ops.mesh.primitive_cube_add(size=1,location=(x+math.cos(a)*(r0+1.62)/2,y+math.sin(a)*(r0+1.62)/2,1.70)); o=bpy.context.object; o.scale=(1.62-r0,.085 if big else .05,.02); o.rotation_euler=(0,0,a); o.data.materials.append(K)
    a=math.radians(90-needle); L=1.36; me=bpy.data.meshes.new('n'); p=Vector((math.cos(a),math.sin(a),0)); q=Vector((-p.y,p.x,0)); c=Vector((x,y,1.74)); me.from_pydata([c-p*.42+q*.10,c-p*.42-q*.10,c+p*L-q*.035,c+p*L+q*.035],[],[(0,1,2,3)]); o=bpy.data.objects.new('n',me); bpy.context.scene.collection.objects.link(o); me.materials.append(N); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.07; disc('hub',.22,.14,N,x,y,1.72,.04)

# ---------- the pictures ----------
GW, GH = (204, 300) if FAST else (408, 600)
def glass_view(sm):
    return reset(GW, GH, 48 if FAST else sm, pitch=17, target=(0, 0, 4.86), size=11.9)
LEVEL = {'empty': None, 'half': 5.6, 'full': 9.86}
def shot_glass(ground, what):
    glass_view(150); z = LEVEL[what]
    if ground == 'dark':
        world((.5, .6, .7), .08); area((-9, 1.5, 6), (0, 0, 5), 2.2, 13, 900); area((9, 2.5, 6), (0, 0, 5), 1.2, 13, 520); area((0, -3, 16), (0, 0, 5), 7, 7, 420); area((-5, -12, 9), (0, 0, 5), 1.4, 7, 160)
        stops = [(.13, '#1289A6'), (.29, '#27B7D1'), (.43, '#6FDFEE'), (.56, '#D2F9FD')]
    else:
        world((1, 1, 1), .10); area((-9, 1.5, 6), (0, 0, 5), 1.0, 13, 200); area((9, 2.5, 6), (0, 0, 5), .7, 13, 120); area((0, -3, 16), (0, 0, 5), 7, 7, 260); area((-5, -12, 9), (0, 0, 5), 1.4, 7, 220)
        stops = [(.13, '#2FA9C4'), (.29, '#4FCADF'), (.43, '#93E8F3'), (.56, '#E2FBFE')]
    glass()
    if z: water(z, (.84, .98, 1)); backdrop(stops, 1.05)
    shoot(f'{OUT}/glass-{ground}-{what}.png')
def shot_thing(what, shadow):
    if what == 'shoe':
        s = reset(480, 372, 48 if FAST else 128, pitch=19, target=(5.1, 0, 1.75), size=8.7, yaw=24, lens=85); at = (5, 0, 2)
        area((2, -11, 11), at, 7, 7, 1500); area((14, -3, 7), at, 3, 7, 500); area((-4, 8, 9), at, 8, 4, 700)
    else:
        s = reset(480, 372, 48 if FAST else 128, pitch=40, target=(0, -.1, .55), size=9.5, yaw=-24, lens=85); at = (0, 0, 1)
        area((-7, -9, 12), at, 7, 7, 1500); area((10, -4, 8), at, 3, 7, 500); area((2, 10, 10), at, 8, 4, 800)
    world((1, 1, 1), .45); s.cycles.film_transparent_glass = False
    if shadow:
        bpy.ops.mesh.primitive_plane_add(size=80); bpy.context.object.is_shadow_catcher = True
    if what == 'shoe': shoe(dict(upper='#CDF03A', foam='#F7F5EE', out='#23241F', dark='#23251F', lace='#F7F5EE', mark='#F7F5EE', groove='#D9D6CB'))
    else: scale(dict(body='#F6F4EC', top='#E4E1D6', dial='#1B1C19', tick='#F6F4EC', needle='#D4FF3A', ring='#CFCDC4'))
    shoot(f'{OUT}/{what}{"-shadow" if shadow else ""}.png')

def smooth(im):
    """Takes the grain out that see-through glass keeps, colour and transparency alike, and leaves its edges."""
    import cv2, numpy as np
    a = np.asarray(im).astype(np.float32); k = a[..., 3:] / 255; p = np.concatenate([a[..., :3] * k, a[..., 3:]], 2).astype(np.uint8)
    c = cv2.fastNlMeansDenoising(p[..., 3], None, 9, 5, 15); rgb = cv2.fastNlMeansDenoisingColored(p[..., :3], None, 5, 5, 5, 15)
    q = np.maximum(c, rgb.max(2)).astype(np.float32); q[q < 4] = 0; out = np.zeros_like(a); m = q > 0; out[..., 3] = q; out[..., :3][m] = np.clip(rgb.astype(np.float32)[m] * 255 / q[m][:, None], 0, 255)
    from PIL import Image
    return Image.fromarray(out.astype(np.uint8), 'RGBA')
def pack():
    """Writes the pictures of the app and prints where the water stands in them (VIEW in src/tumbler.ts)."""
    from bpy_extras.object_utils import world_to_camera_view as see
    from PIL import Image, ImageChops, ImageFilter
    s = glass_view(8); bpy.context.view_layer.update(); cam = s.camera
    def at(x, y, z): p = see(s, cam, Vector((x, y, z))); return p.x, 1 - p.y
    for z in (1.6, 3, 4.5, LEVEL['half'], 7, 8.5, 9.6):
        r = ri(z); a = [at(r*math.cos(t*math.pi/180), r*math.sin(t*math.pi/180), z) for t in range(360)]; xs, ys = [p[0] for p in a], [p[1] for p in a]
        print(f"[{z}, {(min(ys)+max(ys))/2:.4f}, {(max(xs)-min(xs))/2:.4f}, {(max(ys)-min(ys))/2:.4f}],")
    os.makedirs('src/objects', exist_ok=True)
    for g in ('dark', 'light'):
        for w in LEVEL: smooth(Image.open(f'{OUT}/glass-{g}-{w}.png').convert('RGBA')).save(f'src/objects/glass-{g}-{w}.webp', quality=82, alpha_quality=88, method=6)
    for w in ('shoe', 'scale'):
        a, b = (Image.open(f'{OUT}/{w}{k}.png').convert('RGBA') for k in ('', '-shadow'))
        # only the shadow right under it: further out it would show the edge of the picture as a box
        W, H = a.size; box = a.getchannel('A').getbbox(); near = Image.new('L', (W, H), 0); near.paste(255, (box[0]+44, (box[1]+box[3])//2, box[2]-44, box[3]-14)); near = near.filter(ImageFilter.GaussianBlur(13))
        sh = Image.new('RGBA', (W, H), (10, 11, 9, 0)); sh.putalpha(ImageChops.multiply(b.getchannel('A'), near)); sh.alpha_composite(a)
        sh.crop((max(0, box[0]-10), max(0, box[1]-6), min(W, box[2]+10), min(H, box[3]+16))).resize((240, round(240*(min(H, box[3]+16)-max(0, box[1]-6))/(min(W, box[2]+10)-max(0, box[0]-10)))), Image.LANCZOS).save(f'src/objects/{w}.webp', quality=86, alpha_quality=90, method=6)

if __name__ == '__main__':
    OUT = os.path.abspath(OUT); os.makedirs(OUT, exist_ok=True); names = sys.argv[1:]
    if names == ['--pack']: pack(); sys.exit()
    for n in names or [f'glass-{g}-{w}' for g in ('dark', 'light') for w in LEVEL] + ['shoe', 'shoe-shadow', 'scale', 'scale-shadow']:
        k = n.split('-')
        shot_glass(k[1], k[2]) if k[0] == 'glass' else shot_thing(k[0], len(k) > 1)
