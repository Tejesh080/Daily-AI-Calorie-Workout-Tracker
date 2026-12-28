"""quick flat pictures of values on the skin, and which point lies under a pixel"""
import numpy as np; from PIL import Image
def look(P,n,yaw,H=1500,z0=-.1,z1=17.6,x0=-5,x1=5):
    a=np.radians(yaw); x=P[:,0]*np.cos(a)+P[:,1]*np.sin(a); y=-P[:,0]*np.sin(a)+P[:,1]*np.cos(a); f=n[:,0]*np.sin(a)-n[:,1]*np.cos(a); s=H/(z1-z0); W=int((x1-x0)*s); u=((x-x0)*s).astype(int); v=((z1-P[:,2])*s).astype(int); r=max(1,int(np.ceil(s*.022)))
    ok=(f>-.05)&(u>=r)&(u<W-r)&(v>=r)&(v<H-r); i=np.flatnonzero(ok); i=i[np.argsort(-y[i])]; ids=np.full((H,W),-1); dep=np.full((H,W),99.)
    for dv in range(-r,r+1):
        for du in range(-r,r+1):
            A=v[i]+dv,u[i]+du; q=np.full((H,W),-1); q[A]=i; d=np.where(q>=0,y[q],99.); m=d<dep-(.0 if (dv,du)==(-r,-r) else .03*(abs(dv)+abs(du)>0)); ids[m]=q[m]; dep[m]=d[m]
    return ids
def paint(ids,rgb,n,yaw,bg=(24,25,26)):
    a=np.radians(yaw); f=n[:,0]*np.sin(a)-n[:,1]*np.cos(a); up=n[:,2]; sh=.35+.55*np.clip(f,0,1)+.18*up; c=np.clip(rgb*sh[:,None],0,255); out=np.where((ids>=0)[...,None],c[ids],np.array(bg)); return Image.fromarray(out.astype('uint8'))
