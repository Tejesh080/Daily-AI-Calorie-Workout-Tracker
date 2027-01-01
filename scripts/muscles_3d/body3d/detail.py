"""cut-NAME.npz -> the file the app reads: hems, furrows, fibres, and what the light needs to know at each point. detail.py NAME OUT.bin"""
import os,sys,time,zlib; import numpy as np,scipy.sparse as sp; from scipy.spatial import cKDTree; from collections import deque
S=os.environ['OUT']+'/'; name=sys.argv[1]; d=np.load(S+f'cut-{name}.npz'); v,f,fl=d['v'].astype(float),d['f'],d['fl']; ao,hn=d['ao'].astype(float),d['hn'].astype(float); edge=float(d['edge']); t0=time.time()
sm=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1)); grp=np.where(fl<30000,np.minimum(fl//1000,10),11); grp[fl==1]=0; N=len(v)
def graph(f,n):
    e=np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2); e=np.r_[e,e[:,::-1]]; A=sp.csr_matrix((np.ones(len(e),np.float32),(e[:,0],e[:,1])),(n,n)); A.data[:]=1; return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1).astype(np.float32))@A
W=graph(f,N); its=lambda s:max(1,int(np.ceil(1.7*(s/edge)**2))); rim=np.abs(v[:,0])<1e-6
def soft(a,s):
    a=a.astype(np.float32)
    for _ in range(its(s)): a=.4*a+.6*(W@a)
    return a
def normals(v,f,part=None):
    c=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); n=np.stack([np.bincount(f.ravel(),np.repeat(c[:,k],3),len(v)) for k in range(3)],1); n[np.abs(v[:,0])<1e-6,0]=0; return n/np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
def borders(m):
    e=np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2); k=np.sort(e,1); key=k[:,0].astype(np.int64)*N+k[:,1]; o=np.argsort(key,kind='stable'); s=key[o]; same=np.flatnonzero(s[1:]==s[:-1]); A,B=o[same]//3,o[same+1]//3; w=m[A]!=m[B]; return k[o[same]][w],m[A][w],m[B][w]
def dist(E,A,B,own):
    """for each point how far the nearest border of its own part is, and which border point that is"""
    D=np.full(N,9.); I=np.zeros(N,int); q=(np.arange(4)+.5)/4; pts=(v[E[:,0]][:,None]*(1-q)[None,:,None]+v[E[:,1]][:,None]*q[None,:,None])
    for i in np.unique(own):
        w=(A==i)|(B==i)
        if not w.any(): continue
        T=cKDTree(pts[w].reshape(-1,3)); k=np.flatnonzero(own==i); D[k],j=T.query(v[k]); I[k]=np.repeat(E[w][:,0],4)[j]
    return D,I
