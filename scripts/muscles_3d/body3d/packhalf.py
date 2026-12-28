"""half-NAME.npz -> OUT, the file the app reads (src/body.worker.ts)"""
import sys,zlib; import numpy as np; from collections import deque
D=np.load(sys.argv[1]); v,f,n=D['v'],D['f'],D['n']; e=np.sort(np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2),1); k=e[:,0].astype(np.int64)*len(v)+e[:,1]; o=np.argsort(k,kind='stable'); s=k[o]; same=np.flatnonzero(s[1:]==s[:-1]); a,b=o[same]//3,o[same+1]//3
adj=[[] for _ in range(len(f))]
for x,y in zip(a.tolist(),b.tolist()): adj[x].append(y); adj[y].append(x)
seen=bytearray(len(f)); order=[]
for s0 in np.argsort(-v[f].mean(1)[:,2]).tolist():
    if seen[s0]: continue
    Q=deque([s0]); seen[s0]=1
    while Q:
        t=Q.popleft(); order.append(t)
        for x in adj[t]:
            if not seen[x]: seen[x]=1; Q.append(x)
new=[-1]*len(v); out=[]; idx=[]; F=f.tolist()
for t in order:
    for x in F[t]:
        if new[x]<0: new[x]=len(out); out.append(x); idx.append(0)
        else: idx.append(len(out)-new[x])
u=np.array(out); v,n=v[u],n[u]; g,w,ao,h,T=(D[x][u] for x in('g','w','ao','h','T'))
def var(a):
    a=np.asarray(a,np.int64); B=np.stack([(a>>(7*i))&127 for i in range(4)],1); L=1+(a>127)+(a>16383)+(a>2097151); keep=np.arange(4)<L[:,None]; B=B|np.where(np.arange(4)<(L-1)[:,None],128,0); return B[keep].astype(np.uint8).tobytes()
zz=lambda a:np.where(a>=0,2*a,-2*a-1); dl=lambda a:zz(np.diff(np.r_[0,a]))
oc=n/np.abs(n).sum(1)[:,None]; ox,oy=oc[:,0].copy(),oc[:,1].copy(); m=oc[:,2]<0; ox[m],oy[m]=(1-np.abs(oc[m,1]))*np.where(oc[m,0]>=0,1,-1),(1-np.abs(oc[m,0]))*np.where(oc[m,1]>=0,1,-1); R=lambda x:np.round(x).astype(int); q=lambda a:R(np.clip(a,0,1)*127)
gg=g; parts=[R(v[:,0]*1500),R(v[:,1]*1500),R(v[:,2]*1500),R(ox*1000),R(oy*1000),gg,q((w-.4)/.6),q(ao),q((h+.25)/.65)]
blob=var([len(v),len(f)])+b''.join(var(dl(x)) for x in parts)+var(idx); open(sys.argv[2],'wb').write(blob); print(len(v),'points of a half,',len(blob)//1024,'KB, packed',len(zlib.compress(blob,9))//1024,'KB')
