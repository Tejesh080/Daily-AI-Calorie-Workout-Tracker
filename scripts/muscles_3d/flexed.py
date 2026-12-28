"""Biceps and triceps of "Muscles this week", on the flexed arm the owner made in Tripo (28 December 2026).
ARM=arm.glb python flexed.py biceps|triceps [frames] [size] [samples]   ->  OUT/GROUP-<frame>.png, then groups.py --pack
The arm is not in this repository: it is the owner's, and 66 MB. It comes as one closed skin, so it is cut into its muscles along the creases
here, and each piece gets its fibres. The look, the light and the turn are those of groups.py. Lengths are in decimetres."""
import os,sys,math,heapq
import groups as G,numpy as np,bpy,bmesh
from groups import attr,put,sm
OUT,K=G.OUT,5.
# which pieces are lit, how far they rise, camera: turned, from above, width seen, moved along and up
PIECES={'biceps':[11,16],'triceps':[6,10,12]}
VIEW={'biceps':(.52,6,32,4.8,.15,-.12),'triceps':(.16,-20,0,4.7,-.10,-.55)}
def light_copy(path):
    """The arm with 300,000 faces instead of two million. Its seams are joined first: they tore open when the muscle rose."""
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path); o=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-6); b.to_mesh(o.data); b.free(); q=o.modifiers.new('d','DECIMATE'); q.ratio=.15; bpy.ops.object.modifier_apply(modifier='d')
    P=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',P); F=np.empty(len(o.data.polygons)*3,int); o.data.loops.foreach_get('vertex_index',F); return P.reshape(-1,3),F.reshape(-1,3)
def measure(path):
    P,F=light_copy(path); N=len(P); E=np.unique(np.sort(np.r_[F[:,:2],F[:,1:],F[:,[0,2]]],1),axis=0); g=np.r_[E,E[:,::-1]]; deg=np.maximum(np.bincount(g[:,0],minlength=N),1)
    c=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); n=np.stack([np.bincount(F.ravel(),np.repeat(c[:,k],3),N) for k in range(3)],1); n/=np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
    def soft(x,k):
        for _ in range(k): x=.4*x+.6*(np.stack([np.bincount(g[:,0],x[g[:,1],j],N) for j in range(x.shape[1])],1)/deg[:,None])
        return x
    h=np.zeros(N); L=np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1)
    for k in (12,60,220): h+=((P-soft(P,k))*n).sum(1)/np.median(L)/k**.5                     # more than 0 on a muscle, less than 0 in a crease
    h=soft(h[:,None],4)[:,0]; nb=[[] for _ in range(N)]
    for (a,b),l in zip(E.tolist(),(L*K).tolist()): nb[a].append((b,l)); nb[b].append((a,l))
    # every bulge is a piece; two of them are one when hardly a crease lies between them
    par=np.full(N,-1)
    def find(x):
        while par[x]!=x: par[x]=par[par[x]]; x=par[x]
        return x
    for v in np.argsort(-h):
        r={find(u) for u,_ in nb[v] if par[u]>=0}
        if not r: par[v]=v; continue
        b=max(r,key=lambda x:h[x]); par[v]=b
        for x in r:
            if x!=b and h[x]-h[v]<.25: par[x]=b
    _,lab,c=np.unique([find(i) for i in range(N)],return_inverse=True,return_counts=True); rk=np.empty(len(c),int); rk[np.argsort(-c)]=np.arange(len(c)); lab=rk[lab.ravel()]; P=P*K
    def away(cut):
        """How far each point is from the lines `cut`, along the skin."""
        D=np.full(N,9.); q=[]
        for v in np.unique(E[cut]): D[v]=0; q.append((0.,int(v)))
        heapq.heapify(q)
        while q:
            a,v=heapq.heappop(q)
            if a>D[v]: continue
            for w,l in nb[v]:
                if a+l<D[w]: D[w]=a+l; heapq.heappush(q,(a+l,w))
        return D
    out=dict(P=P,F=F,E=E,h=h,n=n,lab=lab,own=away(lab[E[:,0]]!=lab[E[:,1]]))
    for m,ids in PIECES.items(): z=np.isin(lab,ids); D=away(z[E[:,0]]!=z[E[:,1]]); out[m]=np.where(z,D,-D)
    out['triceps']=np.minimum(out['triceps'],1.30-.45*((P[:,2]-1.05)/.6)**2-P[:,0])          # it ends in its tendon, on a round line before the elbow
    fib,lon=np.zeros(N),np.zeros(N)
    for i in range(lab.max()+1):                                                              # the fibres run along each piece and meet at its ends
        v=lab==i; q=P[v]-P[v].mean(0); a=np.linalg.eigh(q.T@q)[1][:,2]; a=a*(1 if a[0]>0 else -1); f=n[v].mean(0); f-=f@a*a; f/=max(np.linalg.norm(f),1e-9); s=np.cross(a,f)
        r=q-(q@a)[:,None]*a; R=np.median(np.linalg.norm(r,axis=1)); r=r+f*R*.6; fib[v]=np.arctan2(r@s,r@f)*R*1.3; lon[v]=q@a
    return dict(out,fib=fib,lon=lon)
