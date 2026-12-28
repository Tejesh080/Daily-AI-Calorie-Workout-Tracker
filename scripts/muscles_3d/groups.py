"""The ten muscle groups of "Muscles this week" on Train, each on its part of the body, as a short strip of pictures: the body turns a
little towards you while the muscle tenses and goes from grey to lime. The last picture is the one that stays.
python groups.py GROUP [frames] [size] [samples]   ->  OUT/GROUP-<frame>.png
python groups.py --pack                            ->  src/objects/muscle-GROUP.webp, the pictures side by side
The body is ours to use: MakeHuman's base mesh, CC0 (README.md). Outlines are in decimetres on the front ('f') or the back ('b'), and as an
angle from the front and a part of the length round the upper arm ('a'), the thigh ('t') and the lower leg ('c')."""
import sys,os,math
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
FRAMES,SIZE_PX,TURN=10,224,20
GROUPS=['chest','back','shoulders','biceps','triceps','thighs','hamstrings','hips','calves','core']
OUT=os.environ.get('OUT','/tmp/muscles'); os.makedirs(OUT,exist_ok=True)
def pack():
    from PIL import Image
    for g in GROUPS:
        if not os.path.exists(f'{OUT}/{g}-{FRAMES-1}.png'): continue
        q=Image.new('RGBA',(SIZE_PX*FRAMES,SIZE_PX))
        for i in range(FRAMES): q.paste(Image.open(f'{OUT}/{g}-{i}.png').convert('RGBA').resize((SIZE_PX,SIZE_PX),Image.LANCZOS),(i*SIZE_PX,0))
        to=os.environ.get('TO',os.path.join(HERE,'..','..','src','objects')); q.save(f'{to}/muscle-{g}.webp',quality=64,alpha_quality=70,method=6); print(g,os.path.getsize(f'{to}/muscle-{g}.webp'))
if '--pack' in sys.argv: pack(); sys.exit()
import numpy as np,bpy
from mathutils import Vector
from body import Body,unit,rot
A=np.array; sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); lin=lambda h:tuple((x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4) for x in (int(h[i:i+2],16)/255 for i in(1,3,5)))
MORE=[(f'arms/{s}-upperarm-muscle-incr',.8) for s in 'lr']+[(f'arms/{s}-upperarm-shoulder-muscle-incr',.7) for s in 'lr']+[(f'arms/{s}-lowerarm-muscle-incr',.6) for s in 'lr']+[(f'legs/{s}-upperleg-muscle-incr',.6) for s in 'lr']+[(f'legs/{s}-lowerleg-muscle-incr',.7) for s in 'lr']
from body import D
B=Body([(n,k) for n,k in MORE if os.path.exists(f'{D}/targets/{n}.target.gz')]); H=B.head
# ---------- where a point is: three charts, each in decimetres ----------
def limb(a,b,front):
    a,b=A(a,float),A(b,float); L=np.linalg.norm(b-a); ax=(b-a)/L; f=A(front,float); f=unit(f-(f@ax)*ax); o=np.cross(f,ax); o=o if o[0]>0 else -o
    return dict(a=a,ax=ax,L=L,f=f,o=o)
ARM=limb(H['upperarm01.L'],H['lowerarm01.L'],None or (H['wrist.L']-H['lowerarm01.L'])); THI=limb(H['upperleg01.L'],H['lowerleg01.L'],(0,-1,0)); CAL=limb(H['lowerleg01.L'],H['foot.L'],(0,-1,0))
def chart(kind,p,n):
    """2D place on the chart, and how much the point belongs to it (left half of the body only)."""
    if kind in 'fb':
        k=-n[:,1] if kind=='f' else n[:,1]; return np.c_[p[:,0],p[:,2]],(k+.12)*.7,np.ones(len(p))
    c={'a':ARM,'t':THI,'c':CAL}[kind]; d=p-c['a']; t=d@c['ax']; r=d-t[:,None]*c['ax']; ang=np.degrees(np.arctan2(r@c['o'],r@c['f'])); ang=np.where(ang<-120,ang+360,ang); R=np.linalg.norm(r,axis=1)
    return np.c_[ang,t/c['L']],np.where(R<2.2,9.,-9.),np.maximum(R,.25)
