"""Opens the armpit, where arm and back are grown together, along the border of their muscles, and gives both sides skin of their own. cut.py NAME -> NAME2.pts .tri .side.npy"""
import numpy as np,sys
name=sys.argv[1]; TOP=12.95; r=np.frombuffer(open(name+'.pts','rb').read(),dtype=np.int16).reshape(-1,10); F=np.frombuffer(open(name+'.tri','rb').read(),dtype=np.uint32).reshape(-1,3).astype(int); V=r[:,:3]/1500.; g=r.view(np.uint8).reshape(-1,20)[:,6]
fg=g[F]; armf=np.isin(fg[:,0],(2,3,4)); arm=np.zeros(len(V),bool); arm[F[armf].ravel()]=True
pos=(r[:,:3].astype(np.int64)+40000)@np.array([1,100000,10**10]); side=arm&(V[:,2]<TOP)&(V[:,2]>11.3)&(V[:,0]<2.3)
_,first,inv=np.unique(pos*2+side,return_index=True,return_inverse=True); f=inv[F]; x=V[first]; f0=f
e=np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2); k=np.sort(e,1); key=k[:,0].astype(np.int64)*len(x)+k[:,1]; u,c=np.unique(key,return_counts=True); one=np.isin(key,u[c==1]); b=e[one]; b=b[(x[b[:,0],0]>1)&(x[b[:,1],0]>1)]
nxt={}; [nxt.setdefault(p,[]).append(q) for p,q in b.tolist()]; prv={}; [prv.setdefault(q,[]).append(p) for p,q in b.tolist()]
print(name,'open edges',len(b),'z',x[b.ravel(),2].min().round(2),x[b.ravel(),2].max().round(2),'x',x[b.ravel(),0].min().round(2),x[b.ravel(),0].max().round(2))
# loops of open edges
left=set(map(tuple,b.tolist())); loops=[]
while left:
    p,q=left.pop(); L=[p,q]
    while L[-1]!=L[0]:
        n=[t for t in nxt.get(L[-1],[]) if (L[-1],t) in left]
        if not n: break
        left.remove((L[-1],n[0])); L.append(n[0])
    loops.append(L)
loops.sort(key=len); print([(len(l),l[0]==l[-1],x[l].min(0).round(2).tolist(),x[l].max(0).round(2).tolist()) for l in loops[-5:]])
np.savez(name+'-cut.npz',loop=np.array(loops[-1][:-1]),x=x,f=f,inv=inv,first=first,side=side)
if name=='light':
    L=loops[-1][:-1]; q=x[L]; n=len(L); isarm=np.zeros(len(x),bool); isarm[inv[side]]=True; ia=isarm[L]
    # the two ends: where the welded points above the cut are shared by both sides
    ends=[i for i in range(n) if not ia[i] and (ia[i-1]!=ia[(i+1)%n])]; print('turns',[(i,q[i].round(2).tolist(),bool(ia[i-1]),bool(ia[(i+1)%n])) for i in ends], 'arm',ia.sum(),'back',(~ia).sum())
    ends.sort(key=lambda i:q[i][1]); fr,bk=ends; ring=lambda a,b:[(a+i)%n for i in range((b-a)%n+1)]
    A,B=ring(fr,bk),ring(bk,fr)[::-1]; assert ia[A[5]] and not ia[B[5]]; print(len(A),len(B),'apart at most',np.abs(q[A]-q[B]).max().round(4))
    K=18; pts,tris,sd=[],[],[]; base=len(r); nr=[]; sizes=[]
    from scipy.ndimage import gaussian_filter1d as gs
    def calm(c,n): # the edge zigzags along the muscles; each row farther in follows it less closely, its two ends stay
        if n<=0: return c
        t=np.linspace(0,1,len(c))[:,None]; base_=c[0]*(1-t)+c[-1]*t; d=c-base_; return base_+gs(np.r_[-d[::-1][:-1],d,-d[::-1][1:]],n,axis=0)[len(c)-1:2*len(c)-1]
    for ch,s,nx in((A,1,-1.),(B,0,1.)):
        c=q[ch]; d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))]; t=(d/d[-1])[:,None]; T=c[0]*(1-t)+c[-1]*t; T[:,2]+=.10*np.sin(np.pi*t[:,0]); k0=base+sum(len(p) for p in pts); m=len(c)
        G=np.stack([calm(c,14*min(1,3*w))*(1-w)+T*w for w in np.linspace(0,1,K+1)]); sizes.append(m); G=np.round(G*1500)/1500; pts.append(G.reshape(-1,3)); S=np.zeros((K+1,m),bool); S[:K,1:-1]=bool(s); sd.append(S.ravel())
        a=np.arange(K)[:,None]*m+np.arange(m-1)[None]+k0; quad=np.stack([a,a+1,a+m+1,a+m],-1).reshape(-1,4); tr=np.r_[quad[:,[0,1,2]],quad[:,[0,2,3]]]
        P=np.r_[V,np.concatenate(pts)]; N=np.cross(P[tr[:,1]]-P[tr[:,0]],P[tr[:,2]]-P[tr[:,0]]); ok=np.linalg.norm(N,axis=1)>1e-9; tr=tr[ok]; N=N[ok]
        if (N[:,0].sum()>0)!=(nx>0): tr=tr[:,::-1]
        tris.append(tr); nr.append(np.tile([nx,0,0],(len(G.reshape(-1,3)),1)))
    P=np.concatenate(pts); R=np.zeros((len(P),20),np.uint8); R16=R.view(np.int16); R16[:,:3]=np.round(P*1500); R[:,6]=10; R[:,7]=254; R16[:,4:7]=np.concatenate(nr)*32767; R[:,14]=120
    np.r_[r.view(np.uint8).reshape(-1,20),R].tofile('light2.pts'); np.r_[F,*tris].astype(np.uint32).tofile('light2.tri'); np.save('light2.sheets.npy',np.array([K+1,*sizes])); np.save('light2.side.npy',np.r_[side,np.concatenate(sd)]); print('new points',len(P),'of',len(r))
