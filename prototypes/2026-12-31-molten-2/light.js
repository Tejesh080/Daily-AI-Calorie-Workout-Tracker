'use strict';
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// The room everything stands in: a wall that runs into the floor in one soft bend, and sun through a window. Room units are
// decimetres: x to the right, y away from the eye, z up; what stands in it stands around 0, 0, 0.

/** Things that stand in the light: at most so many round limbs, bowls and plates, and discs on a barbell. */
const LIMBS = 32,
  BOWLS = 11,
  DISCS = 2;

const ROOM = `
in vec2 vUv; out vec4 o;
uniform vec2 uRes,uPitch; uniform vec4 uAt,uWin,uLA[${LIMBS}],uLB[${LIMBS}],uBA[${BOWLS}],uBB[${BOWLS}],uDA[${DISCS}],uDB[${DISCS}],uSlab,uSlabB;
uniform vec3 uSun,uBeam,uSky,uWall,uFloor,uAim,uBand; uniform vec2 uCove,uSet; uniform float uTop;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float edge(float x,float s){return smoothstep(-s,s,x);}
/** How much of the sun comes through the window to a place; wide is how soft its edge is. */
float window(vec3 p,vec3 c,vec3 n,vec3 h,float wide){
  float t=dot(c-p,n)/dot(uSun,n);vec3 q=p+uSun*t-c;float s=wide+max(t,0.)*uWin.w,a=dot(q,h),b=q.z;
  float v=edge(uWin.x-abs(a),s)*edge(uWin.y-abs(b),s),bar=uWin.z;
  if(bar>0.){v*=1.-(1.-edge(abs(a)-bar,s*.8))*min(1.,bar/s*1.6);v*=1.-(1.-edge(abs(b-uWin.y*.18)-bar,s*.8))*min(1.,bar/s*1.6);}
  return v;
}
/** The shadow of a round limb from a to b: how near the way to the sun comes to it. */
float limb(vec3 p,vec3 a,vec3 b,float r){
  vec3 u=b-a,w=p-a;float B=dot(uSun,u),C=dot(u,u),D=dot(uSun,w),E=dot(u,w),m=C-B*B;
  float s=clamp(m>1e-4?(E-B*D)/m:0.,0.,1.),t=max(dot(a+u*s-p,uSun),0.);
  s=clamp((E+t*B)/max(C,1e-4),0.,1.);
  float d=length(p+uSun*t-a-u*s),soft=.10+t*.030;
  return t<=.0?0.:1.-smoothstep(r-soft,r+soft,d);
}
float bowl(vec3 p,vec3 c,vec3 r){
  vec3 q=(p-c)/r,l=uSun/r;float k=length(l);l/=k;float t=-dot(q,l),d=length(q+l*t),far=max(t,0.)/k,soft=(.12+far*.035)/min(r.x,r.z);
  return t<-.6?0.:1.-smoothstep(1.-soft,1.+soft,d);
}
/** The weight at the end of a bar: a round plate, as thick as h. */
float disc(vec3 p,vec3 c,float r,vec3 n,float h){
  float k=dot(uSun,n),v=0.;
  for(int i=-1;i<2;i+=2){float t=dot(c+n*h*float(i)-p,n)/(abs(k)<.02?.02:k);if(t<=0.)continue;float d=length(p+uSun*t-c-n*h*float(i)),soft=.10+t*.03;v=max(v,1.-smoothstep(r-soft,r+soft,d));}
  return v;
}
/** Something flat with round corners, seen from the sun at three heights. */
float slab(vec3 p,vec4 a,vec4 b){
  float v=0.;for(int i=0;i<3;i++){float z=mix(.35,1.,float(i)*.5)*a.w;vec2 q=abs(p.xy+uSun.xy*max(z-p.z,0.)/max(uSun.z,.05)-a.xy)-b.xy+b.z;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-b.z,s=.10+max(z-p.z,0.)*.12;v=max(v,(1.-smoothstep(-s,s,d))*step(p.z,z));}
  return v;
}
vec3 show(vec3 c){c=c/(1.+c*.16)*1.02;return pow(max(c,0.),vec3(1./2.2));}
void main(){
  vec2 px=vec2(vUv.x,1.-vUv.y)*uRes,s=vec2(px.x-uAt.x,uAt.y-px.y)/uAt.z;
  vec3 up=vec3(0.,uPitch.x,uPitch.y),to=vec3(0.,-uPitch.y,uPitch.x),eye=to*uAt.w,d=normalize(vec3(s.x,0.,0.)+up*s.y-eye);
  float D=uCove.x,R=uCove.y;vec3 p,n;
  float tf=d.z<-1e-4?-eye.z/d.z:1e5,tw=(D-eye.y)/max(d.y,1e-4);p=eye+d*tf;n=vec3(0,0,1);bool wall=false;
  if(tf>9e4||p.y>D-R){
    vec3 q=eye+d*tw;
    if(q.z>R){p=q;n=vec3(0,-1,0);wall=true;}
    else{vec2 a=vec2(D-R,R),e=eye.yz-a,f=d.yz;float A=dot(f,f),B=dot(e,f),C=dot(e,e)-R*R,h=max(B*B-A*C,0.);p=eye+d*((-B+sqrt(h))/A);n=vec3(0.,-(p.yz-a)/R);}
  }
  float lie=smoothstep(.15,.95,n.z);vec3 paint=mix(uWall,uFloor,lie);
  // hand painted plaster: the colour stands a little thicker here and there
  vec2 g=wall?p.xz:vec2(p.x,p.y+p.z*2.);
  float brush=vn(g*vec2(.16,.22)+3.)*.55+vn(g*vec2(.42,.6)+17.)*.3+vn(g*vec2(1.3,1.7)+41.)*.15;
  paint*=1.+(brush-.5)*.17;
  vec3 wn=normalize(vec3(uSun.xy*mat2(.91,.42,-.42,.91),0.)),wh=vec3(-wn.y,wn.x,0.),c=uAim+uSun*uSet.x;
  float seen=window(p,c,wn,wh,.10),sh=1.,dark=1.;
  for(int i=0;i<${LIMBS};i++){if(uLA[i].w<=0.)break;float r=uLA[i].w;
    sh*=1.-limb(p,uLA[i].xyz,uLB[i].xyz,r)*uLB[i].w;
    vec3 u=uLB[i].xyz-uLA[i].xyz,w=p-uLA[i].xyz,q=w-u*clamp(dot(w,u)/max(dot(u,u),1e-4),0.,1.);float a=r*r/(r*r+dot(q,q)*1.1);dark*=1.-.55*a*a*uLB[i].w;}
  for(int i=0;i<${BOWLS};i++){if(uBA[i].w<=0.)break;
    sh*=1.-bowl(p,uBA[i].xyz,vec3(uBA[i].w,uBA[i].w*uBB[i].y,uBB[i].x))*uBB[i].z;
    vec2 q=(p.xy-uBA[i].xy)/vec2(1.,uBB[i].y);float a=max(length(q)-uBA[i].w*uBB[i].w,0.),z=max(p.z,0.);dark*=1.-.72*exp(-(a*a*.9+z*z*.5+a*.55))*uBB[i].z;}
  for(int i=0;i<${DISCS};i++){if(uDA[i].w<=0.)break;sh*=1.-disc(p,uDA[i].xyz,uDA[i].w,normalize(uDB[i].xyz),uDB[i].w)*min(1.,length(uDB[i].xyz));}
  if(uSlabB.w>0.){sh*=1.-slab(p,uSlab,uSlabB)*uSlabB.w;vec2 q=abs(p.xy-uSlab.xy)-uSlabB.xy+uSlabB.z;float a=max(length(max(q,0.))-uSlabB.z,0.);dark*=1.-.66*exp(-a*1.5-max(p.z,0.)*2.)*uSlabB.w;}
  // the light of the sky through the window, and what the bright patch throws back into the room
  vec3 w=c-p;float far=length(w),face=max(dot(n,w/far),0.);
  vec3 sky=uSky*(.40+2.1*face/(1.+far*far*.0016));
  vec3 a=p-uAim;float near=1./(1.+dot(a,a)*.010);
  vec3 most=paint/max(max(paint.r,paint.g),max(paint.b,.02));
  vec3 thrown=uBeam*paint*(.30*near+.055)*uSet.y;
  float up2=max(dot(n,uSun),0.);
  vec3 light=uBeam*up2*seen*sh+(sky*mix(vec3(1.),most,.45)+thrown*1.5)*dark;
  vec3 col=paint*light;
  // white words stay readable: where they stand, whatever is too bright is taken down softly
  float at=1.-vUv.y,open=smoothstep(uBand.x-.10,uBand.x+.05,at)*(1.-smoothstep(uBand.y-.05,uBand.y+.10,at));
  float top=mix(uTop,max(uTop,uBand.z),open),l=dot(col,vec3(.2126,.7152,.0722));
  col*=l>top*.62?(top*.62+top*.38*(1.-exp(-(l-top*.62)/(top*.38))))/l:1.;
  o=vec4(max(col,0.),1.);
}`;

/** The room as the glass sees it: small, and already in the colours of the screen. */
const ROOM_SEEN = ROOM.replace('o=vec4(max(col,0.),1.);', 'o=vec4(show(max(col,0.))+(h21(gl_FragCoord.xy)-.5)*.006,1.);');

/** The finished picture: the small one, enlarged without steps, with the grain of a photograph so that no bands show. */
const SHOW = `
in vec2 vUv; out vec4 o; uniform sampler2D uPic; uniform vec2 uSize; uniform float uGrain;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){
  vec2 q=vUv*uSize-.5,i=floor(q),f=q-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3;
  vec2 a=(i+.5+w1/g0-1.)/uSize,b=(i+.5+w3/g1+1.)/uSize;
  vec3 c=(texture(uPic,a)*g0.x+texture(uPic,vec2(b.x,a.y))*g1.x).rgb*g0.y+(texture(uPic,vec2(a.x,b.y))*g0.x+texture(uPic,b)*g1.x).rgb*g1.y;
  c=c/(1.+c*.16)*1.02;c=pow(max(c,0.),vec3(1./2.2));
  c+=(h21(gl_FragCoord.xy)+h21(gl_FragCoord.xy+7.3)-1.)*uGrain;
  o=vec4(c,1.);
}`;