SIZE={'a':ARM['L'],'t':THI['L'],'c':CAL['L']}
def inside(kind,poly,uv,R):
    """Signed distance to a soft closed outline, more than 0 inside, in decimetres."""
    P=A(poly,float)
    for _ in range(3): Q=np.roll(P,-1,0); P=np.stack([.75*P+.25*Q,.25*P+.75*Q],1).reshape(-1,2)
    if kind not in 'fb': s=np.c_[np.radians(1)*R,np.full(len(uv),SIZE[kind])]
    else: s=np.ones((len(uv),2))
    best=np.full(len(uv),9.); ins=np.zeros(len(uv),bool); X=uv
    for a,b in zip(P,np.roll(P,-1,0)):
        e=(b-a)*s; w=(X-a)*s; h=np.clip((w*e).sum(1)/np.maximum((e*e).sum(1),1e-9),0,1); best=np.minimum(best,np.hypot(*(w-e*h[:,None]).T))
        c=(a[1]>X[:,1])!=(b[1]>X[:,1]); ins^=c&(X[:,0]<(b[0]-a[0])*(X[:,1]-a[1])/((b[1]-a[1]) or 1e-9)+a[0])
    return np.where(ins,best,-best)
# ---------- the muscles: chart, outline, swell, where the fibres run (a point they fan from, or a direction) ----------
M={
 'pec':('f',[(.05,6.02),(.55,6.22),(1.15,6.24),(1.7,6.05),(2.15,5.72),(2.05,5.42),(1.78,5.0),(1.5,4.6),(1.1,4.28),(.7,4.22),(.3,4.38),(.05,4.72)],.16,('fan',2.7,5.75)),
 'ab1':('f',[(.03,4.18),(.3,4.22),(.62,3.98),(.66,3.66),(.03,3.60)],.09,('dir',0,1)),
 'ab2':('f',[(.03,3.56),(.67,3.62),(.68,3.10),(.03,3.06)],.10,('dir',0,1)),
 'ab3':('f',[(.03,3.02),(.68,3.06),(.66,2.50),(.03,2.48)],.10,('dir',0,1)),
 'ab4':('f',[(.03,2.44),(.65,2.46),(.62,2.0),(.42,1.55),(.03,1.42)],.07,('dir',0,1)),
 'obl1':('f',[(.76,3.98),(1.15,4.15),(1.42,3.95),(1.40,3.50),(.76,3.30)],.06,('dir',.8,-.6)),
 'obl2':('f',[(.76,3.24),(1.40,3.44),(1.42,2.90),(.78,2.62)],.06,('dir',.8,-.6)),
 'obl3':('f',[(.77,2.56),(1.42,2.84),(1.50,2.25),(1.15,1.95),(.70,1.75)],.06,('dir',.8,-.6)),
 'trap':('b',[(.03,7.25),(.42,7.0),(.95,6.6),(1.75,6.42),(1.95,6.25),(1.25,6.05),(.82,5.55),(.45,4.85),(.03,4.05)],.10,('fan',1.9,6.3)),
 'infra':('b',[(.88,5.52),(1.28,5.98),(1.95,6.0),(2.05,5.7),(1.45,5.42)],.09,('fan',2.4,5.8)),
 'lat':('b',[(.10,3.95),(.50,4.78),(.86,5.38),(1.45,5.34),(2.0,5.42),(1.92,4.9),(1.66,4.3),(1.36,3.6),(.95,3.1),(.42,2.98)],.16,('fan',2.3,5.7)),
 'erec':('b',[(.05,3.80),(.34,3.05),(.42,2.85),(.36,2.45),(.05,2.35)],.08,('dir',0,1)),
 'glut':('b',[(.06,2.42),(.42,2.72),(.95,2.62),(1.38,2.12),(1.50,1.45),(1.25,.88),(.75,.58),(.30,.60),(.06,.95)],.17,('dir',.75,-.66)),
 'gmed':('b',[(.62,2.92),(1.1,3.12),(1.50,2.85),(1.60,2.05),(1.42,2.22),(1.0,2.74)],.08,('dir',.5,-.86)),
 'dl1':('a',[(-14,.10),(16,-.10),(52,-.16),(64,.10),(76,.46),(80,.60),(46,.44),(8,.30)],.10,('fan',82,.75)),
 'dl2':('a',[(54,-.14),(92,-.20),(116,-.10),(108,.20),(90,.58),(82,.62),(76,.42),(65,.10)],.12,('fan',82,.75)),
 'dl3':('a',[(120,-.10),(158,-.02),(164,.14),(130,.34),(94,.58),(112,.20)],.10,('fan',82,.75)),
 'bic1':('a',[(2,.30),(22,.26),(48,.42),(52,.66),(34,.90),(10,1.0),(2,.8)],.44,('dir',0,1)),
 'bic2':('a',[(-2,.30),(-20,.30),(-42,.46),(-44,.68),(-26,.90),(4,1.0),(-2,.8)],.44,('dir',0,1)),
 'bra':('a',[(60,.52),(88,.62),(84,.9),(56,1.0),(48,.82),(58,.66)],.07,('dir',0,1)),
 'tri1':('a',[(170,.18),(140,.36),(102,.60),(104,.74),(128,.84),(152,.80),(168,.70)],.15,('dir',.1,1)),
 'tri2':('a',[(176,.18),(206,.24),(236,.40),(240,.66),(222,.86),(196,.86),(178,.72)],.16,('dir',-.1,1)),
 'tri3':('a',[(132,.90),(158,.85),(174,.77),(192,.90),(196,1.02),(172,1.05),(142,1.0)],.04,('dir',0,1)),
 'rf':('t',[(-6,.10),(14,.12),(27,.36),(24,.62),(12,.84),(-2,.84),(-16,.60),(-18,.34)],.13,('dir',0,1)),
 'vl':('t',[(24,.16),(62,.14),(98,.26),(104,.55),(84,.82),(48,.94),(24,.88),(18,.82),(30,.62),(33,.36)],.12,('dir',-.1,1)),
 'vm':('t',[(-24,.44),(-22,.62),(-8,.84),(-8,.93),(-26,1.0),(-56,.97),(-70,.80),(-58,.60),(-38,.46)],.15,('dir',.1,1)),
 'add':('t',[(-22,.12),(-24,.34),(-46,.48),(-84,.62),(-104,.45),(-100,.12),(-60,.02)],.07,('dir',.3,1)),
 'hbf':('t',[(178,.20),(150,.18),(122,.30),(112,.56),(118,.82),(132,.99),(144,.96),(160,.74),(176,.52)],.13,('dir',-.05,1)),
 'hst':('t',[(182,.20),(212,.18),(238,.32),(240,.60),(226,.86),(216,1.0),(204,.96),(192,.74),(180,.52)],.13,('dir',.05,1)),
 'gm':('c',[(183,.03),(205,.0),(238,.10),(250,.26),(238,.42),(212,.50),(190,.45),(183,.30)],.16,('dir',0,1)),
 'gl':('c',[(177,.03),(155,.0),(126,.10),(118,.24),(130,.37),(155,.43),(173,.40),(177,.28)],.15,('dir',0,1)),
 'so':('c',[(112,.30),(124,.42),(154,.47),(178,.45),(188,.49),(214,.54),(244,.45),(256,.36),(248,.60),(214,.74),(180,.80),(146,.74),(118,.58)],.05,('dir',0,1)),
}
CORE=['ab1','ab2','ab3','ab4','obl1','obl2','obl3']; DELT=['dl1','dl2','dl3']; ARMS=['bic1','bic2','bra','tri1','tri2','tri3']; LEG=['rf','vl','vm','add','hbf','hst','gm','gl','so']; BACK=['trap','infra','lat','erec']
# lit, camera: looks at, width seen, turned to the side (0 the front, 180 the back), from above; pose
VIEW={
 'chest':(['pec'],(0,-.6,5.30),5.0,14,4,'stand'),'back':(BACK,(0,.3,4.95),5.6,166,4,'stand'),'shoulders':(DELT,(1.55,-.1,5.30),4.1,44,8,'stand'),
 'biceps':(['bic1','bic2'],None,3.75,10,8,'curl'),'triceps':(['tri1','tri2','tri3'],None,3.6,140,4,'stand'),
 'thighs':(['rf','vl','vm'],(0,0,-1.35),4.8,12,2,'stand'),'hamstrings':(['hbf','hst'],(0,0,-1.40),4.8,170,2,'stand'),'hips':(['glut','gmed'],(0,.3,1.75),4.6,154,6,'stand'),
 'calves':(['gm','gl','so'],(0,0,-4.85),4.3,170,3,'close'),'core':(CORE,(0,-.4,2.95),4.3,14,4,'stand')}