if __name__=='__main__':
    g=sys.argv[1]; T,px,spp=(int(sys.argv[i]) if len(sys.argv)>i else d for i,d in((2,G.FRAMES),(3,360),(4,12))); kept=f'{OUT}/arm.npz'
    if not os.path.exists(kept): np.savez(kept,**measure(os.environ['ARM']))
    d=np.load(kept); P,n,lab,own,on=(d[k] for k in('P','n','lab','own',g)); big,yaw,pitch,span,dx,dz=VIEW[g]; z=on>0
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; me=bpy.data.meshes.new('arm'); me.from_pydata(P.tolist(),[],d['F'].tolist()); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o=bpy.data.objects.new('arm',me); s.collection.objects.link(o)
    e=np.maximum(on,0); q=P-P[z].mean(0); x=np.array([1.,0,0]); up=n[z].mean(0); up-=up@x*x; up/=np.linalg.norm(up); u=q@x/np.abs(q[z]@x).max(); dome=np.sin(e/e.max()*np.pi/2)*(.25+.75*np.clip(1-((u-.05)/1.15)**2,0,1))
    lift=(up*.95+n*.12)*(big*dome)[:,None]; E=np.r_[d['E'],d['E'][:,::-1]]; c=np.maximum(np.bincount(E[:,0],minlength=len(P)),1)
    for _ in range(25): lift=.5*lift+.5*np.stack([np.bincount(E[:,0],lift[E[:,1],k],len(P)) for k in range(3)],1)/c[:,None]
    r=np.linalg.norm(q,axis=1); crease=sm(.02,-.20,d['h']); ridge=np.sin(d['fib']*34+1.4*np.sin(d['lon']*2+lab))*sm(.03,.22,own); base=P+n*(np.where(z,.007,.003)*ridge)[:,None]
    inner=np.where(z,np.minimum(on,np.maximum(own,.34*(crease<.05))),own) if g=='triceps' else own
    for k,v in {'lit':on,'crease':crease,'fib':d['fib'],'lon':d['lon'],'far':r/r[z].max(),'in':inner,'wear':np.full(len(P),-9.)}.items(): attr(o,k,v)
    G.BODY=os.environ.get('BODY','#6E7279'); m,front=G.skin(); me.materials.append(m); mid=(P.max(0)+P.min(0))/2; sc,cam=G.studio(mid+np.array([dx,0,dz]),span,yaw,pitch,px,spp); sc.view_settings.view_transform='Khronos PBR Neutral'
    for i in range(T):
        t=1. if T==1 else i/(T-1); cam(-G.TURN*(1-t)**1.7); front.default_value=1.92*float(sm(.04,.78,t)); put(o,base+lift*(1. if T==1 else float(.15+.85*sm(.05,.75,t)+.14*math.sin(math.pi*min(1,max(0,(t-.35)/.65))))))
        s.render.filepath=f'{OUT}/{g}-{i if T>1 else G.FRAMES-1}.png'; bpy.ops.render.render(write_still=True)