# one point for each part that meets there
pair=np.unique(np.c_[f.ravel(),np.repeat(fl,3)],axis=0); key=pair[:,0].astype(np.int64)*100000+pair[:,1]
E1,A1,B1=borders(np.where(grp==7,11,grp)); shirt=grp>=11
vg=np.zeros(N,int); vg[f.ravel()]=np.repeat(np.where((grp==7)|(grp==11),1,0),3); isc=np.zeros(N,bool); isc[f[(grp==7)|(grp==11)].ravel()]=True; bare=np.zeros(N,bool); bare[f[(grp!=7)&(grp!=11)].ravel()]=True
Eh,_,_=borders(((grp==7)|(grp==11)).astype(int)); q=(np.arange(4)+.5)/4; hemp=(v[Eh[:,0]][:,None]*(1-q)[None,:,None]+v[Eh[:,1]][:,None]*q[None,:,None]).reshape(-1,3); dh=cKDTree(hemp).query(v)[0]
# distances, before anything is moved
Er,Ar,Br=borders(fl); Eg,Ag,Bg=borders(grp); P=pair[:,0]; PF=pair[:,1]; PG=np.where(PF<30000,np.minimum(PF//1000,10),11); PG[PF==1]=0
def dist2(E,A,B,own):
    D=np.full(len(P),9.); I=np.zeros(len(P),int); pts=(v[E[:,0]][:,None]*(1-q)[None,:,None]+v[E[:,1]][:,None]*q[None,:,None])
    for i in np.unique(own):
        w=(A==i)|(B==i)
        if w.any(): T=cKDTree(pts[w].reshape(-1,3)); k=np.flatnonzero(own==i); D[k],j=T.query(v[P[k]]); I[k]=np.repeat(E[w][:,0],4)[j]
    on=np.zeros(N,bool); on[E.ravel()]=True; D[on[P]&(D<edge)]=0; return D,I
e,_=dist2(Eg,Ag,Bg,PG); dr,near=dist2(Er,Ar,Br,PF); depth=soft(np.clip(-soft(hn,.06)/.15,0,1),.12)
# shape: cloth lies on the skin with a rolled hem, a muscle swells out of the furrow around it
n=normals(v,f); off=np.where(isc,.050*np.sqrt(1-(1-np.clip(dh/.055,0,1))**2),0.); m0=np.zeros(N); np.maximum.at(m0,P,np.where(PG<10,np.minimum(dr,.3),0)); near_v=np.zeros(N,int); near_v[P]=near; swell=np.where(isc,0,.022*(1-np.exp(-m0/.05))); off=off+swell; v=v+n*off[:,None]; v[rim,0]=0; v[:,0]=np.maximum(v[:,0],0)
ns=normals(v,f); skinf=(grp!=7)&(grp!=11); na=normals(v,f[~skinf]); nb=normals(v,f[skinf]); PN=np.where(((PG==7)|(PG==11))[:,None],na[P],nb[P]); same=~(isc&bare)[P]; PN[same]=ns[P][same]
# fibres: a coordinate across them (dm) and one along them
x,y,z=v[P].T; fib,lon=np.zeros(len(P)),np.zeros(len(P))
def fan(m,cx,cz,k): fib[m]=np.arctan2(z[m]-cz,np.abs(cx-x[m])+.25)*k; lon[m]=np.hypot(z[m]-cz,x[m]-cx)
def line(m,ax,az): fib[m]=-x[m]*az+z[m]*ax; lon[m]=x[m]*ax+z[m]*az
for i in np.unique(PF[PG<10]):
    m=PF==i
    if m.sum()<30: continue
    a=v[P[m]]-v[P[m]].mean(0); A=np.linalg.eigh(a.T@a)[1][:,2]; A*=1 if A[2]>0 else -1; F=PN[m].mean(0); F-=F@A*A; F/=max(np.linalg.norm(F),1e-9); s=np.cross(A,F); rr=a-(a@A)[:,None]*A; r=np.median(np.linalg.norm(rr,axis=1)); rr=rr+F*r*.6; fib[m]=np.arctan2(rr@s,rr@F)*r*1.3; lon[m]=a@A
fan(PF==1,2.55,13.0,2.1); fan(PF==1101,1.95,14.1,1.9); fan(PF==1102,1.95,14.1,1.9); bk=(PG==1)&~np.isin(PF,(1101,1102,1103)); fan(bk,2.25,13.35,2.2); line(PF==1103,0,1); c=PG==9; line(c&(PF<9800)&(x<.9),0,1); line((PF==9801)|(PF==9802),.80,-.60); line(PG==7,.62,-.78)
cl=PG==11; fib[cl]=np.arctan2(x[cl],-y[cl])*1.45; lon[cl]=z[cl]
# light: soft shadow without the dents of the model, and the furrows from the borders themselves
AO=soft(np.where(isc,np.maximum(ao,soft(ao,.5)),ao),.03); calm=soft(ao,.28); w=sm(.08,.3,m0)*(~isc); AO=AO*(1-w)+np.maximum(AO,calm)*w; AO=np.where(isc,np.clip(soft(np.maximum(ao,.72),.45),0,1),AO)
mid=np.where(PG<10,.45*np.exp(-(v[P,0]/.022)**2),0); furrow=np.where(PG<10,np.maximum(np.maximum(depth[near],.42)*np.exp(-(dr/np.where(depth[near]>.42,.050,.030))**2),mid),np.where(PG==10,np.clip(-hn[P]/.2,0,1),0)); print('ready',len(P),len(f),round(time.time()-t0,1))
# ---- packing
idx=np.searchsorted(key,f.astype(np.int64)*100000+fl[:,None]); fe=np.sort(np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2),1); k=fe[:,0].astype(np.int64)*N+fe[:,1]; o=np.argsort(k,kind='stable'); s=k[o]; sa=np.flatnonzero(s[1:]==s[:-1]); a_,b_=o[sa]//3,o[sa+1]//3; adj=[[] for _ in range(len(f))]
for p,r in zip(a_.tolist(),b_.tolist()): adj[p].append(r); adj[r].append(p)
rank=np.argsort(np.lexsort((-v[f].mean(1)[:,2],fl))) ; seen=bytearray(len(f)); order=[]
for s0 in np.lexsort((-v[f].mean(1)[:,2],fl)).tolist():
    if seen[s0]: continue
    Q=deque([s0]); seen[s0]=1; mine=fl[s0]
    while Q:
        t=Q.popleft(); order.append(t)
        for r in adj[t]:
            if not seen[r] and fl[r]==mine: seen[r]=1; Q.append(r)
new=[-1]*len(P); out=[]; ix=[]; F=idx.tolist()
for t in order:
    for p in F[t]:
        if new[p]<0: new[p]=len(out); out.append(p); ix.append(0)
        else: ix.append(len(out)-new[p])
u=np.array(out); q3=lambda a,k:np.round(a*k).astype(int); nn=PN[u]; nn=np.where((np.abs(nn).sum(1)>.1)[:,None],nn,[0,-1.,0]); oc=nn/np.abs(nn).sum(1)[:,None]; ox,oy=oc[:,0].copy(),oc[:,1].copy(); m=oc[:,2]<0; ox[m],oy[m]=(1-np.abs(oc[m,1]))*np.where(oc[m,0]>=0,1,-1),(1-np.abs(oc[m,0]))*np.where(oc[m,1]>=0,1,-1)
def var(a):
    a=np.asarray(a,np.int64); B=np.stack([(a>>(7*i))&127 for i in range(4)],1); L=1+(a>127)+(a>16383)+(a>2097151); keep=np.arange(4)<L[:,None]; B=B|np.where(np.arange(4)<(L-1)[:,None],128,0); return B[keep].astype(np.uint8).tobytes()
zz=lambda a:np.where(a>=0,2*a,-2*a-1); dl=lambda a:zz(np.diff(np.r_[0,a])); V=v[P[u]]
rows=[q3(V[:,0],1500),q3(V[:,1],1500),q3(V[:,2],1500),q3(ox,1000),q3(oy,1000),PG[u],q3(np.clip(e[u]/.4,0,1),127),q3(np.clip(AO[P[u]],0,1),127),q3(np.clip(furrow[u],0,1),63),q3(np.clip(fib[u],-16,16),1000),q3(np.clip(lon[u],-16,16),100)]
blob=var([len(u),len(order)])+b''.join(var(dl(r)) for r in rows)+var(ix); open(sys.argv[2],'wb').write(blob); print(len(u),'points',len(order),'faces of a half,',len(blob)//1024,'KB, packed',len(zlib.compress(blob,6))//1024,'KB',round(time.time()-t0,1))
