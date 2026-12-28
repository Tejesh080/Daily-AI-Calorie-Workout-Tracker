import cv2,numpy as np,sys,os
root='/home/user/Daily-AI-Calorie-Workout-Tracker/src/'; out=sys.argv[1]; os.makedirs(out,exist_ok=True)
lum=lambda x:(x*[.114,.587,.299]).sum(2,keepdims=True)
srgb=lambda x:(np.clip(x,0,1)**(1/2.2)*255+.5).astype(np.uint8)
def ell(w,e,soft=0):
    m=np.zeros((w*2,w*2),np.uint8); s=w*2/800; cx,cy,rx,ry=e[:4]; r=e[4] if len(e)>4 else 0
    cv2.ellipse(m,((cx*s,cy*s),(rx*2*s,ry*2*s),r),255,-1,cv2.LINE_AA); m=cv2.resize(m,(w,w),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    return cv2.GaussianBlur(m,(0,0),soft) if soft else m
def smooth(pts):  # Catmull-Rom through the traced points; the last one is the middle of the thing and only closes it
    last=pts[-1]; p=np.array(pts[:-1],float); n=len(p); o=[last]
    for i in range(n-1):
        a,b,c,d=p[max(i-1,0)],p[i],p[i+1],p[min(i+2,n-1)]
        for t in np.linspace(0,1,14,endpoint=False): o.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    return np.array(o)
def poly(w,pts,sm=True):
    m=np.zeros((w*2,w*2),np.uint8); q=(smooth(pts) if sm else np.array(pts,float))*(w*2/800)
    cv2.fillPoly(m,[np.round(q*16).astype(np.int32)],255,cv2.LINE_AA,4); return cv2.resize(m,(w,w),interpolation=cv2.INTER_AREA).astype(np.float32)/255
def light(im,food,w,cut,gain=1.,ware=.17):
    x=(im.astype(np.float32)/255)**2.2; mx=x.max(2,keepdims=True); mn=x.min(2,keepdims=True); sat=(mx-mn)/(mx+1e-4)
    F=np.maximum(food[...,None],np.clip((sat-.52)/.2,0,1))
    yy,xx=np.mgrid[:w,:w].astype(np.float32)/w
    key=np.clip(1.28-np.hypot(xx-.30,yy-.22)*(1.5 if cut else 1.22),.10 if cut else .06,1.15)[...,None]
    fd=x*1.16; g=lum(fd); fd=g+(fd-g)*1.12
    wr=(lum(x)**1.7)*np.array([.80,.92,1.0])*ware*2.0            # plates and bowls: dark stoneware, their light kept steep
    f=(fd*F+wr*(1-F))*key*np.array([.86,.97,1.07])*gain
    return f,x,sat,xx,yy
def scene(x,sat,xx,yy,w,f,a):
    pool=np.clip(1.06-np.hypot(xx-.24,yy-.16)*1.2,0,1)[...,None]**1.6
    L=lum(x); bg=(L**1.5)*pool*np.array([.115,.150,.155])*.85+np.array([.0022,.0030,.0025])
    pc=np.clip((sat-.45)/.25,0,1); bg=bg*(1-pc)+x*pool*.34*pc
    A=a[...,None]; return f*A+bg*(1-A)
def rim(a,w,deg,width,p=1.6):
    b=cv2.GaussianBlur(a,(0,0),w*width); gx=cv2.Sobel(b,cv2.CV_32F,1,0,ksize=5); gy=cv2.Sobel(b,cv2.CV_32F,0,1,ksize=5); n=np.hypot(gx,gy)+1e-6
    r=np.radians(deg); d=np.clip((-gx*np.cos(r)-gy*np.sin(r))/n,0,1)**p
    return (d*(np.clip((1-b)*2,0,1)**1.8)*a)[...,None]
W=800
CUT={
 'dal':('dishes/dal-makhani',[('e',(400,412,286,196)),('p',[(116,425),(124,460),(150,520),(205,590),(265,636),(330,660),(400,667),(480,660),(550,632),(612,575),(655,515),(678,460),(684,425),(400,380)])],(402,429,254,172)),
 'roti':('foodpics/roti',[('e',(398,444.5,350,242))],[(398,386,250,153),(398,492,264,152)]),
 'chai':('foodpics/chai',[('e',(401,251,172,96)),('p',[(230,262),(246,330),(262,480),(277,580),(296,612),(345,632),(400,637),(455,632),(503,613),(522,580),(539,480),(556,330),(572,262),(401,200)])],None),
 'ghee':('foodpics/ghee',[('e',(404,334,207,176)),('p',[(198,340),(182,378),(183,425),(200,525),(228,587),(290,633),(350,653),(400,658),(460,652),(540,627),(588,578),(610,505),(621,410),(619,378),(609,340),(404,240)])],None),
}
for n,(src,parts,food) in CUT.items():
    im=cv2.resize(cv2.imread(root+src+'.webp'),(W,W),interpolation=cv2.INTER_LANCZOS4)
    a=np.max([ell(W,p) if k=='e' else poly(W,p) for k,p in parts],0)
    a=cv2.erode(a,np.ones((3,3)))
    a=cv2.GaussianBlur(a,(0,0),.9)
    fm=np.zeros((W,W),np.float32) if food is None else np.max([ell(W,e,3) for e in (food if isinstance(food,list) else [food])],0)
    if n=='chai':  # the tea and its foam; the glass above it lets the dark through
        fm=np.maximum(ell(W,(402,306,150,93),6),poly(W,[(262,350),(275,480),(296,590),(400,604),(505,590),(527,480),(542,350),(402,300)],True))
    if n=='ghee': fm=np.maximum(ell(W,(400,350,180,136),6),poly(W,[(200,470),(225,580),(300,630),(400,645),(500,632),(580,575),(600,470),(400,500)],True))
    f,*_=light(im,fm,W,True,{'dal':1.2,'roti':.98,'chai':.92,'ghee':.62}[n],.10 if n in('chai','ghee') else .17)
    f=f+rim(a,W,218,.010)*np.array([.22,.50,.95])*.80+rim(a,W,30,.012)*np.array([.05,.80,.50])*.55
    o=np.dstack([srgb(f),(a*255).astype(np.uint8)]); ys,xs=np.where(a>.02); o=o[ys.min():ys.max()+1,xs.min():xs.max()+1]
    cv2.imwrite(f'{out}/cut-{n}.webp',o,[cv2.IMWRITE_WEBP_QUALITY,86]); print(n,o.shape[1],o.shape[0])
D={'paneer-chilla':((200,203,181,148),(203,205,160,128)),'tofu-tikka':((200,212,171,128),None),'palak-paneer':((199,208,150,130),(198,202,136,106)),
 'kadhai-paneer':((200,210,157,122),(200,220,120,94)),'sprouted-moong-salad':((200,222,164,134),(200,212,147,100)),'soya-keema':((200,215,161,136),(200,213,145,104)),
 'tandoori-chicken':((200,212,163,122),None),'basa-fish':((200,210,180,129),(198,205,150,58,-32)),'butter-chicken':((200,212,173,134),(200,220,150,113)),
 'grilled-fish':((205,206,205,150),(196,206,166,76,24)),'besan-chilla':((200,232,170,132),(200,232,152,108)),'dal-makhani':((200,218,143,116),(201,215,127,86))}
T={'roti':((199,222,175,121),(199,218,132,104)),'chai':((200,196,88,124),(200,210,76,100)),'curd':None,'almonds':((200,220,120,105),(200,200,110,75))}
def card(name,src,e,fo):
    im=cv2.resize(cv2.imread(root+src+'.webp'),(W,W),interpolation=cv2.INTER_LANCZOS4)
    d=lambda t:tuple(v*2 for v in t[:4])+tuple(t[4:])
    a=ell(W,d(e),5); fm=ell(W,d(fo),12) if fo else np.zeros((W,W),np.float32)
    f,x,sat,xx,yy=light(im,fm,W,False,1.08); f=f+rim(ell(W,d(e),1),W,218,.008)*np.array([.22,.50,.95])*.22
    return srgb(scene(x,sat,xx,yy,W,f,a))
for n,(e,fo) in D.items():
    o=card(n,'dishes/'+n,e,fo); cv2.imwrite(f'{out}/{n}.webp',cv2.resize(o,(680,680),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,82])
for n,t in T.items():
    if t: cv2.imwrite(f'{out}/{n}.webp',cv2.resize(card(n,'foodpics/'+n,*t),(240,240),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,82])
