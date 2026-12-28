"""final groups, smooth trunks, baked soft shadow: m.npz + lab.npy -> full.npz"""
import sys,os,time; import bpy,numpy as np; import assign as A; t0=time.time()
S=A.S; P,n,h,lab,mir,gi,gj,N,G=A.P.copy(),A.n,A.h,A.lab,A.mir,A.gi,A.gj,A.N,A.G; F=A.d['F']; ix=G.index; ax,y,z=np.abs(P[:,0]),P[:,1],P[:,2]
deg=np.maximum(np.bincount(gi,minlength=N),1)
def soft(x,k):
    for _ in range(k): x=.4*x+.6*np.stack([np.bincount(gi,x[gj,j],N) for j in range(x.shape[1])],1)/deg[:,None]
    return x
q=A.q.copy(); q[np.isin(lab,[117])|np.isin(lab[mir],[117])]=ix('core')
TR=[62,166,7,45,82,70,1,5,38,142,113,112,153]; tr=np.isin(lab,TR)|np.isin(lab[mir],TR)
def cut(g,ok): q[(q==ix(g))&~ok]=-1
sh=(q==ix('shoulders'))&(ax<1.15)&(y>0); q[sh]=ix('back'); cut('back',z<15.05-.0*ax); cut('thighs',z>4.9+(ax-1.2)*.9); cut('hamstrings',(y>-.05)&(z>4.6)); cut('calves',z>2.35); cut('triceps',z>11.22); cut('hips',False)
hip=(y>.40+.25*(z-8.9)**2)&(tr|np.isin(lab,[123,120])|np.isin(lab[mir],[123,120]))&(z<9.72); q[hip]=ix('hips')
up=(np.isin(lab,[81])|np.isin(lab[mir],[81]))&(z<14.03)&(y<0); q[up]=ix('chest')
K=len(G)+1; I=np.eye(K)[q]; I=.5*I+.5*I[mir]; I=soft(I,14); g=I.argmax(1); w=I[np.arange(N),g]; T=soft((.5*tr+.5*tr[mir])[:,None].astype(float),8)[:,0]
# the trunks: folds, hem and waistband go, the shape stays
X=soft(P,90); a=np.clip((T-.25)/.5,0,1)[:,None]; P=P*(1-a)+X*a; X=P.copy(); fr=(np.clip((T-.3)/.5,0,1)*(y<0))[:,None]; X2=soft(P,500); P=P*(1-fr)+X2*fr
hp=np.clip((soft((g==ix('hips'))[:,None].astype(float),20)-.35)/.4,0,1); P=P*(1-hp)+soft(P,160)*hp
fade=np.ones(N); sm=lambda a,b,v:np.clip((v-a)/(b-a),0,1)
for k,a_,b_ in(('calves',2.3,3.5),('triceps',11.2,11.9),('back',15.1,14.4)): m_=g==ix(k); fade[m_]=sm(a_,b_,z[m_])
w=np.minimum(w,.40+.62*fade)
c=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); n=np.stack([np.bincount(F.ravel(),np.repeat(c[:,k],3),N) for k in range(3)],1); n/=np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
h=np.where(T>.4,np.maximum(h,.12),h)
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; me=bpy.data.meshes.new('b'); me.from_pydata(P.tolist(),[],F.tolist()); me.polygons.foreach_set('use_smooth',[True]*len(F)); o=bpy.data.objects.new('b',me); s.collection.objects.link(o); bpy.context.view_layer.objects.active=o; o.select_set(True)
at=me.color_attributes.new('ao','FLOAT_COLOR','POINT'); me.color_attributes.active_color=at; m=bpy.data.materials.new('m'); m.use_nodes=True; me.materials.append(m); s.render.engine='CYCLES'; s.cycles.samples=48; s.world=bpy.data.worlds.new('w'); s.world.light_settings.distance=4.; s.render.bake.target='VERTEX_COLORS'; print('ready',time.time()-t0,flush=True)
bpy.ops.object.bake(type='AO'); ao=np.empty(N*4,np.float32); at.data.foreach_get('color',ao); ao=ao.reshape(-1,4)[:,0]; ao=soft((.5*ao+.5*ao[mir])[:,None],2)[:,0]; print('ao',np.percentile(ao,[1,10,50,90]),time.time()-t0,flush=True)
np.savez(S+'full.npz',P=P,F=F,n=n,h=h,g=g,w=w,T=T,ao=ao)
from splat import *; C=np.vstack([A.C[:10],A.C[10]]); rgb=C[g]*np.clip((w-.4)/.35,.15,1)[:,None]*(.35+.65*ao[:,None]); rgb=np.where((g==10)[:,None],np.where(T[:,None]>.5,np.array([40,42,46]),C[10])*(.3+.7*ao[:,None]),rgb)
I=[paint(look(P,n,yy,1350,x0=a_,x1=b_),rgb,n,yy) for yy,a_,b_ in((0,-5,5),(180,-5,5),(90,-2,2.6),(145,-4,4))]; im=Image.new('RGB',(sum(i.width for i in I),1350)); x=0
for i in I: im.paste(i,(x,0)); x+=i.width
im.save(S+'full.png')
