'use strict';
/* global GL, rgb, Clock, still, clamp, tween, Spring, make, $, motif, damask */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// Silk, woven thread by thread: every thread catches the light by itself, words are gold wefts between the warps.

const THREAD = 1.5; // the width of a thread, in the phone's own pixels
const STRING = 5.2; // the distance between two loose threads
const BANDS = 12;

const THREADS = `
uniform vec2 uSize;uniform float uPx,uT;
const float S=${THREAD.toFixed(2)};const vec3 DARK=vec3(.33,.09,.15);
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
/* A: the warp, seen from one side and from the other. T: the gold weft. gold: where it lies on top. fine: letters too
   small for threads, laid on as gold leaf. */
vec3 weave(vec2 c,vec2 g,vec3 A,vec3 B,vec3 T,vec3 U,float gold,vec4 fine,float damask){
  vec3 n=normalize(vec3(-g*1.45,1.));
  vec2 u=c/S,id=floor(u),f=fract(u)-.5;
  float fade=clamp(uPx*S*.45-.7,0.,1.),
    rw=hash(vec2(id.x,floor(c.y/46.+hash(vec2(id.x,3.))*9.))),rf=hash(vec2(floor(c.x/46.+hash(vec2(id.y,7.))*9.),id.y));
  vec3 L=normalize(vec3(-.42,-.60,.68)),h=normalize(L+vec3(0,0,1)),L2=normalize(vec3(.75,.35,.56)),h2=normalize(L2+vec3(0,0,1));
  vec3 T1=normalize(vec3((rw-.5)*.10,1.,g.y+(rw-.5)*.16)),T2=normalize(vec3(1.,(rf-.5)*.10,g.x+(rf-.5)*.16));
  float d=max(dot(n,L),0.),d2=max(dot(n,L2),0.),a1=dot(T1,h),a2=dot(T2,h),b2=dot(T2,h2),across=max(dot(n,h),0.);
  float s1=pow(max(0.,1.-a1*a1),14.)*pow(across,22.),s2=pow(max(0.,1.-a2*a2),14.)*pow(across,16.);
  float shot=smoothstep(-.46,.46,n.x*.85-n.y*.45);
  vec3 warp=mix(B,A,shot),weft=mix(U,T,shot);
  float prof=mix(1.,.80+.30*sqrt(max(0.,1.-f.x*f.x*3.4)),fade),prof2=mix(1.,.74+.38*sqrt(max(0.,1.-f.y*f.y*3.4)),fade);
  vec3 cw=warp*(.36+.84*d+.16*d2)*prof*(.95+.10*rw)+mix(warp,vec3(1.),.45)*s1*.75;
  float tie=step(mod(id.x+id.y*2.,5.),.5);cw=mix(cw,cw*.80+weft*.05,tie*fade*.8);
  /* damask: the same silk with its threads the other way round, seen only by its light */
  vec3 cd=mix(warp,vec3(1.),.05)*(.36+.93*d+.16*d2)*prof2+mix(warp,vec3(1.),.45)*s2*.55;
  cw=mix(cw,cd,damask);
  float m=.42+1.04*pow(d,1.4)+1.35*s2*(.45+1.1*rf)+.22*pow(max(0.,1.-b2*b2),8.)*d2;
  vec3 cf=weft*m*prof2*(.90+.2*rf)+mix(weft,vec3(1.),.35)*s2*.20*(.4+rf);float tie2=step(mod(id.x*2.+id.y,7.),.5);cf=mix(cf,cf*.76,tie2*fade);
  vec3 col=mix(cw,cf,gold);
  return mix(col,fine.rgb*(.88+.22*d+.24*s2),fine.a);
}
`;