def co(o): a=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',a); return a.reshape(-1,3)
def nor(o): a=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('normal',a); return a.reshape(-1,3)
def put(o,v): o.data.vertices.foreach_set('co',v.ravel()); o.data.update()
def attr(o,n,a): x=o.data.attributes.new(n,'FLOAT','POINT'); x.data.foreach_set('value',np.asarray(a,np.float32))
def fine(v,f,level):
    me=bpy.data.meshes.new('b'); me.from_pydata([tuple(p) for p in v],[],f); me.update(); o=bpy.data.objects.new('b',me); bpy.context.scene.collection.objects.link(o)
    m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=level; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='s')
    o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons)); return o
def pose(kind):
    B.turn={}; y=A([0,1.,0]); x=A([1.,0,0])
    for s,g in(('L',1),('R',-1)):
        B.turn[f'upperleg01.{s}']=rot(y,g*math.radians(9 if kind=='close' else 5.5))
        if kind!='curl': B.turn[f'upperarm01.{s}']=rot(y,g*math.radians(20)); B.turn[f'lowerarm01.{s}']=rot(np.cross(H[f'lowerarm01.{s}']-H[f'upperarm01.{s}'],H[f'wrist.{s}']-H[f'lowerarm01.{s}']),math.radians(-14))
        if kind=='curl' and s=='L': B.bend('L',106); ax=unit(H['lowerarm01.L']-H['upperarm01.L']); B.turn['upperarm01.L']=rot(y,math.radians(-34))@rot(ax,math.radians(-60)); B.turn['clavicle.L']=rot(y,math.radians(-6))
    return B.posed()
