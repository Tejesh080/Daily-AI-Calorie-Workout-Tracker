"""half-NAME.npz -> cut-NAME.npz: clean muscles, proper trunks, and borders cut into the body as smooth curves. shape.py NAME"""
import os,sys,time; import numpy as np,scipy.sparse as sp; from scipy.spatial import cKDTree; from scipy.sparse.csgraph import connected_components
S=os.environ['OUT']+'/'; SRC=os.environ.get('SRC',S)+'/'; name=sys.argv[1]; t0=time.time()
def say(*a): print(*a,round(time.time()-t0,1),flush=True)
sm=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
d=np.load(S+f'half-{name}.npz'); v,f=d['v'].copy(),d['f']; N=len(v); M_=np.load(SRC+'m.npz'); lab=np.load(SRC+'lab.npy'); full=np.load(SRC+'full.npz')
near=cKDTree(full['P']).query(v)[1]; L=lab[near]; g=d['g'].copy(); T=d['T']; h=d['h']; ao=d['ao'].copy()
def graph(f,n):
    e=np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2); e=np.r_[e,e[:,::-1]]; A=sp.csr_matrix((np.ones(len(e),np.float32),(e[:,0],e[:,1])),(n,n)); A.data[:]=1; return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1).astype(np.float32))@A
W=graph(f,N); edge=np.linalg.norm(v[f[:,0]]-v[f[:,1]],axis=1).mean(); rim=np.abs(v[:,0])<1e-6
its=lambda s:max(1,int(np.ceil(1.7*(s/edge)**2)))
def soft(a,s):
    a=a.astype(np.float32)
    for _ in range(its(s)): a=.4*a+.6*(W@a)
    return a
def even(p,s,keep=False):
    for j in range(2*its(s) if keep else its(s)):
        p=p+(.6 if not keep or j%2==0 else -.63)*(W@p-p); p[rim,0]=0
    return p
say(name,N,len(f),'edge',edge.round(4))
# ---- trunks: what the model has as cloth, and down to the fold under the seat
# the hems are drawn, not taken from the model: a level waistband, and a leg line through these places (x, y, height)
from scipy.interpolate import RBFInterpolator
LEG=np.array([(0,-1.1,7.74),(.35,-1.15,7.86),(.7,-1.1,8.14),(1.1,-.95,8.52),(1.5,-.65,8.74),(1.72,-.2,8.72),(1.75,.2,8.50),(1.65,.6,8.14),(1.35,1.0,7.78),(.9,1.2,7.62),(.4,1.1,7.58),(0,1.0,7.58),(0,0,7.50),(.4,0,7.55),(.9,0,7.9)]); leg=RBFInterpolator(LEG[:,:2],LEG[:,2],smoothing=.002)
def hemline(v):
    x,y,z=v.T; th=np.arctan2(x,-y); o=np.full(len(v),-1.); k=(z>7)&(z<10.6)&(x<2.05); o[k]=np.minimum(9.90-.21*np.cos(th[k])-z[k],z[k]-leg(v[k,:2])); return np.clip(o,-1,1)
x,y,z=v.T; cloth=soft(((T>.5)|(np.isin(L,(5,45,113,120))&(z<9.6)&(y>0)&(z>7.2))).astype(float),.24)
core=soft((soft((cloth>.38).astype(float),.10)>.02).astype(float),.10); a=np.maximum(sm(.10,.80,core),sm(-.12,.16,hemline(v)))[:,None]; box=np.flatnonzero((z>6.6)&(z<11)&(x<2.1)); Wb=W[box][:,box]; Wb=sp.diags(1/np.maximum(np.asarray(Wb.sum(1)).ravel(),1e-6))@Wb; rb=rim[box]; ab=a[box]
def flow(p,s,keep):
    for j in range(its(s)*(2 if keep else 1)):
        p=p+(.6 if not keep or j%2==0 else -.612)*(Wb@p-p); p[rb,0]=0
    return p
p=v[box]; p=p*(1-ab)+flow(p,.40,False)*ab;# the seat: the smoothest surface that meets what is around it (a fold in the model runs across there)
from scipy.sparse.linalg import splu
q=p.copy(); inU=(hemline(p)>-.38)&(p[:,1]>-.1); Lb=(Wb-sp.identity(len(box))).tocsr()
for c in(0,1,2):  # the middle line keeps x=0; for y and z it is a mirror
    if c<2: use=(inU&~rb) if c==0 else inU; U=np.flatnonzero(use); I_=np.flatnonzero(~use); Lc=sp.diags((~rb).astype(float))@Lb if c==0 else Lb; B=(Lc.T@Lc).tocsr(); F=splu((6e6*B[U][:,U]+sp.identity(len(U))).tocsc(),permc_spec='MMD_AT_PLUS_A')
    q[U,c]=F.solve(np.asarray(p[U,c]-6e6*(B[U][:,I_]@p[I_,c]),float))
