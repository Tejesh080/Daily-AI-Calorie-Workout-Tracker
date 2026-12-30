'use strict';
/* global rgb */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// The loading page: the whole screen is one molten mirror, which runs off and uncovers the room. It moves by itself and never answers to a
// finger.
const RED = ['#ec4420', '#cd2c0c', '#8e1503', '#ee5f22', '#ffc29a'].map(rgb);
const MIRROR = `
in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform float uWave,uFlow,uFlood,uSpeed; uniform vec3 uP[5];
float slab(vec3 p){ // the whole screen as one mirror, up to the level uFlood
  float lv=uFlood+.06*sin(p.x*2.6+uSpeed*2.2)+.035*sin(p.x*6.1-uSpeed*3.1);
  vec2 q=vec2(p.y-lv+.22,abs(p.z)-.10);
  return length(max(q,0.))+min(max(q.x,q.y),0.)-.22;
}
float map(vec3 p){
  float d=slab(p);
  vec3 q=p;q.x+=.35*sin(q.y*1.9+uSpeed*.55);q.y+=.30*sin(q.x*2.3-uSpeed*.48+q.z);q.z+=.25*sin(q.y*2.1+uSpeed*.4);
  float w=sin(q.x*2.6+uSpeed*.6)*sin(q.y*2.2-uSpeed*.5)*.6+sin(q.y*4.7+q.x*2.9+uSpeed*.9+1.3*sin(q.z*2.6))*.26+sin(q.x*9.1-q.y*5.3+q.z*4.-uSpeed*2.2)*.10;
  return d+w*uWave;
}
float box(vec2 p,vec2 b,float s){vec2 d=abs(p)-b;return 1.-smoothstep(-s,s,max(d.x,d.y));}
float lamp(vec3 d,vec3 L,vec2 b,float s,float roll){
  vec3 U=normalize(cross(vec3(0,1,.001),L)),V=cross(L,U);float c=cos(roll),n=sin(roll);
  float k=dot(d,L);if(k<=0.) return 0.;return box(vec2(dot(d,U*c+V*n),dot(d,V*c-U*n))/k,b,s);
}
float studio(float e,float w){ // from the floor to the ceiling: bounce, black horizon, bright strip, shade, big soft light
  float v=mix(.62,.15,smoothstep(-1.,-.52,e));
  v=mix(v,.010,smoothstep(-.50-w,-.16+w,e));
  v=mix(v,1.22,smoothstep(-.055-w,.035+w,e));
  v=mix(v,.40,smoothstep(.06-w,.36+w,e));
  v=mix(v,.085,smoothstep(.34-w,.56+w,e));
  v=mix(v,1.75,smoothstep(.60-w,.70+w,e));
  return mix(v,.92,smoothstep(.72,1.,e));
}
vec3 env(vec3 p,vec3 d,float bend){
  float e=d.y*.95+d.x*.16;
  float v=studio(clamp(e,-1.,1.),min(.22,bend*.7)); // what is mirrored very small is drawn soft, or it would flicker
  vec3 hue=mix(uP[2],uP[1],smoothstep(0.,.35,v));
  vec3 c=mix(hue*(v*1.5+.02),vec3(v)*vec3(.985,.992,1.01),smoothstep(.10,.75,v));
  c=mix(c,uP[0]*.95,.80*smoothstep(-.30,-.98,e));
  c+=lamp(d,normalize(vec3(.95,-.34,.12)),vec2(.20,.60),.34,.35)*uP[4]*1.05;
  return c;
}
vec3 nor(vec3 p){const vec2 e=vec2(1,-1)*.0022;return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
vec3 flow(vec3 p,vec3 n){ // the slow creep of the skin bends the reflection, not the outline
  vec3 q=p*1.7;q.x+=.6*sin(q.y*1.4+uSpeed*.37);q.y+=.5*sin(q.x*1.7-uSpeed*.31+q.z);q.z+=.5*sin(q.x*1.2+uSpeed*.27);
  vec3 g=vec3(cos(q.x*1.9+sin(q.y*2.1+uSpeed*.4)),cos(q.y*1.7-sin(q.z*2.3-uSpeed*.33)),cos(q.z*1.8+sin(q.x*1.6)));
  g+=.45*vec3(cos(q.y*3.7+uSpeed*.6),cos(q.z*3.3-uSpeed*.5),cos(q.x*3.9));
  return normalize(n+(g-n*dot(g,n))*uFlow);
}
void main(){
  vec2 s=(gl_FragCoord.xy*2.-uRes)/uRes.y*2.;float px=4./uRes.y;
  float sh=.45*exp(-max(s.y-uFlood,0.)*3.2);
  if(s.y-uFlood>.42){o=vec4(0,0,0,sh);return;}
  vec3 ro=vec3(s*1.16,9.),rd=normalize(vec3(s,0.)-ro); // a long lens: hardly any perspective
  float t=7.4,near=1e9,tn=t;bool hit=false;
  for(int i=0;i<60;i++){vec3 p=ro+rd*t;float d=map(p);if(d<near){near=d;tn=t;}if(d<.0014){hit=true;break;}t+=d*.84;if(t>10.6)break;}
  float cov=hit?1.:1.-smoothstep(0.,px*1.6,near);
  if(cov<=0.){o=vec4(0,0,0,sh);return;}
  vec3 p=ro+rd*(hit?t:tn),n=nor(p);if(dot(n,-rd)<0.) n=normalize(n-rd*dot(n,rd)*1.01);n=flow(p,n);
  vec3 r=reflect(rd,n);
  // the metal also mirrors itself
  float t2=.03,by=1.,at=0.;
  for(int i=0;i<24;i++){float d=map(p+n*.012+r*t2);if(t2>.07&&d<by*t2){by=max(d,0.)/t2;at=t2;}if(d<.003){by=0.;at=t2;break;}t2+=d*.95;if(t2>2.6)break;}
  float bend=2.*px/(.32*max(.05,abs(dot(n,rd)))),self=(1.-smoothstep(.004,.075,by))*(1.-smoothstep(.5,.9,at)); // a ray that only just misses counts for a part, and what is far away is not seen
  vec3 c=vec3(0);
  if(self<1.) c=env(p,r,bend);
  if(self>0.){
    vec3 q=p+r*at,m=nor(q);if(dot(m,r)>0.) m=normalize(m-r*dot(m,r)*1.01);
    c=mix(c,env(q,reflect(r,flow(q,m)),bend*(1.+at/(.1*max(.2,-dot(m,r)))))*.88,self);
  }
  float occ=clamp(map(p+n*.22)/.22,0.,1.);c*=mix(.55,1.,occ);
  c=c/(1.+c*.24)*1.05;c=pow(max(c,0.),vec3(1./2.2));
  o=vec4(c*cov,cov+sh*(1.-cov));
}`;
