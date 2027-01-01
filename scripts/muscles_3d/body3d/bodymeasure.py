import numpy as np,heapq,time; S=__import__('os').environ['OUT']+'/'; t=time.time()
L=np.load(S+'light.npz'); P,F=L['P']*17.5,L['F']; N=len(P); E=np.unique(np.sort(np.r_[F[:,:2],F[:,1:],F[:,[0,2]]],1),axis=0); g=np.r_[E,E[:,::-1]]; deg=np.maximum(np.bincount(g[:,0],minlength=N),1)
c=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); n=np.stack([np.bincount(F.ravel(),np.repeat(c[:,k],3),N) for k in range(3)],1); n/=np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
o=np.argsort(g[:,0],kind='stable'); gi,gj=g[o,0],g[o,1]; ptr=np.r_[0,np.cumsum(np.bincount(gi,minlength=N))]
# weights by length, so that a loose and a tight mesh are smoothed the same
w=1/np.maximum(np.linalg.norm(P[gi]-P[gj],axis=1),1e-4); W=np.bincount(gi,w,N)
def soft(x,k):
    for _ in range(k): x=.35*x+.65*np.stack([np.bincount(gi,w*x[gj,j],N) for j in range(x.shape[1])],1)/W[:,None]
    return x
Lm=np.median(np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1)); print('edge',Lm); h=np.zeros(N); X=P; kk=0
for k in (10,40,140): X=soft(X,k-kk); kk=k; h+=((P-X)*n).sum(1)/Lm/k**.5
h=soft(h[:,None],3)[:,0]; print('h',np.percentile(h,[1,5,25,50,75,95,99]),time.time()-t)
np.savez(S+'m.npz',P=P,F=F,E=E,n=n,h=h,gi=gi,gj=gj,ptr=ptr)
