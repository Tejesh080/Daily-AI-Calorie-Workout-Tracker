import bpy,numpy as np,time,json
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
t0=time.time()
raw=lambda n:np.frombuffer(open(n+'.pts','rb').read(),dtype=np.int16).reshape(-1,10)
V=raw('light2')[:,:3]/1500.; F=np.frombuffer(open('light2.tri','rb').read(),dtype=np.uint32).reshape(-1,3)
# one point for each place
key=((raw('light2')[:,:3].astype(np.int64)+40000)@np.array([1,100000,10**10]))*2+np.load('light2.side.npy'); u,first,inv=np.unique(key,return_index=True,return_inverse=True)
v=V[first]; f=inv[F]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]; n=len(v)
mid=v[:,0]<1e-6; m2=np.arange(n)+n; m2[mid]=np.flatnonzero(mid); allv=np.r_[v,v*[-1,1,1]]; allf=np.r_[f,m2[f][:,::-1]]
used=np.unique(allf); re=-np.ones(len(allv),int); re[used]=np.arange(len(used)); av=allv[used]; af=re[allf]
me=bpy.data.meshes.new('b'); me.from_pydata(av.tolist(),[],af.tolist()); ob=bpy.data.objects.new('b',me); bpy.context.collection.objects.link(ob)
S=[('clav',(.25,.25,13.95),(1.85,.45,13.75)),('arm',(1.85,.45,13.75),(2.68,.45,11.2)),('fore',(2.68,.45,11.2),(3.5,-.16,9.15)),('hand',(3.5,-.16,9.15),(3.9,-.5,8.2)),
 ('i1',(4.2,-.72,8.15),(4.34,-.85,7.72)),('i2',(4.34,-.85,7.72),(4.42,-.98,7.37)),('m1',(4.0,-.57,8.15),(4.08,-.6,7.65)),('m2',(4.08,-.6,7.65),(4.13,-.75,7.13)),
 ('r1',(3.78,-.40,8.12),(3.8,-.47,7.65)),('r2',(3.8,-.47,7.65),(3.83,-.62,7.15)),('p1',(3.53,-.24,8.1),(3.51,-.33,7.68)),('p2',(3.51,-.33,7.68),(3.48,-.45,7.36)),
 ('t1',(3.85,-.5,8.85),(4.2,-.95,8.62)),('t2',(4.2,-.95,8.62),(4.42,-1.2,8.57)),('t3',(4.42,-1.2,8.57),(4.6,-1.42,8.53)),
 ('thigh',(.95,.05,8.85),(1.2,-.05,4.95)),('shin',(1.2,-.05,4.95),(1.48,.42,.85)),('foot',(1.48,.42,.85),(1.8,-1.0,.25)),('toe',(1.8,-1.0,.25),(1.92,-1.55,.2))]
C=[('pelvis',(0,.25,9.0),(0,.2,10.0)),('spine',(0,.2,10.0),(0,.25,11.6)),('chest',(0,.25,11.6),(0,.5,14.4)),('neck',(0,.5,14.4),(0,.05,15.6)),('head',(0,.05,15.6),(0,-.1,17.4))]
ar=bpy.data.armatures.new('a'); ao=bpy.data.objects.new('a',ar); bpy.context.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
for nm,a,b in C+[(q+s,(k*a[0],a[1],a[2]),(k*b[0],b[1],b[2])) for s,k in(('.L',1),('.R',-1)) for q,a,b in S]:
    e=ar.edit_bones.new(nm); e.head=a; e.tail=b
bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO'); print('heat',round(time.time()-t0,1))
names=[g.name for g in ob.vertex_groups]; W=np.zeros((len(av),len(names)))
for x in me.vertices:
    for g in x.groups: W[x.index,g.group]=g.weight
print('none:',(W.sum(1)<1e-4).sum(),'of',len(W))
bones=[c[0] for c in C]+[s[0] for s in S]; idx={q:i for i,q in enumerate(bones)}
# this half: a bone of the other side counts for the same one here only on the middle line
H=np.zeros((len(av),len(bones)))
for j,nm in enumerate(names): H[:,idx[nm.split('.')[0]]]+=W[:,j]
half=re[inv]; Hh=H[half]
# The new skin in the armpit: its weights follow the edge it hangs on, each row farther in more calmly, down to one even line in the fold
from scipy.ndimage import gaussian_filter1d as gs
def calm(c,n):
    if n<=0: return c
    t=np.linspace(0,1,len(c))[:,None]; b_=c[0]*(1-t)+c[-1]*t; d=c-b_; return b_+gs(np.r_[-d[::-1][:-1],d,-d[::-1][1:]],n,axis=0)[len(c)-1:2*len(c)-1]
K,*M=np.load('light2.sheets.npy').tolist(); at=len(Hh)-K*sum(M)
for m in M:
    E=Hh[at:at+m]/Hh[at:at+m].sum(1,keepdims=True); t=np.linspace(0,1,m)[:,None]; T=E[0]*(1-t)+E[-1]*t
    for k in range(1,K):
        w=k/(K-1); Hh[at+k*m:at+(k+1)*m]=np.maximum(0,calm(E,16*min(1,3*w))*(1-w)+T*w)
    at+=K*m
np.savez('w.npz',H=Hh,V=V,bones=np.array(bones)); json.dump({'C':C,'S':S},open('bones.json','w'))
b=Hh.argmax(1); print({bones[i]:int((b==i).sum()) for i in range(len(bones))}); print(round(time.time()-t0,1))