p=q; p[rb,0]=0; v[box]=p; v[rim,0]=0; say('seat',len(U))
hf=hemline(v); ring=(np.clip(1-np.abs(hf)/.34,0,1)**2*(3-2*np.clip(1-np.abs(hf)/.34,0,1)))[:,None]*(1-a); v=v*(1-ring)+even(v,.16)*ring; v[rim,0]=0; hf=hemline(v)
# ---- regions: one for each stretch of fibres
P,G=full['P'],full['g']; R=np.where(g<10,g*1000+L,20000); cen={i:P[(lab==i)&(P[:,0]>0)].mean(0) if ((lab==i)&(P[:,0]>0)).any() else np.zeros(3) for i in np.unique(L)}; cx,cy,cz=(np.array([cen[i][k] for i in L]) for k in range(3))
R[g==0]=1; R[g==1]=np.where(cz[g==1]>14,1101,np.where((cx[g==1]<.65)&(cz[g==1]>12),1102,np.where(cx[g==1]<.35,1103,np.where(cz[g==1]>12.7,1000+L[g==1],1104)))); R[g==9]=np.where(cx[g==9]<.75,9000+L[g==9],np.where(cz[g==9]<10.3,9801,9802))

old=(cloth>.4)|(g==7); R[old]=20000
def nearest(bad,good):
    if bad.any(): R[bad]=R[good][cKDTree(v[good]).query(v[bad])[1]]
nearest(old,~old&(cKDTree(v[old]).query(v)[0]>.10)); q,c=np.unique(R,return_counts=True); area=c*edge**2*.87
for i in q[(area<np.where((q>=9000)&(q<10000),.05,.30))&(q<20000)]: same=(R//1000==i//1000)&(R!=i)&~np.isin(R,q[area<.05]); nearest(R==i,same) if same.any() else None
# ---- the muscles: the dents and the grain of the model go, the furrows between two muscles stay
groove=np.clip(-h/.18,0,1); reg=R.copy(); reg[old]=20000; b=np.zeros(N); e=np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2); mix=reg[e[:,0]]!=reg[e[:,1]]; b[np.unique(e[mix])]=1; bd=cKDTree(v[b>0]).query(v)[0]
inside=sm(.10,.34,bd)*(g<10)*(1-a[:,0]); v=v*(1-inside[:,None])+(.25*v+.75*even(v,.20))*inside[:,None]; fur=sm(.10,.45,soft(groove,.10))[:,None]; body=((x<2.6)&(z<15.2)&(z>1.2)&((g<10)|(bd<.25)))[:,None]
flat=even(v,.13); keep=even(v,.06,True); near_=(1-sm(.10,.30,bd))[:,None]; t=body*near_; v=v*(1-t)+(flat*(1-fur)+keep*fur)*t; v[rim,0]=0
say('smooth')
ids=np.unique(R); O=sp.csr_matrix((np.ones(N,np.float32),(np.arange(N),np.searchsorted(ids,R))),(N,len(ids)))
for _ in range(its(.10)): O=.4*O+.6*(W@O); O.data[O.data<.004]=0; O.eliminate_zeros()
say('labels',len(ids)); O=O.toarray()
# ---- the cut: every triangle ends up in one region, and the border runs where two of them weigh the same
class Mesh: pass
def cut(v,f,at,lab,phi):
    """lab: region of each point; phi(a,b,i): how much more point i is a than b. Points on a border are there once for each side."""
    n0=len(v); la=lab[f]; pure=(la[:,0]==la[:,1])&(la[:,1]==la[:,2]); F=[f[pure]]; Q=[la[pure,0]]; mixed=f[~pure]; lm=la[~pure]
    e=np.concatenate([mixed[:,[0,1]],mixed[:,[1,2]],mixed[:,[2,0]]]); e=e[lab[e[:,0]]!=lab[e[:,1]]]; e=np.unique(np.sort(e,1),axis=0); i,j=e.T; p,q=lab[i],lab[j]; pi=phi(p,q,i); pj=phi(p,q,j); t=np.clip(pi/np.maximum(pi-pj,1e-9),.04,.96)[:,None].astype(np.float32)
    key={(a,b):n0+k for k,(a,b) in enumerate(e.tolist())}; add=lambda A:(A[i]*(1-t)+A[j]*t) if A.ndim>1 else A[i]*(1-t[:,0])+A[j]*t[:,0]; nv=add(v); na={k:add(A) for k,A in at.items()}; tri=[]; tl=[]; cent=[]
    mid=lambda a,b:key[(a,b) if a<b else (b,a)]
    for T_,l in zip(mixed.tolist(),lm.tolist()):
        A,B,C=T_; a,b_,c_=l
        if a==b_ or b_==c_ or a==c_:
            if a==b_: A,B,C=C,A,B; a,c_=c_,a
            elif a==c_: A,B,C=B,C,A; a,c_=b_,a
            m1,m2=mid(A,B),mid(C,A); tri+=[(A,m1,m2),(m1,B,C),(m1,C,m2)]; tl+=[a,c_,c_]
        else:
            k=n0+len(e)+len(cent); cent.append((A,B,C)); m1,m2,m3=mid(A,B),mid(B,C),mid(C,A); tri+=[(A,m1,k),(A,k,m3),(B,m2,k),(B,k,m1),(C,m3,k),(C,k,m2)]; tl+=[a,a,b_,b_,c_,c_]
    ce=np.array(cent).reshape(-1,3).astype(int); v2=np.r_[v,nv,v[ce].mean(1)]; at2={k:np.concatenate([A,na[k],A[ce].mean(1)]) for k,A in at.items()}; F=np.r_[F[0],np.array(tri).reshape(-1,3)]; Q=np.r_[Q[0],np.array(tl,int)]
    return v2,F,Q,at2