const CLOTH = `${THREADS}
uniform vec2 uShift;uniform vec3 uA,uB,uC,uD,uE,uLeaf,uS1,uS2;
uniform vec4 uForm,uBox,uFree,uWeave,uTouch,uPleat,uShuttle;
uniform sampler2D uMask,uWas,uData,uTile;
uniform int uN;uniform vec4 uBand[${BANDS}];uniform vec4 uBA[${BANDS}];uniform vec3 uBB[${BANDS}];
in vec2 vUv;out vec4 o;
float by0=-1e4,by1=1e4,soft=0.,wind=1.,phase=0.;
float along(float x){x=clamp(x/uSize.x,0.,1.)*127.;int i=int(x);return mix(texelFetch(uData,ivec2(i,0),0).r,texelFetch(uData,ivec2(min(i+1,127),0),0).r,fract(x));}
float fold(float x){float s=.5+.5*sin(x);return 1.-pow(1.-s,1.9);}
float H(vec2 p){
  vec2 q=p/390.+vec2(0,phase);float t=uT*.22*(.4+.6*wind)+uForm.z+phase;
  vec2 w=q+vec2(.20*sin(q.y*1.9+t+.8*sin(q.x*1.7-t*.6)),.12*sin(q.x*2.6-t*.9));
  float a=w.x+w.y*uForm.y,
    big=fold(a*5.1+1.1*sin(w.y*1.3+t*.7)+.6)*(.55+.45*sin(w.y*1.9+w.x*.9+.9+t*.3)),
    mid=fold(a*10.3+2.3*sin(w.y*1.9-t*.5)+2.2)*smoothstep(-.3,1.,sin(w.y*2.7-w.x*2.3+t*.4+.7)),
    thin=fold(a*21.+3.1*sin(w.y*2.9+w.x*2.)+t*.8)*smoothstep(.1,1.,sin(w.x*3.7+w.y*2.9+1.9)),
    h=(34.*big+15.*mid+5.*thin)*uForm.x*wind;
  if(soft>.5){float r=min(p.y-by0,by1-p.y)/soft;h+=soft*.95*sqrt(max(0.,1.-pow(1.-clamp(r,0.,1.),2.)));}
  if(uTouch.w!=0.){vec2 d=(p-uTouch.xy)/uTouch.z;h+=uTouch.w*exp(-dot(d,d));}
  return h;
}
/* How far inside the cloth a place is. */
float P(vec2 p){if(uPleat.y<.001)return 0.;float f=fract((p.x+6.*sin(p.y/190.+uT*.4)+3.*sin(p.y/61.-uT*.3))/uPleat.x);return uPleat.y*uPleat.x*.44*pow(max(0.,sin(3.1416*pow(f,.82))),.72);}
float inside(vec2 p){float e=along(p.x),sl=(along(p.x+3.)-along(p.x-3.))/6.;return min(min((e-p.y)/sqrt(1.+sl*sl),p.x-uBox.x),uBox.y-p.x);}
vec4 strings(vec2 p,float e){
  float len=uBox.w,y=p.y-e;if(y<-2.||y>len)return vec4(0);
  float i0=floor(p.x/${STRING.toFixed(2)}),v=y/len,shade=0.;vec4 a=vec4(0);
  for(int k=-3;k<=3;k++){
    float i=i0+float(k),x0=(i+.5)*${STRING.toFixed(2)};if(x0<uBox.x||x0>uBox.y)continue;
    float r=hash(vec2(i,1.7)),r2=hash(vec2(i,9.1));
    if(y>mix(len*(.70+.30*r),len,uFree.x))continue;
    float sway=mix(v*v*8.*sin(uT*(.9+.4*r)+r2*6.3+x0*.012),sin(3.1416*v)*(.9*sin(uT*(1.1+r)+r2*6.3)+texelFetch(uData,ivec2(int(i),1),0).r),uFree.x),
      x=x0+(r-.5)*2.4+sway,w=mix(.80,1.35,r2),dx=p.x-x,cov=clamp((w-abs(dx))*uPx+.5,0.,1.),nx=clamp(dx/w,-1.,1.);
    vec3 c=mix(uS1,uS2,step(.45,r));if(mod(i,7.)<.5)c=uC;
    c*=.50+.70*max(0.,-nx*.45+.8*sqrt(1.-nx*nx))+.42*pow(.5+.5*sin(p.y*.011+r*6.28+uT*.25+sway*.2),7.);
    c*=.55+.45*smoothstep(0.,30.,y);
    a=vec4(mix(a.rgb,c,cov),max(a.a,cov));
    float sd=p.x-7.-x;shade=max(shade,.10*exp(-sd*sd/12.));
  }
  return vec4(pow(a.rgb,vec3(1./2.2))*a.a+DARK*(1.-a.a)*shade,a.a+(1.-a.a)*shade);
}
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y)*uSize-uShift;
  float e=along(p.x),d=inside(p),in_=clamp(d*uPx+.5,0.,1.);
  vec4 acc=vec4(0);
  if(in_<1.){
    float ds=inside(p-vec2(8.,13.));
    acc=vec4(DARK,1)*uFree.y*smoothstep(-20.,10.,ds);
    if(uBox.w>.5){vec4 s=strings(p,e);acc=s+acc*(1.-s.a);}
  }
  if(in_>0.){
    vec3 A=uA,B=uB;float pat=uForm.w,line=0.;
    for(int i=0;i<uN;i++){vec4 q=uBand[i];if(p.y>=q.x&&p.y<q.y){by0=q.x;by1=q.y;soft=q.w;wind=uBA[i].w;phase=q.w>.5?float(i)*1.7:0.;}}
    float h=H(p);vec2 g=vec2(H(p+vec2(1,0))-H(p-vec2(1,0)),H(p+vec2(0,1))-H(p-vec2(0,1)))*.5,g2=vec2(P(p+vec2(1,0))-P(p-vec2(1,0)),P(p+vec2(0,1))-P(p-vec2(0,1)))*.5;
    vec2 c=p+clamp(g,-.8,.8)*11.+clamp(g2,-1.,1.)*1.2,id=floor(c/S),cell=(id+.5)*S;
    float edge=1.;
    for(int i=0;i<uN;i++){vec4 q=uBand[i];float yy=q.w>.5?p.y:cell.y;if(yy>=q.x&&yy<q.y){A=uBA[i].rgb;B=uBB[i];pat=q.z;if(q.w<.5)line=max(step(yy-q.x,S*1.6),step(q.y-yy,S*.9)*0.);else edge=1.-.42*exp(-(p.y-q.x)/9.);}}
    /* letters: old rows until the shuttle has been there */
    float to=uWeave.x+(uWeave.y-uWeave.x)*uWeave.z;
    vec2 way=vec2(c.x,cell.y);vec3 w=cell.y<to?texture(uMask,way/uSize).rgb:texture(uWas,way/uSize).rgb,f=c.y<to?texture(uMask,c/uSize).rgb:texture(uWas,c/uSize).rgb;
    float gold=smoothstep(.35,.65,w.r),dark=clamp(w.b/max(w.r,.02),0.,1.),leaf=smoothstep(.12,.88,f.g),deep=clamp(f.b/max(f.g,.02),0.,1.);
    /* the hem runs around every free side */
    float dc=d;vec3 T=mix(uC,uE,dark*step(.01,gold)),U=mix(uD,uE*.55,dark*step(.01,gold));
    if(uBox.z>.5&&dc<uBox.z){float k=dc/uBox.z;float zig=step(abs(fract((p.x+p.y)/11.)-.5)*2.,clamp((k-.34)/.36,0.,1.));gold=k<.16||(k>.26&&k<.34)||(k>.34&&k<.72&&zig>.5)||(k>.80&&k<.92)?1.:gold;if(k>=.16&&k<=.26)gold=0.;T=uC;U=uD;}
    if(line>.5){gold=1.;T=uC;U=uD;}
    vec3 tl=texture(uTile,cell/(S*192.)).rgb;
    float damask=pat<.5?0.:pat<1.5?tl.r:pat<2.5?tl.g:pat<3.5?tl.b:step(mod(id.x,12.),4.);
    g+=clamp(g2,-1.5,1.5);
    vec3 col=weave(c,g,A,B,T,U,gold,vec4(mix(uLeaf,uE,deep),leaf),smoothstep(.4,.6,damask)*(1.-gold)*uFree.z);
    float under=texture(uMask,(c-vec2(1.6,2.4))/uSize).r;col*=1.-.26*under*(1.-gold)*step(c.y,to);
    col*=mix(.60,1.,smoothstep(-4.,20.,h/max(uForm.x*wind,.35)))*edge*(1.-.5*uPleat.y*(1.-smoothstep(0.,.34*.44*uPleat.x,P(p))));
    /* a bright row where the shuttle is */
    if(uWeave.z>0.&&uWeave.z<1.)col+=uC*.22*exp(-abs(c.y-to)/1.6);
    acc=mix(acc,vec4(pow(max(col,0.),vec3(1./2.2)),1.),in_);
  }
  if(uShuttle.w>.01){
    vec2 q=p-uShuttle.xy;q.x*=uShuttle.z;float L=46.,s2=abs(q.x-6.*uShuttle.z)/L,sh=9.*(1.-pow(min(s2,1.),2.3))-abs(q.y-10.);
    acc=mix(acc,vec4(0,0,0,1),.34*smoothstep(-6.,5.,sh)*step(s2,1.)*uShuttle.w);
    float a=abs(q.x)/L,hh=9.*(1.-pow(min(a,1.),2.3)),cv=clamp((hh-abs(q.y))*uPx+.5,0.,1.)*step(a,1.)*uShuttle.w,ny=clamp(q.y/max(hh,.4),-1.,1.);
    vec3 wood=mix(vec3(.50,.17,.05),vec3(.27,.075,.02),.5+.5*sin(q.x*.21+4.*sin(q.y*.5+q.x*.03)));
    wood*=.45+.9*max(0.,-ny*.6+.75*sqrt(1.-ny*ny));wood+=vec3(1.,.85,.6)*.55*pow(max(0.,1.-abs(ny+.45)),9.);
    if(abs(q.x)<18.&&abs(q.y)<3.9){float k=fract(q.x/2.1);wood=uA*(.45+.8*sqrt(1.-pow(q.y/4.2,2.)))*(.72+.4*k);}
    if(a>.90)wood=vec3(.95,.62,.22)*(.5+.7*(1.-abs(ny+.2)));
    acc=mix(acc,vec4(pow(wood,vec3(1./2.2)),1.),cv);
  }
  o=acc;
}`;

