"""fin-NAME.npz -> end-NAME.npz: the skin beside a muscle darkens towards it, and muscles that end in a tendon fade out"""
import sys; import numpy as np; S=__import__('os').environ['OUT']+'/'; n=sys.argv[1]; k=3 if n=='fine' else 1
d=dict(np.load(S+f'fin-{n}.npz')); v,f,g,w,ao=(d[x].copy() for x in('v','f','g','w','ao')); N=len(v); z=v[:,2]; e=np.stack([f,np.roll(f,-1,1)],2).reshape(-1,2); e=np.r_[e,e[:,::-1]]; deg=np.maximum(np.bincount(e[:,0],minlength=N),1)
def soft(a,i):
    for _ in range(i): a=.4*a+.6*np.bincount(e[:,0],a[e[:,1]],N)/deg
    return a
lit=(g<10).astype(float); near=soft(lit,12*k); skin=g==10; fade=((g==8)&(z<3.5))|((g==4)&(z<11.95))|((g==1)&(z>14.35)); far=soft(fade.astype(float),14*k)
ao=np.where(skin,ao*(1-np.clip(2.1*near,0,.92)*(1-np.clip(far*3,0,1))),ao); g=np.where(fade,g+16,g)
np.savez(S+f'end-{n}.npz',**{**d,'g':g,'ao':ao}); print(n,fade.sum())
