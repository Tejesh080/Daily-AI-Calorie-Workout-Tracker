"""What the app needs beside body-light.bin so that he can move: the new skin of the armpit, and for each point four bones and their weights.
ship.py REPO, in the folder of pack.py. Read by readSkin() in src/body.worker.ts."""
import sys,numpy as np
repo=sys.argv[1]
raw=lambda n:np.frombuffer(open(n,'rb').read(),np.uint8).reshape(-1,20)
P=raw('light2.pts'); base=len(raw('light.pts')); F=np.frombuffer(open('light2.tri','rb').read(),np.uint32).reshape(-1,3).astype(int); f0=len(open('light.tri','rb').read())//12
W=np.frombuffer(open('light2.w','rb').read(),np.uint8).reshape(-1,8).astype(int); new=P[base:].copy().view(np.int16)[:,:3].astype(int); fn=F[f0:]
assert (P[:base]==raw('light.pts')).all() and len(W)==len(P)
# Each new point takes the muscle, the direction and the fibres of the edge it hangs on: straight up or down its column, at the same height.
z=np.load('light-cut.npz'); loop=z['loop']; x=z['x']; first=z['first']; side=np.load('light2.side.npy'); K,*M=np.load('light2.sheets.npy').tolist()
old=P[:base]; o16=old.view(np.int16)
col=np.zeros((len(new),8),int) # nx ny nz part fibres-across fibres-along, row, -
here={}
for i,(q,sd) in enumerate(zip(map(tuple,o16[:,:3].tolist()),side[:base].tolist())): here.setdefault((q,sd),[]).append(i)
f=F[:f0]; g=old[:,6]
from scipy.ndimage import gaussian_filter1d as gs
for at,m,s in ((0,M[0],1),(K*M[0],M[1],0)): # the arm's sheet, then the back's: rows of the same length, the first row on the edge
    print('sheet',at,m,'side',s); E=[]; G=[]; I=[]
    for c in range(m):
        q=tuple(new[at+c].tolist()); near=here.get((q,bool(s)),[])+here.get((q,not s),[]); near=[i for i in near if (g[i] in (2,3,4))==bool(s) and g[i]<10] or near
        e=o16[near][:,4:7].astype(float).mean(0); E.append(e/np.linalg.norm(e)); G.append(g[near[0]] if g[near[0]]<10 else 1); I.append(near[0])
    E=np.array(E)
    for r in range(K):
        e=gs(E,3+22*min(1,3*r/(K-1)),axis=0,mode='nearest') if r else E; e=e/np.linalg.norm(e,axis=1,keepdims=True)
        for c in range(m):
            k=at+r*m+c; deep=np.linalg.norm(new[k]-new[at+c])/1500; col[k]=[*np.round(e[c]*32767),G[c],o16[I[c],8]+deep*1000*(1 if s else -1),o16[I[c],9],r,0]
out=bytearray()
def num(x):
    while x>127: out.append(x&127|128); x>>=7
    out.append(x)
zz=lambda v:-2*v-1 if v<0 else 2*v
def steps(col):
    """Each number as the step from the one before; a 0 is followed by how many more of them come."""
    d=np.diff(np.r_[0,col]).tolist(); i=0
    while i<len(d):
        num(zz(int(d[i]))); i+=1
        if d[i-1]==0:
            k=0
            while i<len(d) and d[i]==0: k+=1; i+=1
            num(k)
num(base); num(len(new)); num(len(fn))
for k in range(3): steps(new[:,k])
for k in range(3): steps(np.round(col[:,k]/256).astype(int))
for k in (3,4,5,6): steps(col[:,k])
assert (fn>=base).all(); steps((fn-base).ravel())
b=W[:,:4].copy(); w=W[:,4:]; b[w==0]=0
for k in range(4): steps(b[:,k])
for k in (1,2,3): steps(w[:,k])
open(repo+'/src/objects/man-bones.bin','wb').write(out); print(len(out),'bytes',len(P),'points')