/* what is behind: a quiet wall in soft light, or the picture from before while the next silk comes down over it */
const GROUND = `uniform vec2 uSize;uniform vec3 uG1,uG2;uniform sampler2D uBack;uniform float uOld;in vec2 vUv;out vec4 o;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec2 p=vec2(vUv.x,1.-vUv.y);vec3 c=mix(uG1,uG2,smoothstep(0.,1.,p.y+.25*(p.x-.5)));c*=1.+.07*exp(-dot((p-vec2(.2,.45))*vec2(1.2,1.7),(p-vec2(.2,.45))*vec2(1.2,1.7))*3.);
c=pow(c,vec3(1./2.2))+(hash(p*uSize)-.5)/200.;o=vec4(uOld>0.?mix(c,texture(uBack,vUv).rgb,uOld):c,1);}`;

/* the gold border at the foot: one presses here */
const BORDER = `${THREADS}
uniform vec4 uBar,uBtn;uniform vec3 uGold1,uGold2,uLine,uA,uB,uC;uniform vec2 uSink;
in vec2 vUv;out vec4 o;
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y)*uSize;vec4 acc=vec4(0);
  vec2 id=floor(p/S),cell=(id+.5)*S;
  if(uBar.y>uBar.x){
    float top=uBar.x,y=cell.y-top,tri=(1.-abs(fract((cell.x-uSize.x*.5)/20.4)-.5)*2.)*15.,low=uBar.z>.5?(1.-abs(fract((cell.x-uSize.x*.5)/20.4)-.5)*2.)*15.:0.,d=min(y+tri,uBar.y+low-cell.y);
    float ds=min(p.y-top+9.-13.,uBar.z>.5?uBar.y+9.-p.y+8.:99.);
    acc=vec4(DARK,1)*.34*smoothstep(-24.,8.,ds)*step(p.y,uBar.y+26.);
    if(d>0.){
      float t=uT*.16,a=p.x/390.;
      vec2 g=vec2(.20*cos(a*7.+t)+.10*cos(a*17.-t*1.7+p.y*.02),.10*sin(a*5.+t)-uSink.x*.35*smoothstep(26.,0.,y));
      float yb=uBar.y-cell.y,line=0.,gold=1.;
      if(y>5.&&y<8.4)gold=0.;if(y>11.6&&y<13.4)gold=0.;if(uBar.z>.5&&((yb>5.&&yb<8.4)||(yb>11.6&&yb<13.4)))gold=0.;
      if(y<0.&&tri+y>4.&&y>-5.&&abs(fract((cell.x-uSize.x*.5)/20.4)-.5)<.13)gold=0.;
      vec3 col=weave(p,g,uLine,uLine*.6,uGold1,uGold2,gold,vec4(0),0.);
      col*=1.-.22*uSink.x;acc=vec4(pow(max(col,0.),vec3(1./2.2)),1.);
    }
  }
  if(uBtn.z>1.){
    vec2 q=p-uBtn.xy;float R=uBtn.z,r=length(q),k=r/R,sh=length(q-vec2(5.,9.+uBtn.w*-5.));
    acc=mix(acc,vec4(0,0,0,max(acc.a,1.)),.42*smoothstep(R+13.,R-9.,sh)*step(R-1.,r));
    float cv=clamp((R-r)*uPx+.5,0.,1.);
    if(cv>0.){
      float z=sqrt(max(0.,1.-k*k*.90));vec2 g=q/R/max(z,.28)*(.92-.4*uBtn.w);
      vec2 c=q*(1.+.10*k*k)+vec2(500.);
      vec2 s=q/6.6,ci=floor(s+.5),cf=s-ci;float on=step(abs(ci.x),2.)*step(abs(ci.y),.1)+step(abs(ci.y),2.)*step(abs(ci.x),.1);
      float x1=smoothstep(.17+.07,.17-.05,abs(cf.x-cf.y)*.72),x2=smoothstep(.17+.07,.17-.05,abs(cf.x+cf.y)*.72),in2=step(max(abs(cf.x),abs(cf.y)),.52);
      float st=clamp(on,0.,1.)*in2*max(x1,x2);
      vec3 col=weave(c,g,uA,uB,uC,uC,0.,vec4(uC*(x1>.5?1.08:.92),st),0.);
      col*=.72+.28*smoothstep(1.,.72,k);
      acc=mix(acc,vec4(pow(max(col,0.),vec3(1./2.2)),1.),cv);
    }
  }
  o=acc;
}`;