def build(group,level=3):
    lit,at,span,yaw,pitch,kind=VIEW[group]; bpy.ops.wm.read_factory_settings(use_empty=True)
    c=A(at) if at else H['upperarm01.L']*.45+H['lowerarm01.L']*.55; far=np.linalg.norm(B.v-c,axis=1); keep=[q for q in B.f if min(far[i] for i in q)<span*.95]
    if group in('biceps','triceps'): keep=[q for q in B.f if B.v[q[0]][0]>-1.2 and min(far[i] for i in q)<5.5]
    if group in('hips','thighs','hamstrings'):   # no hand that hangs into the picture
        hand=B.share([b for b in B.w if any(z in b for z in('upperarm02','lowerarm','wrist','finger','metacarpal'))]); keep=[q for q in keep if max(hand[i] for i in q)<.02]
    use=sorted({i for q in keep for i in q}); ix={i:k for k,i in enumerate(use)}; f=[[ix[i] for i in q] for q in keep]
    r=fine(B.v[use],f,level); p,n=co(r),nor(r); bpy.data.objects.remove(r); o=fine(pose(kind)[use],f,level)
    side=np.where(p[:,0]<0,-1,1); q=p.copy(); q[:,0]=np.abs(p[:,0]); k=n.copy(); k[:,0]*=side
    names=[m for m in M if m not in CORE or group in('core','chest')]; S=np.full((len(names),len(p)),-9.); fib=np.zeros((len(names),len(p))); lon=np.zeros((len(names),len(p))); wa=B.share([b for b in B.w if any(z in b for z in('upperarm','lowerarm','shoulder01','wrist'))])
    for i,m in enumerate(names):
        ch,poly,h,fb=M[m]; uv,w,R=chart(ch,q,k); d=inside(ch,poly,uv,R); d=np.minimum(d,w)
        if ch=='t': d=np.where((q[:,2]>1.35)|(q[:,2]<-3.6),-9.,d)
        if ch=='c': d=np.where((q[:,2]>-2.6),-9.,d)
        if ch=='a': d=np.where((q[:,0]<1.35),-9.,d)
        if ch in 'fb': d=np.where((q[:,0]>2.35),-9.,d)
        S[i]=d; z=np.ones(2) if ch in 'fb' else None; R=R if ch in 'fb' else np.full(len(R),{'a':.55,'t':.95,'c':.62}[ch]); X=uv if ch in 'fb' else np.c_[np.radians(uv[:,0])*R,uv[:,1]*SIZE[ch]]
        if fb[0]=='fan':
            a=A(fb[1:]) if ch in 'fb' else None; e=X-a if a is not None else X-np.c_[np.radians(fb[1])*R,np.full(len(R),fb[2]*SIZE[ch])]; fib[i]=np.arctan2(e[:,1],-e[:,0] if ch in 'fb' else e[:,0])*2.2; lon[i]=np.hypot(*e.T)
        else: v=unit(A(fb[1:],float)); fib[i]=X@A([-v[1],v[0]]); lon[i]=X@v
    top=S.argmax(0); d=S.max(0); on=np.isin(top,[names.index(m) for m in lit])&(d>-.5); hgt=A([M[m][2] for m in names])[top]*np.where(on,1.25,.8); ii=np.arange(len(p))
    v=co(o); nn=nor(o); swell=hgt*sm(0,.42,d)-.050*np.exp(-(d/.040)**2)*(d>-.3)
    
    if group=='biceps':   # it stands up so far that its rim showed the mesh
        e=np.empty(len(o.data.edges)*2,int); o.data.edges.foreach_get('vertices',e); e=np.r_[e.reshape(-1,2),e.reshape(-1,2)[:,::-1]]; c=np.bincount(e[:,0],minlength=len(p))
        for _ in range(8): swell=.5*swell+.5*np.bincount(e[:,0],swell[e[:,1]],len(p))/np.maximum(c,1)
    tense=lambda k: put(o,v+nn*(swell*np.where(on,k,1.))[:,None]); tense(1.); L=np.where(on,d,-np.abs(d)-.001); others=np.array([names.index(m) for m in lit]); L=S[others].max(0); attr(o,'lit',L); attr(o,'edge',np.abs(d)); attr(o,'fib',fib[top,ii]); attr(o,'lon',lon[top,ii]); attr(o,'in',d); attr(o,'wear',np.minimum(1.36-p[:,2],p[:,2]-.02-.52*q[:,0]) if group!='hips' else np.full(len(p),-9.))
    if at is None:
        S0,E0=B.at('upperarm01.L'),B.at('lowerarm01.L'); at=tuple(S0*.40+E0*.60)
        if group=='biceps': at=tuple(A(at)+A([.02,0,.52]))
    return o,A(at,float),span,yaw,pitch,tense
