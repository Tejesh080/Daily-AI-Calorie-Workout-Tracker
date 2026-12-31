"""The 3D things of the app: a glass of water, a running shoe, a digital scale and the four meals, modelled here from nothing and rendered with Blender.

    python3 -m venv b3d && b3d/bin/pip install bpy pillow opencv-python-headless      # Blender as a Python package, about 430 MB; nothing of it goes into the app
    b3d/bin/python scripts/objects_3d.py glass-dark-empty ...  # one picture, or none named for all of them
    b3d/bin/python scripts/objects_3d.py --pack                # the pictures of the app, src/objects/*.webp, and the numbers of src/tumbler.ts and src/views/things.ts

The glass can be rendered for a dark ground and for a light one (the app has only dark rooms since 31 December 2026, and only that set), as a photographer would light it: bright edges on black, dark edges on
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
    m=bpy.data.materials.new('bd'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); g=n.nodes.new('ShaderNodeNewGeometry'); s=n.nodes.new('ShaderNodeSeparateXYZ'); r=n.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=z-h/2; r.inputs['From Max'].default_value=z+h/2; c=n.nodes.new('ShaderNodeValToRGB'); e=n.nodes.new('ShaderNodeEmission'); u=n.nodes.new('ShaderNodeOutputMaterial'); x_=n.nodes.new('ShaderNodeMapRange'); x_.interpolation_type='SMOOTHSTEP'; x_.inputs['From Min'].default_value=-7; x_.inputs['From Max'].default_value=5; x_.inputs['To Min'].default_value=.62*k; x_.inputs['To Max'].default_value=1.08*k; n.links.new(s.outputs['X'],x_.inputs[0]); n.links.new(x_.outputs[0],e.inputs[1])
    n.links.new(g.outputs['Position'],s.inputs[0]); n.links.new(s.outputs['Z'],r.inputs[0]); n.links.new(r.outputs[0],c.inputs[0]); n.links.new(c.outputs[0],e.inputs[0]); n.links.new(e.outputs[0],u.inputs[0])
    el=c.color_ramp.elements
    while len(el)<len(stops): el.new(.5)
    for x,(p,h_) in zip(el,stops): x.position=p; x.color=(*lin(h_),1)
    me.materials.append(m); return o

# ---------- the glass and its water ----------
# a tumbler: heavy base, thin wall, slightly wider at the top
H, RT, RB, WALL, BASE = 10.0, 4.0, 3.3, .24, 1.2
def ro(z): return RB + (RT-RB)*z/H
def ri(z): return 2.66 + .11*z
FACES = 9
def cut(a, z):
    """The outside at an angle: round above, cut flat below. A flat face leans out faster than the wall, so each ends in an arch."""
    f = 2*math.pi/FACES; p = (a - math.pi/2*3 + f/2) % f - f/2; flat = (2.96 + .137*z)/math.cos(p) - .12*math.cos(math.pi*p/f); r = ro(z); k = .05
    h = max(0, min(1, .5 + .5*(r-flat)/k)); return r*(1-h) + flat*h - k*h*(1-h)
def glass():
    seg, rows = 540, []
    rows += [('r', r, z) for r, z in [(0,.05),(1.2,.05),(2.0,.03)]] + [('c', -.10, .10)]
    rows += [('c', 0, z) for z in [.22,.4,.6,.8]] + [('c', 0, 1+.1*k) for k in range(0, 71)] + [('c', 0, z) for z in [8.4,9,9.5,9.75]]
    rows += [('r', *q) for q in arc((ro(H)+ri(H))/2, H-WALL/2, WALL/2, 0, 180, 10)] + [('r', ri(z), z) for z in [9.5,9,8,7,6,5,4,3,2.4]]
    rb = ri(BASE); rows += [('r', *q) for q in arc(rb-.75, BASE+.75, .75, 0, -90, 10)] + [('r', 1, BASE-.03), ('r', 0, BASE-.05)]
    vs, fs = [], []; n = len(rows)
    for i in range(seg):
        a = 2*math.pi*i/seg
        for k, r, z in rows: q = r if k == 'r' else cut(a, z)+r; vs.append((q*math.cos(a), q*math.sin(a), z))
    for i in range(seg):
        j = (i+1) % seg
        for k in range(n-1): fs.append((i*n+k, j*n+k, j*n+k+1, i*n+k+1))
    me = bpy.data.meshes.new('glass'); me.from_pydata(vs, [], fs); me.update(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('glass', me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat('glass', Base_Color=(1,1,1), Roughness=0.0, IOR=1.5, Transmission_Weight=1.0))
    # the foot: brushed steel, with a line of lime where the glass stands in it
    steel = mat('steel', Base_Color=lin('#C4C3BC'), Metallic=.85, Roughness=.42, Emission_Color=lin('#8E8D86'), Emission_Strength=.22)
    lathe('foot', [(0,-.85),(2.85,-.85),(2.96,-.77),(3.03,-.03),(2.98,.02),(2.8,.02),(0,.02)], steel)
    lathe('line', [(2.78,.0),(3.02,.0),(3.05,.05),(3.02,.10),(2.78,.10)], mat('lime', Base_Color=lin('#CDF03A'), Roughness=.35, Emission_Color=lin('#CDF03A'), Emission_Strength=.2))
    return o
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
def ramp(m, stops, a, b, into='Base Color'):
    """Colours a material along the shoe, from heel to toe."""
    n=m.node_tree; co=n.nodes.new('ShaderNodeTexCoord'); s=n.nodes.new('ShaderNodeSeparateXYZ'); r=n.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value=a; r.inputs['From Max'].default_value=b; c=n.nodes.new('ShaderNodeValToRGB'); el=c.color_ramp.elements
    while len(el)<len(stops): el.new(.5)
    for x,(p,h) in zip(el,stops): x.position=p; x.color=(*lin(h),1)
    n.links.new(co.outputs['Object'],s.inputs[0]); n.links.new(s.outputs['X'],r.inputs[0]); n.links.new(r.outputs[0],c.inputs[0]); n.links.new(c.outputs[0],n.nodes['Principled BSDF'].inputs[into]); return m
def ribbon(pts, half, m, thick=.07):
    """A flat band laid on the upper along points (x, u, height over it)."""
    vs=[]
    for k,(x,u,o) in enumerate(pts):
        a,b=pts[max(0,k-1)],pts[min(len(pts)-1,k+1)]; d=out(b[0],b[1],b[2])-out(a[0],a[1],a[2]); s=d.cross(nrm(min(max(x,.05),10.1),u)).normalized()*half; p=out(x,u,o); vs+=[p-s,p+s]
    fs=[(2*k,2*k+1,2*k+3,2*k+2) for k in range(len(pts)-1)]; o=mesh('ribbon',vs,fs,m); q=o.modifiers.new('t','SOLIDIFY'); q.thickness=thick; q.offset=0; b=o.modifiers.new('b','BEVEL'); b.width=.025; b.segments=3; return o
def shoe():
    W='#F1F0EA'; U=mat('u',Base_Color=lin(W),Roughness=.72,Sheen_Weight=.2); O=mat('o',Base_Color=lin('#FBFAF6'),Roughness=.42); F=mat('f',Base_Color=lin('#FAF9F4'),Roughness=.5,Subsurface_Weight=.1); D=mat('d',Base_Color=lin('#C9D4B4'),Roughness=.85); L=mat('l',Base_Color=lin('#E9E8E1'),Roughness=.75); M=mat('m',Base_Color=lin('#8B8D88'),Metallic=1.0,Roughness=.25); G=mat('g',Base_Color=lin('#C6EE2B'),Roughness=.4)
    # the upper is a knit with rows of holes in two panels on its side; u and x are stored so the material knows where it is
    n=72; k=96; vs,fs,at=[],[],[]
    st=stations(150)
    for x in st:
        for j_ in range(k):
            f=j_/k
            if f<=.62: u=f/.62; vs.append(tuple(up(x,u)))
            else: u=1-(f-.62)/.38; vs.append((x,CY(x)+wid(x,1.0,1.7)*.95*(2*u-1),ZT(x)-.25))
            at.append((x,u if f<=.62 else -1,0))
    for i in range(len(st)-1):
        for j_ in range(k): a=i*k+j_; b=i*k+(j_+1)%k; fs.append((a,b,b+k,a+k))
    me=bpy.data.meshes.new('upper'); me.from_pydata(vs,[],fs); me.update(); A=me.attributes.new('at','FLOAT_VECTOR','POINT'); [setattr(A.data[i],'vector',v) for i,v in enumerate(at)]
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    u_=bpy.data.objects.new('upper',me); bpy.context.scene.collection.objects.link(u_); me.materials.append(U)
    t=U.node_tree; N=t.nodes; K=t.links; at_=N.new('ShaderNodeAttribute'); at_.attribute_name='at'; sp=N.new('ShaderNodeSeparateXYZ'); K.new(at_.outputs['Vector'],sp.inputs[0])
    def math_(op,a,b=None,c=None):
        q=N.new('ShaderNodeMath'); q.operation=op
        for i_,v in enumerate((a,b,c)):
            if v is None: continue
            if isinstance(v,(int,float)): q.inputs[i_].default_value=v
            else: K.new(v,q.inputs[i_])
        return q.outputs[0]
    X,Uo=sp.outputs[0],sp.outputs[1]
    Us=math_('MINIMUM',Uo,math_('SUBTRACT',1,Uo))                         # the same on both sides
    row=math_('MULTIPLY',Us,46.0); odd=math_('MULTIPLY',math_('MODULO',math_('FLOOR',row),2),.5); gx=math_('SUBTRACT',math_('FRACT',math_('ADD',math_('MULTIPLY',X,4.2),odd)),.5); gy=math_('SUBTRACT',math_('FRACT',row),.5)
    hole=math_('LESS_THAN',math_('ADD',math_('MULTIPLY',gx,gx),math_('MULTIPLY',math_('MULTIPLY',gy,gy),2.2)),.075)
    def box(a,b,c,d): return math_('MULTIPLY',math_('MULTIPLY',math_('GREATER_THAN',X,a),math_('LESS_THAN',X,b)),math_('MULTIPLY',math_('GREATER_THAN',Us,c),math_('LESS_THAN',Us,d)))
    holes=math_('MULTIPLY',hole,math_('MAXIMUM',box(3.35,5.5,.125,.285),box(6.55,9.15,.15,.44)))
    mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; K.new(holes,mx.inputs[0]); mx.inputs[6].default_value=(*lin(W),1); mx.inputs[7].default_value=(*lin('#6E716B'),1); K.new(mx.outputs[2],N['Principled BSDF'].inputs['Base Color'])
    vo=N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=9; co=N.new('ShaderNodeTexCoord'); K.new(co.outputs['Object'],vo.inputs['Vector']); h_=math_('SUBTRACT',math_('MULTIPLY',vo.outputs['Distance'],.5),math_('MULTIPLY',holes,1.2)); bu=N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.45; bu.inputs['Distance'].default_value=.05; K.new(h_,bu.inputs['Height']); K.new(bu.outputs[0],N['Principled BSDF'].inputs['Normal'])
    # the opening for the foot
    c0,s0,tilt=Vector((1.98,CY(2),5.35)),(1.72,1.02,3.35),math.radians(-13)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=48,radius=1,location=c0); q=bpy.context.object; q.scale=s0; q.rotation_euler=(0,tilt,0); q.data.materials.append(D)
    for p in q.data.polygons: p.use_smooth=True
    b=u_.modifiers.new('cut','BOOLEAN'); b.operation='DIFFERENCE'; b.object=q; b.solver='EXACT'; b.material_mode='TRANSFER'; q.hide_render=True
    # and the padding round its edge
    def inside(x,u):
        d=up(x,u)-c0; x_=d.x*math.cos(tilt)-d.z*math.sin(tilt); z_=d.x*math.sin(tilt)+d.z*math.cos(tilt); return (x_/s0[0])**2+(d.y/s0[1])**2+(z_/s0[2])**2<1
    rim=[]
    for i in range(72):
        a=2*math.pi*i/72; lo,hi=0,1
        for _ in range(26):
            m_=(lo+hi)/2; x=2.0+3.0*m_*math.cos(a); u=.5+.5*m_*math.sin(a)
            if x>.04 and 0<u<1 and inside(x,u): lo=m_
            else: hi=m_
        rim.append(out(2.0+3.0*lo*math.cos(a),.5+.5*lo*math.sin(a),-.03))
    tube(rim,.155,mat('pad',Base_Color=lin('#E6E5DD'),Roughness=.8),True)
    # the sole: outsole in blocks, foam with ribs at the heel, and one band that sweeps from dark to lime along it
    notch=lambda x: max(math.exp(-((x-c)/.07)**2) for c in (1.35,2.6,3.55,5.9,7.0,8.1,9.1))
    arch=lambda x: math.exp(-((x-4.6)/.75)**2)
    split=lambda x: ZB(x)+.27+(.50*math.sin(math.pi*min(1,(x-9.2)/1.0))**.7 if 9.2<x<10.2 else 0)
    out_=ramp(mat('out',Base_Color=(1,1,1),Roughness=.5),[(0,'#C6EE2B'),(.80,'#C6EE2B'),(.83,'#24282B'),(1,'#24282B')],0,10.2)
    loft('out',sole_sec(lambda x: min(ZB(x)+.24*notch(x)+.2*arch(x),split(x)-.02),split,1.035),420,64,out_,sub=0)
    fs_=sole_sec(lambda x: ZB(x)+.14+.16*notch(x)+.12*arch(x),ZT,1.06)
    def foam(x,t):
        X_,Y_,Z_=fs_(x,t); s=abs(math.sin(2*math.pi*t)); lo,hi=ZB(x),ZT(x); f=(Z_-lo)/(hi-lo); rib=max(0,1-((x-1.5)/1.35)**4) if .15<x<2.85 else 0; side=1 if .22<f<.80 else 0
        g=1+.016*math.sin((x*1.0+Z_*.75)*17)*rib*side*math.sin(math.pi*(f-.22)/.58 if side else 0); flare=1+.05*math.exp(-((x-1.0)/1.1)**2)*(1-abs(f-.35)); return (X_,CY(x)+(Y_-CY(x))*g*flare,Z_)
    loft('foam',foam,360,96,F,sub=0)
    B=ramp(mat('band',Base_Color=(1,1,1),Roughness=.3,Coat_Weight=.4),[(0,'#1D2529'),(.30,'#2B353A'),(.50,'#9CC21F'),(.62,'#CDF23C'),(1,'#CDF23C')],0,10.2)
    for sg in (-1,1):
        def bp(a,b_,sg=sg):
            x=.35+9.0*a; top=1.10-.30*math.sin(math.pi*min(1,a*1.15))**2; w=.50*math.sin(math.pi*min(1,.10+a*.93))**.8+.05; f=top-w*b_; z=ZB(x)+(ZT(x)-ZB(x))*f; c=min(1,abs(2*f-1)); y=(wid(x)*1.06+.10)*(1-c**4.2)**(1/4.2) if f<1 else 0
            base=(wid(x)*1.06+.10)*(1+.05*c)*(1-min(.995,c)**4.2)**(1/4.2); up_=wid(x,1.0,1.7)*.95; r=max(base,up_ if f>.9 else 0); r*=1+.085*math.exp(-((x-1.0)/1.5)**2)*(1-abs(f-.35)*.6); return Vector((x,CY(x)+sg*(r+.045+.10*math.exp(-((x-5.0)/1.3)**2)),z))
        vs=[bp(i/90,j_/12) for i in range(91) for j_ in range(13)]; fs=[(i*13+j_,i*13+j_+1,(i+1)*13+j_+1,(i+1)*13+j_) for i in range(90) for j_ in range(12)]
        o=mesh('band',vs,fs,B); q=o.modifiers.new('t','SOLIDIFY'); q.thickness=.05; q.offset=0
    # smooth overlays: the part that carries the laces, the heel and the toe
    for sd in (0,1):
        s=lambda v,sd=sd: v if sd==0 else 1-v
        patch('stay',lambda a,b:(3.35+3.55*a,s(.30+.085*b+.025*a+.02*math.sin(math.pi*a))),O,60,10,.055)
        patch('strut',lambda a,b:(5.55+.95*b-.35*a,s(.03+.30*a)),O,30,10,.045)
        patch('heel',lambda a,b:(.55+1.35*a*(1-.45*b),s(.02+.27*b)),O,40,24,.05)
        patch('foot',lambda a,b:(6.3+3.5*a,s(.015+(.11+.10*a**2)*b)),O,50,8,.045)
        for i in range(5):
            x=3.72+i*.66; p=out(x,s(.345+.022*i/4),.07); nn=nrm(x,s(.345)); bpy.ops.mesh.primitive_torus_add(major_radius=.115,minor_radius=.04,major_segments=40,minor_segments=12,location=p,rotation=(nn if nn.dot(p-Vector((x,CY(x),ZT(x))))>0 else -nn).to_track_quat('Z','Y').to_euler()); bpy.context.object.data.materials.append(M); [setattr(q_,'use_smooth',True) for q_ in bpy.context.object.data.polygons]
    # the tongue comes up out of the opening, padded, with a mark on it
    vs=[]; nx,ny=26,8
    for i in range(nx+1):
        a=i/nx
        if a<.62: x=6.55-3.15*a/.62; c=out(x,.5,.03); nn=nrm(x,.5)
        else: v=(a-.62)/.38; e=out(3.4,.5,.03); c=e+Vector((-.62*v-.10*v*v,0,.95*v-.28*v*v)); 
        hw=.42+.50*a if a<.86 else (.42+.50*a)*math.sqrt(max(.06,1-((a-.86)/.145)**2))
        for j_ in range(ny+1): b_=2*j_/ny-1; vs.append(c+Vector((0,b_*hw,-.30*b_*b_*hw)))
    fs=[(i*(ny+1)+j_,i*(ny+1)+j_+1,(i+1)*(ny+1)+j_+1,(i+1)*(ny+1)+j_) for i in range(nx) for j_ in range(ny)]
    o=mesh('tongue',vs,fs,mat('tongue',Base_Color=lin('#ECEBE4'),Roughness=.8,Sheen_Weight=.2)); q=o.modifiers.new('t','SOLIDIFY'); q.thickness=.30; q.offset=0; q=o.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=3
    e=out(3.4,.5,.03); bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.27,depth=.05,location=e+Vector((-.26,-.05,.66)),rotation=(0,math.radians(37),0)); bpy.context.object.data.materials.append(G)
    # laces: crossed, flat, over the tongue
    for i in range(5):
        x=3.72+i*.66; e_=.345+.022*i/4; ribbon([(x+.0*a,e_+(1-2*e_)*a,.09+.17*math.sin(math.pi*a)) for a in [k_/24 for k_ in range(25)]],.115,L)
        if i<4:
            for sd in (0,1): ribbon([(x+.66*a,(e_+(1-2*e_)*a) if sd==0 else 1-(e_+(1-2*e_)*a),.10+(.24 if sd==0 else .20)*math.sin(math.pi*a)) for a in [k_/24 for k_ in range(25)]],.10,L)
    # the loop at the heel
    a=out(.16,.5,.0); o=tube([a+Vector(v) for v in ((.02,0,-.75),(-.10,0,-.3),(-.26,0,.15),(-.24,0,.62),(.0,0,.78),(.16,0,.5),(.16,0,.02),(.2,0,-.2))],.055,L); o.scale=(1,3.6,1); o.location.y=0
    # in mid-stride: the heel is up
    e=bpy.data.objects.new('stride',None); bpy.context.scene.collection.objects.link(e); e.location=(5.1,0,1.9)
    bpy.context.view_layer.update()
    for o in list(bpy.context.scene.objects):
        if o.type in ('MESH','CURVE') and o.parent is None: o.parent=e; o.matrix_parent_inverse=e.matrix_world.inverted()
    e.rotation_euler=(0,math.radians(24),0)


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
def scale():
    """A digital bathroom scale: dark glass in a frame of steel, two plates for the feet, and a display that src/views/things.ts writes on."""
    S=mat('s',Base_Color=lin('#E3E2DC'),Metallic=1.0,Roughness=.24); G=mat('g',Base_Color=lin('#1C2022'),Roughness=.07,Coat_Weight=1.0,Coat_Roughness=.03); P=mat('p',Base_Color=lin('#CFCEC7'),Metallic=.75,Roughness=.42); D=mat('d',Base_Color=lin('#050706'),Roughness=.12); K=mat('k',Base_Color=lin('#30332F'),Roughness=.8)
    slab('frame',9.2,8.8,.62,1.35,.20,S,z=.42); slab('glass',8.86,8.46,.16,1.2,.07,G,z=.98); slab('shown',5.3,2.15,.02,.42,.008,D,z=1.135).location=(0,2.72,0)
    for sx in (-1,1):
        for sy in (-1,1): disc('foot',.75,.46,K,sx*3.2,sy*3.0,0,.08)
        # a foot: heel and ball in one outline, and five toes
        f=spl([(-1,0),(-.93,.34),(-.75,.52),(-.45,.50),(-.1,.47),(.3,.66),(.65,.80),(.85,.70),(.96,.42),(1,0)]); ys=[-math.cos(math.pi*k/40) for k in range(41)]
        a=[(f(y)*.92+.10*max(0,-y+.1)*-1+.10,y*1.72) for y in ys]+[(-f(y)*.92+.26*math.exp(-((y+.02)/.38)**2)+.10*max(0,-y+.1)*-1+.02,y*1.72) for y in ys[-2:0:-1]]
        vs=[(x*-sx,y,0) for x,y in a]+[(x*-sx,y,.07) for x,y in a]; n=len(a); fs=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        o=mesh('plate',vs,fs,P,smooth=False); g=-sx*.09; o.location=(sx*1.75,-1.55,1.12); o.rotation_euler=(0,0,g); b=o.modifiers.new('b','BEVEL'); b.width=.03; b.segments=3; b.limit_method='ANGLE'
        for x,y,q,l in ((-.52,2.02,.29,.36),(.02,2.12,.21,.27),(.40,1.98,.18,.23),(.70,1.74,.165,.2),(.93,1.42,.15,.18)):
            x*=sx; o=disc('toe',1,.07,P,sx*1.75+x*math.cos(g)-y*math.sin(g),-1.55+x*math.sin(g)+y*math.cos(g),1.12,.03); o.scale=(q,l,1); o.rotation_euler=(0,0,g)

# ---------- the four meals ----------
def rough(m, scale, strength, dist=.06, spots=None):
    """Gives a food its skin: a bumpy surface, and `spots` of a second colour in it (how much of it, the colour)."""
    n=m.node_tree; co=n.nodes.new('ShaderNodeTexCoord'); no=n.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=scale; no.inputs['Detail'].default_value=5; n.links.new(co.outputs['Object'],no.inputs['Vector'])
    bu=n.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=strength; bu.inputs['Distance'].default_value=dist; b=n.nodes['Principled BSDF']; n.links.new(no.outputs[0],bu.inputs['Height']); n.links.new(bu.outputs[0],b.inputs['Normal'])
    if spots:
        s2=n.nodes.new('ShaderNodeTexNoise'); s2.inputs['Scale'].default_value=scale*spots[2]; s2.inputs['Detail'].default_value=3; n.links.new(co.outputs['Object'],s2.inputs['Vector'])
        c=n.nodes.new('ShaderNodeValToRGB'); e=c.color_ramp.elements; e[0].position=spots[0]; e[0].color=b.inputs['Base Color'].default_value; e[1].position=min(1,spots[0]+.16); e[1].color=(*lin(spots[1]),1); n.links.new(s2.outputs[0],c.inputs[0]); n.links.new(c.outputs[0],b.inputs['Base Color'])
    return m
def place(objs, loc=(0,0,0), rot=(0,0,0), k=1):
    e=bpy.data.objects.new('at',None); bpy.context.scene.collection.objects.link(e)
    for o in objs: o.parent=e
    e.location=loc; e.rotation_euler=tuple(math.radians(v) for v in rot); e.scale=(k,k,k); return e
def ball(m, loc, s, rot=(0,0,0), seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2,radius=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=s; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=True
    return o
def cube(m, loc, s, rot, bev=.10):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=s; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); o.data.materials.append(m)
    b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=5
    for p in o.data.polygons: p.use_smooth=True
    return o
def leaf(m, loc, turn, k=.3):
    """A leaf of coriander: three round lobes."""
    vs=[(0,0,0)]+[((.62+.38*abs(math.cos(1.5*a)))*math.cos(a)*k,(.62+.38*abs(math.cos(1.5*a)))*math.sin(a)*k,.05*k*math.sin(3*a)) for a in [2*math.pi*i/48 for i in range(48)]]
    o=mesh('leaf',vs,[(0,i+1,(i+1)%48+1) for i in range(48)],m); o.location=loc; o.rotation_euler=(.25*math.cos(turn),.25*math.sin(turn),turn); s=o.modifiers.new('t','SOLIDIFY'); s.thickness=.035; return o
def katori(m, r=1.15, h=.95):
    """A small steel bowl."""
    return lathe('katori',[(0,.03),(r*.62,.03)]+[(r*(.62+.38*math.sin(a)),h*(1-math.cos(a))) for a in [math.pi/2*i/12 for i in range(1,13)]]+arc(r-.045,h,.05,0,180,8)+[((r-.1)*(.62+.38*math.sin(a)),h*(1-math.cos(a))+.07) for a in [math.pi/2*i/12 for i in range(12,0,-1)]]+[(0,.10)],m)
def fill(m, r, z, dome=.05): return lathe('fill',[(r*i/14, z+dome*(1-(i/14)**2)) for i in range(15)][::-1],m)
def steel_(): return mat('steel',Base_Color=lin('#DCDBD5'),Metallic=1.0,Roughness=.22)
def green(): return mat('green',Base_Color=lin('#5E9E22'),Roughness=.5)
def breakfast():
    """A cup of chai on its saucer, with a line of lime round the cup."""
    C=mat('c',Base_Color=lin('#F6F4EC'),Roughness=.16,Coat_Weight=.6,Coat_Roughness=.05); L=mat('l',Base_Color=lin('#C6EE2B'),Roughness=.3,Coat_Weight=.6)
    lathe('saucer',[(0,.10),(1.5,.10),(1.6,.0),(1.9,.0),(2.0,.12),(3.0,.38),(3.9,.78)]+arc(3.92,.86,.08,-60,130,8)+[(3.0,.56),(2.1,.30),(1.7,.24),(0,.24)],C)
    out_=[(1.30,.26),(1.36,.42)]+[(1.36+1.24*math.sin(a)**.9,.42+3.0*(1-math.cos(a))**.86) for a in [math.pi/2*i/22 for i in range(1,23)]]
    lathe('cup',[(0,.26)]+out_+arc(2.52,3.44,.08,0,180,8)+[(r-.17,z+.10) for r,z in out_[:2:-1]]+[(0,.72)],C)
    band=[(r+.012,z) for r,z in out_ if 1.0<z<1.42]; lathe('line',band+[(r+.03,z) for r,z in band[::-1]]+band[:1],L)
    fill(mat('chai',Base_Color=lin('#B66A30'),Roughness=.62,Specular_IOR_Level=.25),2.38,2.98,.0)
    F=mat('foam',Base_Color=lin('#E2B483'),Roughness=.4)
    import random; q=random.Random(4)
    for _ in range(46): a=q.uniform(0,6.28); r=q.uniform(2.05,2.31); s=q.uniform(.035,.10); ball(F,(r*math.cos(a),r*math.sin(a),2.99),(s,s,s*.6),seg=12)
    tube([(2.35,0,2.95),(2.95,0,3.15),(3.62,0,2.85),(3.72,0,2.15),(3.2,0,1.5),(2.4,0,1.25),(1.9,0,1.2)],.19,C).rotation_euler=(0,0,math.radians(-28))
def lunch():
    """A thali: rice, two rotis, and dal, spinach and raita in their bowls."""
    import random; q=random.Random(7); S=steel_()
    lathe('thali',[(0,.0),(4.3,.0),(4.55,.10),(4.75,.62)]+arc(4.80,.66,.07,-20,170,8)+[(4.62,.62),(4.42,.20),(4.2,.12),(0,.12)],S)
    dal=rough(mat('dal',Base_Color=lin('#F2B21E'),Roughness=.25,Coat_Weight=.4),3,.35,spots=(.62,'#D9780F',.6)); pal=rough(mat('pal',Base_Color=lin('#5B8F1F'),Roughness=.35,Coat_Weight=.3),4,.9,.12); cur=rough(mat('cur',Base_Color=lin('#D9481C'),Roughness=.4,Coat_Weight=.15),3,.4,spots=(.6,'#F08A2C',.7))
    for (x,y),m in (((-2.55,1.75),dal),((.05,2.95),pal),((2.62,1.70),cur)):
        place([katori(S,1.36,1.0),fill(m,1.24,.80,.10)],(x,y,.12))
    R=mat('rice',Base_Color=lin('#FBFAF2'),Roughness=.55,Subsurface_Weight=.25); ball(R,(-1.75,-1.35,.05),(1.62,1.45,.95),seg=48)
    for _ in range(720):
        a=q.uniform(0,6.283); h=q.uniform(0,1)**.8; c=math.sqrt(max(0,1-h*h)); ball(R,(-1.75+1.62*c*math.cos(a),-1.35+1.45*c*math.sin(a),.07+.97*h),(.17,.055,.055),(q.uniform(-.5,.5),q.uniform(-.5,.5),q.uniform(0,3.14)),seg=8)
    T=rough(mat('roti',Base_Color=lin('#E6BC7C'),Roughness=.8),2.2,.6,.10,spots=(.60,'#8A4E1D',1.0))
    for k,(turn,x,y,z) in enumerate(((-8,1.75,-1.2,.16),(26,1.95,-1.55,.42))):
        # folded in half: two half rounds that open a little towards the round edge
        for up_ in (0,1):
            n=60; vs=[(0,0,0)]+[(1.95*math.cos(math.pi*i/n),1.95*math.sin(math.pi*i/n),(.05+.18*math.sin(math.pi*i/n))*up_+.03*math.sin(9*i/n*3)) for i in range(n+1)]
            o=mesh('roti',vs,[(0,i+1,i+2) for i in range(n)],T); s=o.modifiers.new('t','SOLIDIFY'); s.thickness=.09; b=o.modifiers.new('b','BEVEL'); b.width=.04; b.segments=3
            o.location=(x,y,z+.05*up_); o.rotation_euler=(0,0,math.radians(180+turn))
    G=green()
    for x,y,z in ((-2.4,1.9,1.12),(2.75,1.85,1.12),(-1.7,-1.6,1.12)): leaf(G,(x,y,z),q.uniform(0,6),.34)
def samosa(m, k=1.0):
    """A pillow with three corners: wide at the foot, drawn up to a point, puffed in between."""
    vs,fs=[],[]; n,h=96,40
    for j in range(h+1):
        t=j/h; w=(1-t**1.55)**.80 if t<1 else 0; z=2.55*t
        for i in range(n):
            a=2*math.pi*i/n; c=.5+.5*math.cos(3*a); r=(1.18+.72*c**2.2)*w*(1+.10*math.sin(math.pi*t)*(1-c)); foot=.16*math.sin(math.pi*min(1,t*5)/2)
            vs.append((r*(.90+foot*.6)*math.cos(a),r*(.90+foot*.6)*math.sin(a),z))
    for j in range(h):
        for i in range(n): fs.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    fs.append(tuple(range(n))[::-1]); a=mesh('samosa',vs,fs,m,1)
    seam=[]
    for j in range(0,h-2):
        t=j/h; w=(1-t**1.55)**.80; r=1.90*w*.99; seam.append((r,.05*math.sin(j*1.7),2.55*t+.04))
    b=tube(seam,.085,m); return [a,b]
def snacks():
    """Two samosas, and green chutney in a small steel bowl."""
    M=rough(mat('crust',Base_Color=lin('#DE9A3C'),Roughness=.42,Coat_Weight=.25),2.4,.55,.10,spots=(.55,'#A95A17',.75))
    place(samosa(M),(-1.15,.75,0),(0,0,38),1.22); place(samosa(M),(1.75,.35,.0),(4,-6,-20),1.06)
    S=steel_(); C=rough(mat('chutney',Base_Color=lin('#6FA51E'),Roughness=.3,Coat_Weight=.4),5,.7,.08,spots=(.62,'#A9D43A',.8))
    place([katori(S,1.25,.92),fill(C,1.14,.74,.08)],(.45,-2.75,0))
def dinner():
    """Paneer in its gravy, in a copper handi with brass ears."""
    import random; q=random.Random(3)
    U=mat('copper',Base_Color=lin('#D9824F'),Metallic=1.0,Roughness=.24); B=mat('brass',Base_Color=lin('#E2BE62'),Metallic=1.0,Roughness=.24); n=U.node_tree; co=n.nodes.new('ShaderNodeTexCoord'); vo=n.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=2.6; bu=n.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.35; bu.inputs['Distance'].default_value=.10; n.links.new(co.outputs['Object'],vo.inputs['Vector']); n.links.new(vo.outputs['Distance'],bu.inputs['Height']); n.links.new(bu.outputs[0],n.nodes['Principled BSDF'].inputs['Normal'])
    prof=[(1.5,0),(2.3,.22),(3.0,.75),(3.38,1.45),(3.40,2.05),(3.18,2.55),(3.05,2.80)]; f=spl([(i,r) for i,(r,_) in enumerate(prof)]); g=spl([(i,z) for i,(_,z) in enumerate(prof)]); side=[(f(i/8),g(i/8)) for i in range(49)]
    lathe('pot',[(0,0)]+side,U); lathe('in',[(r-.14,z) for r,z in side[20:]],mat('tin',Base_Color=lin('#CFCEC7'),Metallic=1.0,Roughness=.3))
    lathe('rim',[(2.90,2.72),(3.12,2.74),(3.46,2.90)]+arc(3.46,2.98,.08,-60,120,8)+[(3.05,2.96),(2.90,2.90),(2.90,2.72)],B)
    for s in (-1,1): tube([(s*3.30,-.62,2.15),(s*3.75,-.60,2.30),(s*4.05,-.32,2.42),(s*4.10,0,2.44),(s*4.05,.32,2.42),(s*3.75,.60,2.30),(s*3.30,.62,2.15)],.15,B)
    fill(rough(mat('gravy',Base_Color=lin('#E0521A'),Roughness=.45,Specular_IOR_Level=.35,Coat_Weight=.12),2.2,.5,.12,spots=(.56,'#F39A35',.7)),2.98,2.48,.12)
    P=rough(mat('paneer',Base_Color=lin('#FBF3DF'),Roughness=.5,Subsurface_Weight=.2),4,.25,.05,spots=(.68,'#E9A34A',.5))
    for x,y,t in ((-1.35,-.75,.3),(.15,-1.45,1.0),(1.5,-.55,.55),(-.35,.35,.1),(1.05,.95,.9),(-1.55,.95,.65),(-.2,1.8,.35)): cube(P,(x,y,2.72+q.uniform(0,.10)),(.95,.95,.72),(q.uniform(-.16,.16),q.uniform(-.16,.16),t),.13)
    W=mat('cream',Base_Color=lin('#FFF9EC'),Roughness=.3); tube([(2.3*(1-i/30)**.8*math.cos(i*.33+3.6)+.2,2.0*(1-i/30)**.8*math.sin(i*.33+3.6),2.63) for i in range(17)],.055,W)
    G=green()
    for x,y in ((-.7,-.5),(.7,.15),(.55,-1.0),(-.9,1.25),(1.6,.35),(-1.75,.05)): leaf(G,(x,y,3.16),q.uniform(0,6),.36)
MEALS={'breakfast':(breakfast,(.1,0,1.6),9.0,30),'lunch':(lunch,(0,0,.35),10.6,47),'snacks':(snacks,(.15,-.2,.95),8.2,24),'dinner':(dinner,(0,0,1.45),9.2,36)}
def shot_meal(what):
    make,at,size,pitch=MEALS[what]; s=reset(420,420,48 if FAST else 200,pitch=pitch,target=at,size=size,yaw=0,lens=85)
    area((-7,-8,12),at,6,6,1250); area((11,-4,7),at,2.5,8,560); area((1,12,9),at,11,3,1000); world((1,1,1),.42)
    s.cycles.film_transparent_glass=False; make(); shoot(f'{OUT}/{what}.png')

# ---------- the pictures ----------
GW, GH = (240, 300) if FAST else (480, 600)
def glass_view(sm):
    return reset(GW, GH, 48 if FAST else sm, pitch=17, target=(0, 0, 4.55), size=12.7)
LEVEL = {'empty': None, 'half': 5.6, 'full': 9.86}
def shot_glass(ground, what):
    glass_view(150); z = LEVEL[what]
    if ground == 'dark':
        world((.5, .6, .7), .08); area((-9, 1.5, 6), (0, 0, 5), 2.2, 13, 900); area((9, 2.5, 6), (0, 0, 5), 1.2, 13, 520); area((0, -3, 16), (0, 0, 5), 7, 7, 420); area((-5, -12, 9), (0, 0, 5), 1.4, 7, 160)
        stops = [(.12, '#0F6E9A'), (.27, '#2AA5CC'), (.42, '#6AD6EC'), (.56, '#D6F8FD')]
    else:
        world((1, 1, 1), .10); area((-9, 1.5, 6), (0, 0, 5), 1.0, 13, 200); area((9, 2.5, 6), (0, 0, 5), .7, 13, 120); area((0, -3, 16), (0, 0, 5), 7, 7, 260); area((-5, -12, 9), (0, 0, 5), 1.4, 7, 220)
        stops = [(.12, '#2A93BD'), (.27, '#4CBEDC'), (.42, '#8FE3F2'), (.56, '#E4FAFE')]
    glass()
    if z: water(z, (.84, .98, 1)); backdrop(stops, 1.05)
    shoot(f'{OUT}/glass-{ground}-{what}.png')
SCALE_VIEW = dict(pitch=52, target=(0, 0, .5), size=11.0, yaw=-14, lens=85)
def shot_thing(what, shadow):
    if what == 'shoe':
        s = reset(560, 470, 64 if FAST else 160, pitch=13, target=(5.0, 0, 2.55), size=9.6, yaw=16, lens=85); at = (5, 0, 2)
        area((1, -12, 11), at, 6, 6, 1250); area((14, -5, 6), at, 2.5, 8, 520); area((-5, 7, 9), at, 7, 3, 900); area((4, -8, -5), at, 8, 2, 130)
        world((1, 1, 1), .34)
    else:
        s = reset(560, 470, 64 if FAST else 160, **SCALE_VIEW); at = (0, 0, 1)
        area((-8, -8, 12), at, 6, 6, 1300); area((10, -5, 8), at, 2, 8, 600); area((1, 13, 9), at, 11, 3, 1100)
        world((1, 1, 1), .5)
    s.cycles.film_transparent_glass = False
    if shadow:
        bpy.ops.mesh.primitive_plane_add(size=80); bpy.context.object.is_shadow_catcher = True
    shoe() if what == 'shoe' else scale()
    shoot(f'{OUT}/{what}{"-shadow" if shadow else ""}.png')

def smooth(im):
    """Takes the grain out that see-through glass keeps, colour and transparency alike, and leaves its edges."""
    import cv2, numpy as np
    a = np.asarray(im).astype(np.float32); k = a[..., 3:] / 255; p = np.concatenate([a[..., :3] * k, a[..., 3:]], 2).astype(np.uint8)
    c = cv2.fastNlMeansDenoising(p[..., 3], None, 9, 5, 15); rgb = cv2.fastNlMeansDenoisingColored(p[..., :3], None, 5, 5, 5, 15)
    q = np.maximum(c, rgb.max(2)).astype(np.float32); q[q < 4] = 0; out = np.zeros_like(a); m = q > 0; out[..., 3] = q; out[..., :3][m] = np.clip(rgb.astype(np.float32)[m] * 255 / q[m][:, None], 0, 255)
    from PIL import Image
    return Image.fromarray(out.astype(np.uint8), 'RGBA')
def pack_meals():
    """Each meal cut out and as large as fits in one box, 216 by 192: three times what a row of Today shows."""
    from PIL import Image
    for w in MEALS:
        im = Image.open(f'{OUT}/{w}.png').convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()); k = min(216/im.width, 192/im.height); im = im.resize((round(im.width*k), round(im.height*k)), Image.LANCZOS)
        box = Image.new('RGBA', (216, 192)); box.paste(im, ((216-im.width)//2, (192-im.height)//2)); box.save(f'src/objects/{w}.webp', quality=86, alpha_quality=92, method=6); print(w, im.size)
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
    pack_meals()
    s = reset(560, 470, 8, **SCALE_VIEW); bpy.context.view_layer.update(); cam = s.camera
    for w, wide in (('shoe', 460), ('scale', 320)):
        sh = Image.open(f'{OUT}/{w}.png').convert('RGBA'); W, H = sh.size; box = sh.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); room = (4, 4)
        if w == 'scale':
            # only the shadow right under it: further out it would show the edge of the picture as a box
            b = Image.open(f'{OUT}/{w}-shadow.png').convert('RGBA'); near = Image.new('L', (W, H), 0); near.paste(255, (box[0]+44, (box[1]+box[3])//2, box[2]-44, box[3]-10)); near = near.filter(ImageFilter.GaussianBlur(13))
            a = sh; sh = Image.new('RGBA', (W, H), (10, 11, 9, 0)); sh.putalpha(ImageChops.multiply(b.getchannel('A'), near)); sh.alpha_composite(a); room = (6, 18)
        c = (max(0, box[0]-room[0]), max(0, box[1]-4), min(W, box[2]+room[0]), min(H, box[3]+room[1])); k = wide/(c[2]-c[0]); size = (wide, round((c[3]-c[1])*k))
        sh.crop(c).resize(size, Image.LANCZOS).save(f'src/objects/{w}.webp', quality=88, alpha_quality=92, method=6); print(w, size)
        if w == 'scale':
            q = [((x*W-c[0])*k, (y*H-c[1])*k) for x, y in (at(0, 2.72, 1.16), at(1, 2.72, 1.16), at(0, 1.72, 1.16))]
            print('display: matrix(%s)' % ', '.join(f'{v:.2f}' for v in (q[1][0]-q[0][0], q[1][1]-q[0][1], q[2][0]-q[0][0], q[2][1]-q[0][1], q[0][0], q[0][1])))

if __name__ == '__main__':
    OUT = os.path.abspath(OUT); os.makedirs(OUT, exist_ok=True); names = sys.argv[1:]
    if names == ['--pack']: pack(); sys.exit()
    if names == ['--pack', 'meals']: pack_meals(); sys.exit()
    for n in names or [f'glass-{g}-{w}' for g in ('dark', 'light') for w in LEVEL] + ['shoe', 'scale', 'scale-shadow', *MEALS]:
        k = n.split('-')
        shot_glass(k[1], k[2]) if k[0] == 'glass' else shot_meal(n) if n in MEALS else shot_thing(k[0], len(k) > 1)