/* one ribbon for every day: the longer, the more was eaten */
const DAYS_SHOWN = 14;
const RIBBONS = `${THREADS}
uniform float uTop,uLen[${DAYS_SHOWN}];uniform vec3 uA,uB,uHotA,uHotB,uNowA,uNowB,uC,uD;uniform float uGoal;uniform vec2 uShift;in vec2 vUv;out vec4 o;
/* inside one ribbon: how far to its nearest side, and where on it */
float ribbon(vec2 p,out float j,out float u,out float down){
  float w=uSize.x/${DAYS_SHOWN}.;down=p.y-uTop;
  j=clamp(floor(p.x/w),0.,${DAYS_SHOWN - 1}.);
  float len=uLen[int(j)],sway=2.6*sin(uT*.9+j*1.9+p.y*.011)*clamp(down/260.,0.,1.);
  u=(p.x-(j+.5)*w-sway)/w;
  return min(.42*w-abs(u)*w,(len-abs(u)*w*.75-down)*.8);
}
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y)*uSize-uShift;vec4 acc=vec4(0);float j,u,down;
  if(p.y>uTop-4.){
    float ds=ribbon(p-vec2(5.,8.),j,u,down);
    acc=vec4(DARK,1)*.26*smoothstep(-7.,4.,ds)*step(0.,down);
    float d=ribbon(p,j,u,down),cv=clamp(d*uPx+.5,0.,1.);
    if(cv>0.){
      float len=uLen[int(j)],t=uT*.5,a=p.y*.021+j*2.3+t;
      vec2 g=vec2(u*1.15+.22*sin(a*1.7)+.16*sin(a*.6+1.),.26*cos(a)+.12*sin(a*2.3));
      vec3 A=uA,B=uB;if(j>${DAYS_SHOWN - 2}.5){A=uNowA;B=uNowB;}else if(len>uGoal-uTop){A=uHotA;B=uHotB;}
      float gold=step(d,1.8)+step(2.*abs(d-6.5),2.4)*step(.05,down/len-.75);
      vec3 col=weave(p+g*3.,g,A,B,uC,uD,clamp(gold,0.,1.),vec4(0),0.);
      col*=.62+.38*smoothstep(0.,26.,down);
      acc=mix(acc,vec4(pow(max(col,0.),vec3(1./2.2)),1.),cv);
    }
  }
  o=acc;
}`;