class Mat:
    def __init__(s,n): s.m=bpy.data.materials.new(n); s.m.use_nodes=True; s.t=s.m.node_tree; s.b=s.t.nodes['Principled BSDF']; s.out=s.t.nodes['Material Output']
    def n(s,k,**p):
        x=s.t.nodes.new('ShaderNode'+k); [setattr(x,a,v) for a,v in p.items()]; return x
    def l(s,a,b): s.t.links.new(a,b)
    def at(s,n): return s.n('Attribute',attribute_name=n).outputs['Fac']
    def ma(s,op,a,b):
        x=s.n('Math',operation=op)
        for i,v in enumerate((a,b)): 
            if isinstance(v,(int,float)): x.inputs[i].default_value=v
            else: s.l(v,x.inputs[i])
        return x.outputs[0]
    def st(s,x,a,b): k=s.n('MapRange',interpolation_type='SMOOTHSTEP'); s.l(x,k.inputs[0]); k.inputs[1].default_value,k.inputs[2].default_value=a,b; return k.outputs[0]
    def mix(s,f,a,b):
        x=s.n('Mix',data_type='RGBA')
        for v,q in((f,x.inputs[0]),(a,x.inputs[6]),(b,x.inputs[7])):
            if isinstance(v,tuple): q.default_value=(*v,1)
            else: s.l(v,q)
        return x.outputs[2]
