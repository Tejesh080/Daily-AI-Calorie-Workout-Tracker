import numpy as np,json,zlib
from scipy.spatial import cKDTree
d=np.load('w.npz'); H,V,b=d['H'],d['V'],list(d['bones']); S={q:(np.array(a),np.array(c)) for q,a,c in json.load(open('bones.json'))['S']}
raw=lambda n:np.frombuffer(open(n+'.pts','rb').read(),dtype=np.int16).reshape(-1,10)
ORDER=['pelvis','spine','chest','neck','head','clav','armA','armB','foreA','foreB','hand','i1','i2','m1','m2','r1','r2','p1','p2','t1','t2','t3','thigh','shin','foot','toe']
sm=lambda a,c,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(c-a),0,1))
def pack(W,P,out):
    n=len(P); O=np.zeros((n,26))
    for i,q in enumerate(ORDER):
        if q in b: O[:,i]=W[:,b.index(q)]
    for q,A,B,lo,hi in(('arm',6,7,.10,.75),('fore',8,9,.15,.85)):
        a,c=S[q]; t=((P-a)@(c-a))/((c-a)@(c-a)); k=sm(lo,hi,t); w=W[:,b.index(q)]; O[:,A]=w*(1-k); O[:,B]=w*k
    o=np.argsort(-O,1)[:,:4]; w=np.take_along_axis(O,o,1); w/=w.sum(1)[:,None]; q=np.floor(w*255+.5).astype(int); q[:,0]+=255-q.sum(1); o[q==0]=0
    r=np.c_[o,q].astype(np.uint8); r.tofile(out); f=r.T.copy(); f[:,1:]=(f[:,1:].astype(int)-f[:,:-1].astype(int))%256; print(out,n,'raw',r.nbytes,'packed',len(zlib.compress(f.tobytes(),9)),'lost max',round(float((1-np.sort(O/O.sum(1)[:,None],1)[:,-4:].sum(1)).max()),3))
import scipy.sparse as sp
g=raw('light2').view(np.uint8).reshape(-1,20)[:,6]; F=np.frombuffer(open('light2.tri','rb').read(),dtype=np.uint32).reshape(-1,3)
_,first,inv=np.unique(((raw('light2')[:,:3].astype(np.int64)+40000)@np.array([1,100000,10**10]))*2+np.load('light2.side.npy'),return_index=True,return_inverse=True); f=inv[F]; N=len(first); e=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]; e=np.r_[e,e[:,::-1]]; A=sp.csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(N,N)); A.data[:]=1; A=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
h=H[first].copy(); x=V[first]; ix=lambda k:b.index(k); leg=[ix(k) for k in('thigh','shin','foot','toe')]; side=[ix(k) for k in b if k not in('pelvis','spine','chest','neck','head')]; mid=1-sm(.0,.55,x[:,0])
for k in side:
    m=h[:,k]*(mid*(x[:,2]>9.6) if k not in leg else (1-sm(0,.30,x[:,0]))*sm(7.7,8.3,x[:,2])); h[:,k]-=m; h[:,ix('pelvis' if k in leg else 'chest')]+=m
body=(x[:,2]>9.6)|(x[:,0]<2.6)
for _ in range(10): s=A@h; h=np.where(body[:,None],.45*h+.55*s,h)
H=h[inv]
pack(H,V,'light2.w')