/* a food: a spool of its silk, lying there with its figure on it */
const SPOOL = `uniform vec2 uSize;uniform float uPx,uSpin;uniform vec3 uA,uB,uGold;uniform sampler2D uPics;uniform vec4 uCell;in vec2 vUv;out vec4 o;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
void main(){
  vec2 p=vec2(vUv.x-.5,.5-vUv.y)*uSize;float s=uSize.y/3.,px=uPx*s;vec2 u=p/s;
  float sh=min(box(u-vec2(.20,.32),vec2(.80,1.),.1),1.);
  vec4 acc=vec4(0,0,0,.30*smoothstep(.34,-.20,sh));
  float fl=box(vec2(u.x,abs(u.y)-.90),vec2(.82,.115),.07),cv=clamp(-fl*px+.5,0.,1.);
  if(cv>0.){
    float n=clamp(u.x/.82,-1.,1.),v=sin(u.x*17.+3.*sin(u.x*5.+u.y))*.5+.5;
    vec3 c=mix(vec3(.60,.29,.11),vec3(.36,.145,.045),v*.7);
    c*=.30+.95*max(0.,-n*.42+.80*sqrt(1.-n*n));c+=vec3(1.,.8,.55)*.30*pow(max(0.,1.-abs(n+.42)*1.7),3.);
    c*=1.-.38*smoothstep(.02,.115,(u.y<0.?u.y+.90:u.y-.90));
    acc=mix(acc,vec4(pow(c,vec3(1./2.2)),1.),cv);
  }
  float w=.62+.055*(1.-pow(u.y/.79,2.)),d=min(w-abs(u.x),.79-abs(u.y)),cb=clamp(d*px+.5,0.,1.);
  if(cb>0.){
    float n=clamp(u.x/w,-1.,1.),z=sqrt(max(0.,1.-n*n)),k=(u.y*s+n*1.4+.5*sin(u.x*9.+floor(u.y*4.)))/2.1,row=floor(k),f=fract(k)-.5,rnd=hash(vec2(row,3.)),fade=clamp(uPx*2.1*.45-.7,0.,1.);
    float lit=max(0.,-n*.42+.80*z),sheen=pow(max(0.,1.-abs(n+.36+.10*(rnd-.5))*1.5),3.);
    float prof=mix(1.,.66+.44*sqrt(max(0.,1.-f*f*3.6)),fade);
    vec3 c=mix(uB,uA,smoothstep(.75,-.55,n))*(.20+.98*lit)*prof*(.92+.16*rnd)+mix(uA,vec3(1),.5)*sheen*.42*(.5+rnd);
    float a=asin(n)+uSpin;a=mod(a+3.1416,6.2832)-3.1416;vec2 q=vec2(a/1.62,u.y/1.06)+.5;
    if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){
      float m=smoothstep(.35,.65,texture(uPics,uCell.xy+q*uCell.zw).r);
      vec3 g=uGold*(.24+1.02*lit+1.1*sheen*(.4+rnd))*mix(1.,.72+.36*sqrt(max(0.,1.-f*f*3.6)),fade);
      c=mix(c,g,m);
    }
    c*=1.-.45*smoothstep(.70,.79,abs(u.y));
    acc=mix(acc,vec4(pow(max(c,0.),vec3(1./2.2)),1.),cb);
  }
  o=acc;
}`;