def skin():
    """Grey clay with a furrow round every muscle and fibres on it. `glow`: how far the muscle in question has gone to lime."""
    m=Mat('skin'); glow=m.n('Value'); on=m.ma('MULTIPLY',m.st(m.at('lit'),-.008,.014),glow.outputs[0])
    c=m.n('CombineXYZ'); m.l(m.ma('MULTIPLY',m.at('fib'),15.),c.inputs[0]); m.l(m.ma('MULTIPLY',m.at('lon'),.9),c.inputs[1]); t=m.n('TexNoise'); m.l(c.outputs[0],t.inputs['Vector']); t.inputs['Scale'].default_value=1; t.inputs['Detail'].default_value=3; f=t.outputs[0]
    b=m.n('Bump'); m.l(f,b.inputs['Height']); b.inputs['Distance'].default_value=.05; m.l(m.ma('MULTIPLY',m.st(m.at('in'),0.,.12),m.ma('ADD',m.ma('MULTIPLY',on,.33),.22)),b.inputs['Strength']); m.l(b.outputs[0],m.b.inputs['Normal'])
    seam=m.st(m.at('edge'),0.,.05); clay=m.mix(m.st(m.at('wear'),-.01,.02),m.mix(seam,lin('#65645F'),lin('#B4B2AA')),lin('#2B2C2A'))
    lime=m.mix(m.st(m.at('in'),0.,.06),lin('#6E9410'),m.mix(m.st(f,.35,.66),lin('#A9DB1C'),lin('#DCFF4A')))
    m.l(m.mix(on,clay,lime),m.b.inputs['Base Color']); m.l(m.ma('SUBTRACT',.62,m.ma('MULTIPLY',on,.28)),m.b.inputs['Roughness']); m.l(m.ma('MULTIPLY',on,.35),m.b.inputs['Coat Weight']); m.b.inputs['Coat Roughness'].default_value=.2
    return m.m,glow.outputs[0]
def studio(at,span,yaw,pitch,px,spp):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.max_bounces=4; s.render.film_transparent=True; s.render.threads_mode='FIXED'; s.render.threads=int(os.environ.get('T','4')); s.render.use_persistent_data=True
    s.render.resolution_x=s.render.resolution_y=px; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.9,.95,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.32
    def place(o,a,e,r): a,e=math.radians(a),math.radians(e); t=Vector(tuple(at)); o.location=t+Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))*r; o.rotation_euler=(t-o.location).to_track_quat('-Z','Y').to_euler()
    c=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',c); s.collection.objects.link(cam); s.camera=cam; c.sensor_width=24; c.lens=24*6; c.clip_end=500
    for a,e,r,size,pw in((-52,48,3,1.1,330),(62,16,3,1.3,60),(150,40,3,1.4,420),(-150,20,3,1.2,210)):
        l=bpy.data.lights.new('l','AREA'); l.size=size*span*.9; l.energy=pw*span*span/16*2.2; o=bpy.data.objects.new('l',l); s.collection.objects.link(o); place(o,yaw+a,e,r*span)
    return s,lambda dy=0,dp=0: place(cam,yaw+dy,pitch+dp,span*6)
if __name__=='__main__':
    g=sys.argv[1]; F,px,spp=(int(sys.argv[i]) if len(sys.argv)>i else d for i,d in((2,FRAMES),(3,336),(4,16)))
    o,at,span,yaw,pitch,tense=build(g); m,glow=skin(); o.data.materials.append(m); s,cam=studio(at,span,yaw,pitch,px,spp); s.view_settings.view_transform='Khronos PBR Neutral'
    for i in range(F):
        t=1-i/FRAMES if F==1 else i/(F-1); cam(-TURN*(1-t)); glow.default_value=float(sm(.05,.8,t)); tense(1+.55*math.sin(math.pi*t)**2)
        s.render.filepath=f'{OUT}/{g}-{i if F>1 else FRAMES-1}.png'; bpy.ops.render.render(write_still=True)
