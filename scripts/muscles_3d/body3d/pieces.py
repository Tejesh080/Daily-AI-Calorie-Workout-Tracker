import sys; from splat import *; from PIL import ImageDraw,ImageFont; S=__import__('os').environ['OUT']+'/'; d=np.load(S+'m.npz'); P,n,h,gj,ptr=(d[k] for k in('P','n','h','gj','ptr')); N=len(P); T=float(sys.argv[1])
par=[-1]*N; H=h.tolist(); J=gj.tolist(); R=ptr.tolist(); size=[1]*N
def find(x):
    while par[x]!=x: par[x]=par[par[x]]; x=par[x]
    return x
for v in np.argsort(-h).tolist():
    r={find(u) for u in J[R[v]:R[v+1]] if par[u]>=0}
    if not r: par[v]=v; continue
    b=max(r,key=lambda x:H[x]); par[v]=b; size[b]+=1
    for x in r:
        if x!=b and (H[x]-H[v]<T or size[x]<150): par[x]=b; size[b]+=size[x]
_,lab,c=np.unique([find(i) for i in range(N)],return_inverse=True,return_counts=True); rk=np.empty(len(c),int); rk[np.argsort(-c)]=np.arange(len(c)); lab=rk[lab.ravel()]; np.save(S+'lab.npy',lab); print(len(c))
rng=np.random.default_rng(4); col=rng.integers(70,256,(len(c),3)).astype(float); f=ImageFont.load_default(15)
def view(yaw,x0,x1,z0,z1,H=1500):
    ids=look(P,n,yaw,H,z0,z1,x0,x1); im=paint(ids,col[lab],n,yaw); q=ImageDraw.Draw(im); L=np.where(ids>=0,lab[ids],-1)
    for k in np.unique(L[L>=0]):
        y,x=np.nonzero(L==k)
        if len(y)<250: continue
        i=np.argmin((y-y.mean())**2+(x-x.mean())**2); q.text((x[i],y[i]),str(k),fill=(0,0,0),font=f,anchor='mm',stroke_width=2,stroke_fill=(255,255,255))
    return im
for name,V in (('up',[(0,-.3,4.6,8.9,15.6),(180,-.3,4.6,8.9,15.6),(90,-2,2.4,8.9,15.6)]),('low',[(0,-.3,2.6,2.5,10.2),(180,-.3,2.6,2.5,10.2),(90,-1.8,1.8,2.5,10.2),(270,-1.8,1.8,2.5,10.2)])):
    I=[view(*v,H=1050) for v in V]; q=Image.new('RGB',(sum(i.width+6 for i in I),1050)); x=0
    for i in I: q.paste(i,(x,0)); x+=i.width+6
    q.save(S+f'pieces-{name}.png'); print(q.size)