/** Letters and motifs of one cloth: what is there now, and what was there before until it is woven over. */
class Mask {
  constructor(house) {
    Object.assign(this, { house, items: [], u: 1, y0: 0, y1: 1, w: 0, h: 0 });
    this.c = document.createElement('canvas');
    this.x = this.c.getContext('2d', { willReadFrequently: true });
  }
  size(W, H) {
    const k = clamp(this.house.px, 1, 1.75),
      w = Math.round(W * k),
      h = Math.round(H * k);
    if (this.w === w && this.h === h) return;
    Object.assign(this, { W, H, k, w, h });
    this.c.width = w;
    this.c.height = h;
    if (this.house.ok) {
      const g = this.house.gl.g;
      for (const t of [this.tex, this.was]) if (t) g.deleteTexture(t);
      [this.tex, this.was] = [0, 1].map(() => {
        const t = this.house.gl.texture();
        g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, w, h);
        return t;
      });
    }
    const all = this.items;
    this.items = [];
    this.set(all, { quick: true });
  }
  free() {
    if (this.house.ok) for (const t of [this.tex, this.was]) if (t) this.house.gl.g.deleteTexture(t);
    this.tex = this.was = null;
    this.w = this.h = 0;
    this.c.width = this.c.height = 1;
  }
  /** The room an item takes: [left, top, right, bottom]. */
  box(i) {
    if (i.icon || i.arrow) return [i.x - i.size / 2 - 2, i.y - i.size / 2 - 2, i.x + i.size / 2 + 2, i.y + i.size / 2 + 2];
    const s = i.size,
      w = (i.wide ?? s * 0.62 * i.t.length) + 8;
    if (i.turn) return [i.x - s, i.y - w / 2, i.x + s, i.y + w / 2];
    const x = i.align === 'center' ? i.x - w / 2 : i.align === 'right' ? i.x - w : i.x;
    return [x - 6, i.y - s * 0.95, x + w + 6, i.y + s * 0.42];
  }
  draw(i, x = this.x, ink = '') {
    const tone = Math.round((i.tone || 0) * 255);
    x.fillStyle = x.strokeStyle = ink || (i.fine ? `rgb(0,255,${tone})` : `rgb(255,0,${tone})`);
    if (i.icon) return motif(x, i.icon, i.x, i.y, i.size);
    if (i.arrow) {
      const a = { '>': 0, v: 1, '<': 2, '^': 3 }[i.arrow] * (Math.PI / 2),
        at = (u, v) => [i.x + (u * Math.cos(a) - v * Math.sin(a)) * i.size, i.y + (u * Math.sin(a) + v * Math.cos(a)) * i.size];
      x.beginPath();
      for (const q of [at(0.42, 0), at(-0.36, -0.48), at(-0.36, 0.48)]) x.lineTo(...q);
      return x.fill();
    }
    x.font = `${i.weight || 800} ${i.size}px Eczar`;
    x.textAlign = i.align || 'left';
    x.textBaseline = 'alphabetic';
    x.fontKerning = 'normal';
    x.letterSpacing = i.fine ? '0px' : `${(-0.012 * i.size).toFixed(2)}px`;
    if (!i.turn) return this.line(i.t, i.x, i.y, i.size, i.align);
    x.save();
    x.translate(i.x, i.y);
    x.rotate(i.turn);
    x.textAlign = 'center';
    x.fillText(i.t, 0, i.size * 0.3);
    x.restore();
  }
  /** One line. The full stop of this face stands too far away from its numbers. */
  line(t, X, y, size, align, only) {
    const { x } = this,
      cut = /^\d+\.\d/.test(t) ? t.indexOf('.') : -1;
    x.textAlign = 'left';
    const parts = cut < 0 ? [t] : [t.slice(0, cut), t.slice(cut, cut + 1), t.slice(cut + 1)],
      wide = parts.map((p, k) => x.measureText(p).width - (k < parts.length - 1 ? size * 0.075 : 0)),
      all = wide.reduce((a, b) => a + b, 0);
    if (only) return all;
    let at = align === 'center' ? X - all / 2 : align === 'right' ? X - all : X;
    parts.forEach((p, k) => {
      x.fillText(p, at, y);
      at += wide[k];
    });
  }
  /** Fits a line into its room. */
  fit(i) {
    if (i.icon || i.arrow || i.fitted) return i;
    const { x } = this;
    x.font = `${i.weight || 800} ${i.size}px Eczar`;
    x.letterSpacing = i.fine ? '0px' : `${(-0.012 * i.size).toFixed(2)}px`;
    const w = this.line(i.t, 0, 0, i.size, 'left', true);
    i.wide = w;
    if (i.max && w > i.max) {
      i.size *= i.max / w;
      i.wide = i.max;
    }
    i.fitted = true;
    return i;
  }
  /** New words. They are woven row by row from the top, or simply there with `quick`. */
  set(items, { quick, dur = 0.9, delay = 0 } = {}) {
    items = items.filter((i) => i && (i.icon || i.arrow || i.t)).map((i) => ({ ...i }));
    if (!this.w || !this.x) return void (this.items = items);
    const { x, k } = this;
    x.setTransform(k, 0, 0, k, 0, 0);
    items.forEach((i) => this.fit(i));
    const key = (i) => JSON.stringify(i),
      old = new Set(this.items.map(key)),
      now = new Set(items.map(key)),
      moved = [...this.items.filter((i) => !now.has(key(i))), ...items.filter((i) => !old.has(key(i)))];
    if (!moved.length) return;
    const b = moved.map((i) => this.box(i)).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]),
      L = clamp(Math.floor(b[0] * k), 0, this.w - 1),
      T = clamp(Math.floor(b[1] * k), 0, this.h - 1),
      R = clamp(Math.ceil(b[2] * k), L + 1, this.w),
      B = clamp(Math.ceil(b[3] * k), T + 1, this.h);
    this.items = items;
    quick ||= still.matches;
    if (!quick && this.house.ok) {
      this.quick(1);
      [this.tex, this.was] = [this.was, this.tex];
    }
    x.save();
    x.setTransform(1, 0, 0, 1, 0, 0);
    const all = quick ? [L, T, R - L, B - T] : [0, 0, this.w, this.h];
    x.beginPath();
    x.rect(...all);
    x.clip();
    x.fillStyle = '#000';
    x.fillRect(...all);
    x.setTransform(k, 0, 0, k, 0, 0);
    for (const i of items) {
      const c = this.box(i);
      if (quick && (c[2] * k < L || c[0] * k > R || c[3] * k < T || c[1] * k > B)) continue;
      this.draw(i);
    }
    x.restore();
    if (!this.house.ok) return;
    const g = this.house.gl.g;
    g.bindTexture(g.TEXTURE_2D, this.tex);
    g.texSubImage2D(g.TEXTURE_2D, 0, all[0], all[1], g.RGBA, g.UNSIGNED_BYTE, x.getImageData(...all));
    if (quick) return;
    Object.assign(this, { y0: b[1] - 4, y1: b[3] + 4, u: 0.0001 });
    tween(this, dur, (v) => (this.u = clamp(v, 0.0001, 1)), { delay, curve: (v) => v, end: () => (this.u = 1) });
  }
  quick() {
    stop(this);
    this.u = 1;
  }
}