at=dict(hf=hf,ao=ao,groove=groove,cloth=cloth,hn=h); li=O.argmax(1); v,f,fl,at=cut(v,f,at,li,lambda a,b,i:O[i,a]-O[i,b]); say('cut 1',len(v),len(f)); fl=ids[fl]
def smin(A,k=45.): A=np.stack(A); m=A.min(0); return m-np.log(np.exp(-k*np.clip(A-m,0,1)).sum(0))/k
def cut2(v,f,fl,at,phi,new,only=None):
    """a second cut, along phi=0: what lies on its inner side becomes `new`"""
    s=(phi>0).astype(int); K=len(v); v,f,q,at=cut(v,f,{**at,'src':np.arange(K).astype(float)},s,lambda a,b,i:np.where(a==1,phi[i],-phi[i])); return v,f,q,at
def carry(fl0,f0,f1,q):  # the region of each new triangle: that of the one it was cut from
    c0=cKDTree(V0[f0].mean(1)); return fl0[c0.query(v[f1].mean(1))[1]]
V0,f0,fl0=v,f,fl; phi=at['hf']; v,f,q,at=cut2(v,f,fl,at,phi,0); fl=carry(fl0,f0,f,q); fl[q==1]=30000; say('cut 2',len(v))
# the seat: a panel in the cloth, away from its hems and from the middle
def border(v,f,m):
    e=np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2); k=np.sort(e,1); key=k[:,0].astype(np.int64)*len(v)+k[:,1]; o=np.argsort(key,kind='stable'); s=key[o]; same=np.flatnonzero(s[1:]==s[:-1]); A,B=o[same]//3,o[same+1]//3; w=m[A]!=m[B]; return k[o[same]][w],A[w],B[w]
bp,_,_=border(v,f,(fl==30000).astype(int)); hem=cKDTree(v[bp].mean(1)); x,y,z=v.T; dh=hem.query(v)[0]; W=graph(f,len(v)); rim=np.abs(x)<1e-6
top=9.30+.10*sm(0,1,x/1.2)-.25*sm(1.2,1.8,x); inn=smin([at['hf']-.115,x-.045,top-z,(y-.10+.10*(z-8.6))*1.0,at['hf']-.02,np.hypot(x,z-7.60)-.26]); phi=np.clip(inn,-.12,.12)
V0,f0,fl0=v,f,fl; v,f,q,at=cut2(v,f,fl,at,phi,0); fl=carry(fl0,f0,f,q); fl[(q==1)&(fl==30000)]=7000; say('cut 3',len(v))
np.savez(S+f'cut-{name}.npz',v=v,f=f,fl=fl,edge=edge,**{k:at[k] for k in('ao','groove','cloth','hn')}); print(np.unique(np.where(fl<30000,fl//1000,30),return_counts=True))
