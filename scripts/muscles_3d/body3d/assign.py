import sys; from splat import *; import bpy; from mathutils import kdtree; S=__import__('os').environ['OUT']+'/'; d=np.load(S+'m.npz'); P,n,h,gi,gj=(d[k] for k in('P','n','h','gi','gj')); lab=np.load(S+'lab.npy'); N=len(P)
G=['chest','back','shoulders','biceps','triceps','thighs','hamstrings','hips','calves','core']
IDS=dict(chest=[6,175,198,9],back=[129,61,180,170,71,139,97,79,133,29,213,122,16,80],shoulders=[44,92,196,169,28,32,159,193],biceps=[4,181],triceps=[40,57,56,37,168,138,171],
 core=[147,106,83,161,14,91,155,219,107,126,86,132,93,13],hips=[1,123,120,5],thighs=[65,50,114,101,188,119,53,78,183,118,48,59],hamstrings=[33,54,39,158,167,42],calves=[24,26,185,157,194,30,130,25,140,200,127])
NONE=[2,87,160,90,81,205,117,70,62,166,7,45,82,142,113,38,105,154,218,110,146,163,35,51,17,102,88,27,36,19,95,73,111,85,207,136,182,144,98,46]
of=np.full(lab.max()+1,-2)
for i,g in enumerate(G): of[IDS[g]]=i
of[NONE]=-1; q=of[lab]
t=kdtree.KDTree(N); [t.insert(p,i) for i,p in enumerate(P)]; t.balance(); mir=np.array([t.find((-p[0],p[1],p[2]))[1] for p in P]); np.save(S+'mir.npy',mir); print('mirror gap',np.percentile(np.linalg.norm(P[mir]*[-1,1,1]-P,axis=1),[50,95,99]))
for _ in range(2):
    m=q[mir]
    for k in np.flatnonzero(of==-2):
        v=(lab==k); c=np.bincount(m[v]+2,minlength=12); c[0]=0
        if c.sum()>.3*v.sum(): of[k]=c.argmax()-2
    q=of[lab]
print('open',[(k,int((lab==k).sum())) for k in np.flatnonzero(of==-2)][:40]); q=np.where(q<0,-1,q); np.save(S+'grp0.npy',q)
C=np.array([[255,90,90],[90,160,255],[255,190,60],[200,110,255],[90,230,200],[150,230,70],[255,130,200],[255,240,90],[70,200,120],[255,150,60],[110,112,118]],float)
def sheet(q,out,Z=[(-.1,17.6)]):
    I=[paint(look(P,n,y,1350,x0=a,x1=b),C[q],n,y) for y,a,b in((0,-5,5),(180,-5,5),(90,-2,2.6),(35,-4,4))]; s=Image.new('RGB',(sum(i.width for i in I),1350)); x=0
    for i in I: s.paste(i,(x,0)); x+=i.width
    s.save(S+out)
if __name__=='__main__': sheet(q,'grp.png')