/** A length of silk: its two colours, the light it throws, its folds, its sides and what is woven into it. */
class Cloth {
  constructor(house, opt = {}) {
    Object.assign(this, { house, bands: [], pat: 1, dir: 0.3, seed: Math.random() * 6, hem: 16, held: 0, show: 0.55, shade: 0.34, tone: 0, dark: '#5A1030', edge: null, on: true, y: 0, x: 0, shuttle: [0, 0, 1, 0] }, opt);
    this.gain = new Spring(opt.gain ?? 0.9, 0.9, 0.75);
    this.left = new Spring(opt.left ?? -30, 1.1, 0.82);
    this.right = new Spring(opt.right ?? 2000, 1.1, 0.82);
    this.loose = new Spring(opt.loose ?? 0, 1.4, 0.9);
    this.pleat = new Spring(0, 1.2, 0.8); // how deep the pleats are, 0 to 1
    this.pleats = new Spring(8, 1.2, 0.9); // and how many
    this.slide = 0;
    this.mask = new Mask(house);
    this.words = [];
    this.p = make('<p hidden></p>');
    $('#said').append(this.p);
    house.all.add(this);
  }
  tick(dt) {
    for (const k of ['gain', 'left', 'right', 'loose', 'pleat', 'pleats']) this[k].step(dt);
    for (const b of this.bands) {
      for (const k of ['y0', 'y1', 'soft', 'wind']) b[k].step(dt);
    }
  }
  set(items, opt) {
    this.words = items.filter((i) => i && i.t);
    const all = this.words.map((i) => i.t).join(' ');
    if (all !== this.p.textContent) this.p.textContent = all;
    this.mask.size(this.house.W, this.house.H);
    this.mask.set(items, opt);
    if (!this.house.ok) this.flat(items);
  }
  /** Plain colours and plain words. */
  flat(items) {
    const deep = { 0: this.leaf || '#FFF1D2', 1: this.dark },
      wide = this.house.W,
      pics = make('<canvas></canvas>'),
      x = pics.getContext('2d');
    pics.width = wide * 2;
    pics.height = this.house.H * 2;
    x.scale(2, 2);
    for (const i of items) if (i && !i.t) this.mask.draw(i, x, deep[Math.round(i.tone || 0)]);
    this.p.replaceChildren(
      ...this.bands.map((b) => {
        const i = make('<i></i>');
        i.style.cssText = `top:${b.y0.to}px;height:${Math.max(0, b.y1.to - b.y0.to)}px;background:linear-gradient(100deg,${b.hex.join()})`;
        return i;
      }),
      ...this.words.map((w) => {
        const s = make('<span></span>'),
          size = this.mask.fit({ ...w }).size;
        s.textContent = w.t;
        s.style.cssText = `font-size:${size}px;color:${deep[Math.round(w.tone || 0)]};top:${w.y - size * 0.8}px;${w.turn ? `left:${w.x}px;translate:-50% 0;rotate:${w.turn}rad` : w.align === 'right' ? `right:${wide - w.x}px` : w.align === 'center' ? `left:${w.x}px;translate:-50% 0` : `left:${w.x}px`}`;
        return s;
      }),
      pics,
    );
    this.p.style.clipPath = `inset(0 ${Math.max(0, wide - this.right.to)}px 0 ${Math.max(0, this.left.to)}px)`;
    this.p.style.background = `linear-gradient(120deg,${this.A},${this.B})`;
  }
}
/** A stripe of another silk in a cloth, or a folded silk of its own if `soft` is more than nothing. */
const band = (y0, y1, a, b, { pat = 0, soft = 0, wind = 1 } = {}) => ({ y0: new Spring(y0, 1.5, 0.86), y1: new Spring(y1, 1.5, 0.86), a: rgb(a), b: rgb(b), hex: [a, b], pat, soft: new Spring(soft, 1.5, 0.9), wind: new Spring(wind, 1, 0.9) });

/** The loose threads can be plucked: each swings by itself and comes to rest. */
class Strings {
  constructor() {
    this.a = new Float32Array(128);
    this.v = new Float32Array(128);
  }
  pluck(x, by) {
    const i = Math.floor(x / STRING);
    if (i < 0 || i > 127 || still.matches) return;
    this.v[i] += by;
  }
  tick(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)),
      h = dt / n;
    for (let k = 0; k < n; k++)
      for (let i = 0; i < 128; i++) {
        if (!this.v[i] && !this.a[i]) continue;
        this.v[i] += (-this.a[i] * (3000 + 14 * i) - this.v[i] * 3.4) * h;
        this.a[i] += this.v[i] * h;
        if (Math.abs(this.a[i]) < 0.02 && Math.abs(this.v[i]) < 1) this.a[i] = this.v[i] = 0;
      }
  }
}

