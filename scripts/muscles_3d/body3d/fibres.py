"""half-fine.npz, half-light.npz -> fin-*.npz: the hips in their shape, and fibres that run along each muscle"""
import os,sys; import numpy as np; import bpy; from mathutils import kdtree; S=__import__('os').environ['OUT']+'/'
M=np.load(S+'m.npz'); P0,n0,lab=M['P'],M['n'],np.load(S+'lab.npy'); t=kdtree.KDTree(len(P0)); [t.insert(p,i) for i,p in enumerate(P0)]; t.balance(); sm=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
def near(v,s): return np.array([t.find((s*p[0],p[1],p[2]))[1] for p in v])
for name in sys.argv[1:]:
    d=dict(np.load(S+f'half-{name}.npz')); v,f,n,g,w,h,T=(d[k].copy() for k in('v','f','n','g','w','h','T')); N=len(v); x,y,z=v.T
    e=np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2); e=np.r_[e,e[:,::-1]]; deg=np.maximum(np.bincount(e[:,0],minlength=N),1)
    def soft(a,k):
        for _ in range(k): a=.4*a+.6*(np.bincount(e[:,0],a[e[:,1]],N)/deg if a.ndim==1 else np.stack([np.bincount(e[:,0],a[e[:,1],j],N) for j in range(a.shape[1])],1)/deg[:,None])
        return a
    k=(3 if name=='fine' else 1); rim=np.abs(x)<1e-6; hot=lambda m,i:soft(m.astype(float),i*k)
    def even(v,i,up=0):
        for j in range(i):
            v=v+(.6 if not up or j%2==0 else -.62)*(np.stack([np.bincount(e[:,0],v[e[:,1],c],N) for c in range(3)],1)/deg[:,None]-v); v[rim,0]=0
        return v
    # trunks: folds and hem go, the skin around them stays; everything else only loses the grain of the triangles
    T1=hot(T>.4,8); a=sm(.06,.45,hot(T>.4,45))*sm(.02,.3,1-hot(np.isin(g,(5,6)),10)); X=even(v,140*k); v=even(v,2*k,1); v=v*(1-a[:,None])+X*a[:,None]; v[rim,0]=0; x,y,z=v.T.copy()
    # hips: from the fold up to the crest, met in the middle by a crease and a dark triangle over the sacrum
    top=8.72+.80*sm(0,1,x/1.15)-.55*sm(1.25,1.75,x); hip=((g==7)|((T>.3)&(y>.12)&(z>7.7)))&(z<top)&~np.isin(g,(5,6)); g[(g==7)|((T1>.5)&(z>7.7))]=10; g[hip]=7
    lo=(g==10)&(T1<=.5)&(z>9.3)&(z<10.6)&(x<2); near10=np.stack([hot(g==i,25) if i in(1,5,9) else np.zeros(N) for i in range(10)],1); up=lo&(near10.max(1)>.02); g[up]=near10[up].argmax(1)
    # every edge without its teeth: each point goes with most of the skin around it
    was=g.copy(); O=np.eye(11,dtype=np.float32)[g]
    for _ in range(9*k): O=.4*O+.6*np.stack([np.bincount(e[:,0],O[e[:,1],i],N) for i in range(11)],1)/deg[:,None]
    g=O.argmax(1); own=O[np.arange(N),g]; w=np.where(g==was,np.minimum(w,own+.12),own)
    inner=np.isin(g,(5,10))&(z>3.8)&(z<8.6)&(x<1.6)&(T1<.5); t5=hot(g==5,60); g[inner&(t5>.5)]=5; g[inner&(t5<=.5)&(g==5)]=10; w=np.where(inner&(g==5),np.minimum(np.maximum(w,.55),.4+1.3*np.maximum(t5-.5,0)+.08),w)
    ao=d['ao'].copy(); A=soft(ao,90*k); ao=np.where(g==7,np.maximum(ao,A),ao); hem=(a>.3)&(g==10); ao[hem]=np.maximum(ao,A)[hem]
    zone=(z>7.3)&(z<10.6)&(x<2.1)&(np.isin(g,(1,5,6,7,9))); W=np.zeros(N)
    for i in(1,5,6,7,9): m=zone&(g==i); W[m]=hot(g==i,14)[m]
    w=np.where(zone,np.where(g==7,W,np.minimum(W,np.maximum(w,.75))),w); mid=(g==7)|((y>.3)&(z>7.6)&(z<8.9)&(x<.3)); w[mid]=np.minimum(w[mid],.4+.6*np.clip(x[mid]/.17,0,1))
    dip=np.exp(-(x/.15)**2)*sm(7.7,8.0,z)*(1-sm(8.5,9.1,z))*(y>.3); full=np.clip(1-((x-.82)/.80)**2-((z-8.25)/.95)**2,0,1)*(y>.2); v[:,1]+=.17*full-.26*dip; h=soft(h,2); h=np.where(g==7,np.maximum(soft(h,60*k),.16),h); h=h-.42*dip
    cloth=np.where(g==10,sm(.25,.75,T1),0); w=np.where(g==10,.4+.6*cloth,w); T=np.zeros(N)
    # fibres
    c_=S+f'near-{name}.npy'
    if not os.path.exists(c_): np.save(c_,near(d['v'],1))
    L=lab[np.load(c_)]; fib,lon=np.zeros(N),np.zeros(N); q3=v
    x,y,z=v.T.copy(); fan=lambda m,cx,cz,k:(fib.__setitem__(m,np.arctan2(z[m]-cz,np.abs(cx-x[m])+.25)*k),lon.__setitem__(m,np.hypot(z[m]-cz,x[m]-cx)))
    line=lambda m,ax,az:(fib.__setitem__(m,-x[m]*az+z[m]*ax),lon.__setitem__(m,x[m]*ax+z[m]*az))
    for i in np.unique(L[g<10]):
        m=(L==i)&(g<10)
        if m.sum()<40: continue
        q=q3[m]-q3[m].mean(0); A=np.linalg.eigh(q.T@q)[1][:,2]; A*=1 if A[2]>0 else -1; F=n[m].mean(0); F-=F@A*A; F/=max(np.linalg.norm(F),1e-9); s=np.cross(A,F); rr=q-(q@A)[:,None]*A; R=np.median(np.linalg.norm(rr,axis=1)); rr=rr+F*R*.6; fib[m]=np.arctan2(rr@s,rr@F)*R*1.3; lon[m]=q@A
    fan(g==0,2.55,13.0,2.1); bk=g==1; fan(bk&(z>12.9)&(x<1.25),1.95,14.1,1.9); fan(bk&~((z>12.9)&(x<1.25)),2.25,13.35,2.2); c=g==9; line(c&(x<.86),0,1); line(c&(x>=.86),.80,-.60); line(g==7,.55,-.83)
    sp=bk&(x<.42)&(z<11.6); line(sp,0,1)
    fine=np.sin(fib*33+1.3*np.sin(lon*1.7+L)+.8*np.sin(fib*9.1+lon*.8))*.65+np.sin(fib*61+1.1*np.sin(lon*2.3))*.35
    mask=np.where(g<10,sm(.42,.66,w),0)*sm(.0,.14,h)*(name=='fine'); mask=soft(mask,3); amp=np.where(g==7,.0030,.0042)
    n1=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); nn=np.stack([np.bincount(f.ravel(),np.repeat(n1[:,j],3),N) for j in range(3)],1); nn=nn/np.maximum(np.linalg.norm(nn,axis=1),1e-12)[:,None]
    v=v+nn*(amp*fine*mask)[:,None]; v[rim,0]=0; n1=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); nn=np.stack([np.bincount(f.ravel(),np.repeat(n1[:,j],3),N) for j in range(3)],1); nn[rim,0]=0; nn=nn/np.maximum(np.linalg.norm(nn,axis=1),1e-12)[:,None]
    nn=soft(nn,1); nn[rim,0]=0; nn/=np.maximum(np.linalg.norm(nn,axis=1),1e-12)[:,None]
    h=h+.055*fine*mask; np.savez(S+f'fin-{name}.npz',v=v,f=f,n=nn,g=g,w=w,ao=ao,h=h,T=T); print(name,N,np.bincount(g,minlength=11))