class Loom {
  constructor(canvas) {
    this.gl = new GL(canvas);
    this.ok = !!this.gl.g;
    this.all = new Set();
    this.W = 390;
    this.H = 844;
    this.px = 1;
    if (!this.ok) return;
    const g = this.gl.g;
    this.cloth = this.gl.program(CLOTH);
    this.ground = this.gl.program(GROUND);
    this.border = this.gl.program(BORDER);
    this.spools = this.gl.program(SPOOL);
    this.ribbons = this.gl.program(RIBBONS);
    this.data = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, this.data);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
    g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, 128, 2);
    // the patterns of the damask, one in each colour
    this.tile = this.gl.texture();
    const c = damask(192);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.REPEAT);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
  size(W, H, px) {
    Object.assign(this, { W, H, px });
    this.gl.canvas.width = Math.round(W * px);
    this.gl.canvas.height = Math.round(H * px);
    for (const c of this.all) if (c.mask.w) c.mask.size(W, H);
    if (!this.ok) return;
    for (const t of this.rooms || []) t.free();
    this.rooms = [0, 1].map(() => this.gl.target(this.gl.canvas.width, this.gl.canvas.height, this.gl.g.RGBA8));
    this.gl.into(null);
  }
  /** Draws into the spare room and keeps that as the picture from before. */
  keep(draw) {
    this.gl.into(this.rooms[1]);
    draw();
    this.rooms.reverse();
    this.gl.into(null);
  }
  /** One cloth over what is there. */
  put(c, [sx, sy], strings) {
    if (!c.on || !this.ok) return;
    const g = this.gl.g,
      { W, H, px } = this,
      d = this.data32 || (this.data32 = new Float32Array(1024)),
      n = Math.min(BANDS, c.bands.length);
    for (let i = 0; i < 128; i++) {
      d[i * 4] = c.edge ? c.edge((i / 127) * W, i / 127) : H + 40;
      d[512 + i * 4] = strings ? strings.a[i] : 0;
    }
    g.activeTexture(g.TEXTURE0 + 2);
    g.bindTexture(g.TEXTURE_2D, this.data);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 128, 2, g.RGBA, g.FLOAT, d);
    c.mask.size(W, H);
    const m = c.mask;
    this.cloth.use({
      uSize: [W, H],
      uPx: px,
      uT: still.matches ? 3 : Clock.t,
      uShift: [sx + c.x, sy + c.y],
      uA: rgb(c.A),
      uB: rgb(c.B),
      uC: rgb(c.C || '#FFE29A'),
      uD: rgb(c.D || '#FFB93E'),
      uE: rgb(c.dark),
      uLeaf: rgb(c.leaf || '#FFF4DC'),
      uS1: rgb(c.S || c.A),
      uS2: rgb(c.S2 || c.B),
      uForm: [c.gain.v, c.dir, c.seed, c.pat],
      uBox: [c.left.v, Math.min(c.right.v, W + 30), c.hem, c.loose.v],
      uFree: [c.held, c.shade, c.show, 0],
      uWeave: m.u < 1 ? [m.y0, m.y1, m.u, 0] : [0, 1e5, 1, 0],
      uTouch: c.touch ? [c.touch.x.v, c.touch.y.v, 74, c.touch.s.v] : [0, 0, 1, 0],
      uPleat: [W / Math.max(1, c.pleats.v), c.pleat.v, c.gather || 0, 0],
      uShuttle: c.shuttle,
      uMask: { tex: m.tex, unit: 0 },
      uWas: { tex: m.was, unit: 1 },
      uData: { tex: this.data, unit: 2 },
      uTile: { tex: this.tile, unit: 3 },
    });
    const at = (name) => g.getUniformLocation(this.cloth.p, name);
    this.at ||= { n: at('uN'), band: at('uBand'), a: at('uBA'), b: at('uBB') };
    g.uniform1i(this.at.n, n);
    if (n) {
      const list = c.bands.slice(0, n);
      g.uniform4fv(this.at.band, list.flatMap((b) => [b.y0.v, b.y1.v, b.pat, b.soft.v]));
      g.uniform4fv(this.at.a, list.flatMap((b) => [...b.a, b.wind.v]));
      g.uniform3fv(this.at.b, list.flatMap((b) => b.b));
    }
    this.gl.quad();
  }
  back(g1, g2, old) {
    this.ground.use({ uSize: [this.W, this.H], uG1: g1, uG2: g2, uOld: old, uBack: { tex: this.rooms[0].tex, unit: 0 } });
    this.gl.quad();
  }
  gold(bar, btn, colours) {
    this.border.use({ uSize: [this.W, this.H], uPx: this.px, uT: still.matches ? 3 : Clock.t, uBar: bar, uBtn: btn, uSink: [colours.sink || 0, 0], uGold1: rgb('#FFE0A0'), uGold2: rgb('#DDA144'), uLine: colours.line, uA: colours.a, uB: colours.b, uC: rgb('#FFF6E4') });
    this.gl.quad();
  }
  /** Two weeks of food, hanging from a height. */
  days(top, lengths, goal, at) {
    const [a, b, hotA, hotB, nowA, nowB] = ['#C6DBFF', '#8FA4EE', '#FF8FB0', '#D2265F', '#FFE3AE', '#F0A35A'].map(rgb);
    this.ribbons.use({ uSize: [this.W, this.H], uPx: this.px, uT: still.matches ? 3 : Clock.t, uShift: at, uTop: top, uGoal: goal, uA: a, uB: b, uHotA: hotA, uHotB: hotB, uNowA: nowA, uNowB: nowB, uC: rgb('#FFE6A6'), uD: rgb('#E0A03A') });
    this.rib ??= this.gl.g.getUniformLocation(this.ribbons.p, 'uLen');
    this.gl.g.uniform1fv(this.rib, lengths);
    this.gl.quad();
  }
  /** The figures of the foods on the spools, all in one picture. */
  pictures(names) {
    const key = names.join();
    if (key === this.names) return;
    this.names = key;
    const c = document.createElement('canvas'),
      x = c.getContext('2d'),
      n = 96;
    c.width = c.height = n * 4;
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#f00';
    names.forEach((name, i) => motif(x, name, ((i % 4) + 0.5) * n, (Math.floor(i / 4) + 0.5) * n, n - 8));
    const g = this.gl.g;
    this.pics ||= this.gl.texture(g.LINEAR_MIPMAP_LINEAR);
    g.bindTexture(g.TEXTURE_2D, this.pics);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
    g.generateMipmap(g.TEXTURE_2D);
  }
  /** One spool around a place; it covers only its own part of the picture. */
  spool(i, x, y, size, a, b, tone, spin) {
    const g = this.gl.g,
      { px, H } = this,
      w = size * 1.5,
      h = size * 1.5;
    g.viewport(Math.round((x - w / 2) * px), Math.round((H - y - h / 2) * px), Math.round(w * px), Math.round(h * px));
    this.spools.use({ uSize: [w, h], uPx: px, uSpin: spin, uA: a, uB: b, uGold: tone, uPics: { tex: this.pics, unit: 0 }, uCell: [(i % 4) / 4, Math.floor(i / 4) / 4, 0.25, 0.25] });
    this.gl.quad();
    g.viewport(0, 0, Math.round(this.W * px), Math.round(H * px));
  }
}
