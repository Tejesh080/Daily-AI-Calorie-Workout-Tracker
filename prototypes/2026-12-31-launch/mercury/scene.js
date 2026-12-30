'use strict';
/* global $, $$, clamp, ease, everyFrame, GL, mix3, onDraw, rect, rgb, Sharpness, smooth, Spring, still, tween */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// The wall and the liquid metal. World units: the stage is 4 high, its middle is 0,0 and y goes up.

/** One wall for each step: top, middle, floor, the hue that drifts through it, and the colour of the side light. */
const WALLS = {
  launch: ['#ec4420', '#cd2c0c', '#8e1503', '#ee5f22', '#ffc29a'],
  sex: ['#cf2350', '#ab0f3f', '#690525', '#d2402c', '#ffd0ae'],
  age: ['#3b56f0', '#2138cf', '#0c1670', '#2f8cf5', '#ffd9b0'],
  height: ['#0f7ccb', '#0760aa', '#043568', '#0e8fa8', '#ffe6b4'],
  weight: ['#0c7c8d', '#045a6b', '#023542', '#128a69', '#fff0c0'],
  goal: ['#0f8654', '#05643f', '#023c26', '#458a20', '#fff3b0'],
  week: ['#c95c06', '#a14403', '#642600', '#c4780a', '#ffe9b8'],
  food: ['#474c56', '#282c34', '#0d0f12', '#3c5164', '#ffb48a'],
  target: ['#fafafb', '#ebecf0', '#cbcfd8', '#d7e6fa', '#ff9d6b'],
};
WALLS.welcome = WALLS.launch;
const wallOf = (name) => WALLS[name].map(rgb);

const WALL_FS = `
in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform float uT,uGo; uniform vec2 uFrom; uniform vec3 uA[5],uB[5];
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 wall(vec3 t,vec3 m,vec3 b,vec3 s,vec2 p){
  vec3 c=mix(b,m,smoothstep(-2.2,-.2,p.y));c=mix(c,t,smoothstep(-.3,2.2,p.y));
  // a neighbouring hue drifts through, slower than one notices
  float l=.5+.5*sin(p.x*1.1+p.y*.62+uT*.34+1.6*sin(p.y*.8-uT*.23));
  float q=.5+.5*sin(p.x*-.9+p.y*.8-uT*.27+1.3*sin(p.x*1.2+uT*.19));
  c=mix(c,s,l*l*.58*smoothstep(-1.7,1.6,p.y));c=mix(c,b,q*q*.34*smoothstep(1.9,-1.2,p.y));
  return c;
}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y*2.;
  // the next colour spreads from the drop
  vec2 d=p-uFrom;float a=atan(d.y,d.x);
  float r=length(d)+.10*sin(a*3.+uT)+.06*sin(a*5.-uT*1.7);
  float k=1.-smoothstep(uGo*5.4-1.1,uGo*5.4-.0001,r);
  vec3 c=mix(wall(uA[0],uA[1],uA[2],uA[3],p),wall(uB[0],uB[1],uB[2],uB[3],p),uGo<=0.?0.:uGo>=1.?1.:k);
  c=pow(c,vec3(1./2.2));c+=(h21(gl_FragCoord.xy)+h21(gl_FragCoord.xy+7.3)-1.)*.011;
  o=vec4(c,1.);
}`;

const METAL_FS = `
in vec2 vUv; out vec4 o;
const int N=7;
uniform vec2 uRes; uniform float uT,uK,uWave,uFlow,uFlood,uSpeed; uniform vec4 uMain,uMode,uB[N]; uniform vec3 uP[5]; uniform sampler2D uType; uniform float uTypeOn;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float mainDrop(vec3 p){
  if(uMain.z<.006) return 1e3;
  vec3 q=p-vec3(uMain.xy,0.);
  if(uMain.w>.004){float x=abs(q.y)-uMain.w,k=min(uMain.w*uMain.w*.16,.05);q.y=sign(q.y)*.5*(x+sqrt(x*x+k)+uMain.w-sqrt(uMain.w*uMain.w+k));}
  float l=length(q);vec3 n=q/max(l,1e-4);
  float r=uMain.z*(1.+uMode.x*(1.5*n.y*n.y-.5)+uMode.y*(n.x*n.x-n.z*n.z)+uMode.z*n.y*(2.5*n.y*n.y-1.5)+uMode.w*n.x*n.y*2.);
  return l-r;
}
float slab(vec3 p){ // the whole screen as one mirror, up to the level uFlood
  float lv=uFlood+.06*sin(p.x*2.6+uSpeed*2.2)+.035*sin(p.x*6.1-uSpeed*3.1);
  vec2 q=vec2(p.y-lv+.22,abs(p.z)-.10);
  return length(max(q,0.))+min(max(q.x,q.y),0.)-.22;
}
float map(vec3 p){
  float d=mainDrop(p);
  if(uFlood>-3.4) d=smin(d,slab(p),.8);
  float calm=1.-.88*smoothstep(.02,.24,d); // small drops on their own stay round
  for(int i=0;i<N;i++){float r=uB[i].w;if(r>.006) d=smin(d,length(p-uB[i].xyz)-r,max(.02,uK*smoothstep(0.,.26,r)));}
  vec3 q=p;q.x+=.35*sin(q.y*1.9+uSpeed*.55);q.y+=.30*sin(q.x*2.3-uSpeed*.48+q.z);q.z+=.25*sin(q.y*2.1+uSpeed*.4);
  float w=sin(q.x*2.6+uSpeed*.6)*sin(q.y*2.2-uSpeed*.5)*.6+sin(q.y*4.7+q.x*2.9+uSpeed*.9+1.3*sin(q.z*2.6))*.26+sin(q.x*9.1-q.y*5.3+q.z*4.-uSpeed*2.2)*.10;
  return d+w*uWave*calm;
}
float bound(vec2 p){ // how far this pixel is from any metal, seen flat
  float d=1e3;
  if(uMain.z>.006){vec2 q=p-uMain.xy;q.y-=clamp(q.y,-uMain.w,uMain.w);d=length(q)-uMain.z*1.22;}
  if(uFlood>-3.4) d=min(d,p.y-uFlood-.35);
  for(int i=0;i<N;i++) if(uB[i].w>.006) d=min(d,length(p-uB[i].xy)-uB[i].w*1.12);
  return d;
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
  // straight behind the drop stand the wall and the words on it
  vec3 w=mix(uP[1],uP[0],smoothstep(-.3,.9,d.y));
  c=mix(w,c,smoothstep(-.992,-.86,d.z));
  if(uTypeOn>0.&&d.z<-.12){
    vec2 q=p.xy+d.xy*((-1.1-p.z)/d.z);vec2 uv=q/vec2(uRes.x/uRes.y*4.,4.)+.5;
    if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){float D=(1.1+p.z)/(d.z*d.z),lod=log2(max(1.,D*bend*float(textureSize(uType,0).y)*.25));float m=textureLod(uType,uv,lod).r;c=mix(c,vec3(dot(uP[1],vec3(.333))>.6?.02:1.25),m*uTypeOn*smoothstep(-.12,-.55,d.z));}
  }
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
  // what the metal takes from the light behind it
  float sh=0.;vec2 off=vec2(-.09,.17);
  if(uMain.z>.006){vec2 q=s+off-uMain.xy;q.y-=clamp(q.y,-uMain.w,uMain.w);sh=.40*exp(-dot(q,q)/(uMain.z*uMain.z*1.35));}
  for(int i=0;i<N;i++) if(uB[i].w>.02){vec2 q=s+off*.6*smoothstep(0.,.3,uB[i].w)-uB[i].xy;float r=uB[i].w;sh=1.-(1.-sh)*(1.-.32*exp(-dot(q,q)/(r*r*1.4)));}
  if(uFlood>-3.4) sh=1.-(1.-sh)*(1.-.45*exp(-max(s.y-uFlood,0.)*3.2));
  if(dot(uP[1],vec3(.333))>.6) sh*=.55;
  if(bound(s)>.30){o=vec4(0,0,0,sh);return;}
  vec3 ro=vec3(s*1.16,9.),rd=normalize(vec3(s,0.)-ro); // a long lens: hardly any perspective
  float t=7.4,near=1e9,tn=t;bool hit=false;
  for(int i=0;i<70;i++){vec3 p=ro+rd*t;float d=map(p);if(d<near){near=d;tn=t;}if(d<.0014){hit=true;break;}t+=d*.84;if(t>10.6)break;}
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

class Scene {
  constructor(stage) {
    this.stage = stage;
    this.wallGl = new GL($('#wall'), { alpha: false });
    this.metalGl = new GL($('#metal'), { alpha: true, premultipliedAlpha: true });
    this.ok = !!(this.wallGl.g && this.metalGl.g);
    if (!this.ok) {
      // without the graphics chip the walls are plain, but the words still have to know their places
      stage.classList.add('flat');
      const measure = () => Object.assign(this, { w: stage.clientWidth, h: stage.clientHeight, unit: stage.clientHeight / 4 });
      new ResizeObserver(measure).observe(stage);
      return void measure();
    }
    this.wall = this.wallGl.program(WALL_FS);
    this.metal = this.metalGl.program(METAL_FS);
    this.sharp = new Sharpness([0.75, 1, 1.25, 1.5, 1.9], Math.min(3, devicePixelRatio >= 1.5 ? 3 : 1), () => this.size());
    this.type = document.createElement('canvas');
    this.typeTex = this.metalGl.texture();
    this.from = [0, 0];
    this.go = 1;
    this.a = this.b = wallOf('launch');
    // the metal: one main drop and seven that come and go; the last one belongs to the finger
    const S = (v, hz, d) => new Spring(v, hz, d);
    this.main = { x: S(0, 1.5, 0.62), y: S(0, 1.5, 0.62), r: S(0.6, 1.5, 0.55), l: S(0, 1.7, 0.6) };
    this.balls = Array.from({ length: 7 }, (_, i) => ({ x: S(0, i === 6 ? 4.5 : 1.7, 0.75), y: S(0, i === 6 ? 4.5 : 1.7, 0.75), z: S(0, 1.7, 0.8), r: S(0, i === 6 ? 3 : 2, 0.7) }));
    this.mode = [S(0, 1.9, 0.13), S(0, 2.3, 0.13), S(0, 2.9, 0.15), S(0, 2.1, 0.13)];
    this.k = S(0.5, 1.5, 1);
    this.wave = S(0.016, 1.2, 1);
    this.flow = S(0.14, 1, 1);
    this.pace = S(1, 0.8, 1); // how fast the skin moves
    this.speed = 0;
    this.flood = -9;
    new ResizeObserver(() => this.size()).observe(stage);
    this.size();
    everyFrame((t, dt) => this.step(t, dt));
    onDraw((t) => this.draw(t));
  }
  size() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h) return;
    Object.assign(this, { w, h, unit: h / 4 });
    const set = (c, s) => {
      c.width = Math.round(w * s);
      c.height = Math.round(h * s);
    };
    set(this.wallGl.canvas, 1);
    set(this.metalGl.canvas, Math.min(this.sharp?.scale ?? 1.25, Math.max(1, devicePixelRatio)));
    set(this.type, 0.5);
    this.typeDirty = true;
  }
  /** Page pixels inside the stage to world units. */
  world(px, py) {
    return [(px - this.w / 2) / this.unit, (this.h / 2 - py) / this.unit];
  }
  /** Middle of an element in world units. */
  at(el, fx = 0.5, fy = 0.5) {
    const a = rect(this.stage),
      b = rect(el);
    return this.world(b.left - a.left + b.width * fx, b.top - a.top + b.height * fy);
  }
  /** The next wall spreads from where the drop is. */
  paint(name) {
    const next = wallOf(name);
    if (this.name === name) return;
    this.name = name;
    this.a = this.go >= 1 ? this.b : this.a.map((c, i) => mix3(c, this.b[i], this.go));
    this.b = next;
    this.from = [this.main.x.v, this.main.y.v];
    this.go = 0;
    tween('wall', 1.15, (x) => (this.go = x), { curve: ease.soft });
  }
  /** Sends a wobble through the drop. */
  jolt(a = 1) {
    this.mode[0].vel += 1.1 * a;
    this.mode[1].vel += 0.7 * a;
    this.mode[3].vel -= 0.6 * a;
  }
  step(t, dt) {
    for (const k in this.main) this.main[k].step(dt);
    for (const b of this.balls) for (const k in b) b[k].step(dt);
    // moving metal stretches the way it goes
    const vx = this.main.x.vel,
      vy = this.main.y.vel;
    this.mode[0].to = 0.018 * Math.sin(t * 0.9) + clamp(Math.abs(vy) * 0.05, 0, 0.16) - clamp(Math.abs(vx) * 0.03, 0, 0.08) + (this.sag || 0);
    this.mode[1].to = 0.014 * Math.sin(t * 0.7 + 1) + clamp(Math.abs(vx) * 0.06, 0, 0.2);
    this.mode[2].to = 0.014 * Math.sin(t * 0.8 + 2) + clamp(-vy * 0.03, -0.08, 0.08);
    this.mode[3].to = 0.012 * Math.sin(t * 0.6 + 3);
    for (const m of this.mode) m.step(dt);
    for (const s of [this.k, this.wave, this.flow, this.pace]) s.step(dt);
    this.speed += dt * this.pace.v;
  }
  /** Copies the big words into the picture the metal mirrors. */
  mirror() {
    const c = this.type,
      x = c.getContext('2d'),
      a = rect(this.stage);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#000';
    x.fillRect(0, 0, c.width, c.height);
    x.scale(0.5, 0.5);
    x.fillStyle = '#fff';
    x.textBaseline = 'alphabetic';
    for (const el of $$('[data-mirror]', this.stage)) {
      const s = getComputedStyle(el),
        b = rect(el);
      if (!b.width || s.visibility === 'hidden' || el.closest('[hidden]')) continue;
      const size = parseFloat(s.fontSize) * (b.width / Math.max(1, el.offsetWidth));
      x.globalAlpha = parseFloat(s.opacity) || 0;
      x.font = `${s.fontWeight} ${size}px "Mona Sans"`;
      x.letterSpacing = `${(parseFloat(s.letterSpacing) || 0) * (size / parseFloat(s.fontSize))}px`;
      x.fontStretch = 'semi-expanded';
      const m = x.measureText(el.textContent);
      x.save();
      x.translate(b.left - a.left, b.top - a.top + b.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
      x.scale(b.width / Math.max(1, m.width), 1);
      x.fillText(el.textContent, 0, 0);
      x.restore();
    }
    x.globalAlpha = 1;
    const g = this.metalGl.g;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, this.typeTex);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  }
  draw(t) {
    if (this.wallGl.lost || this.metalGl.lost) return;
    const flat = (l) => new Float32Array(l.flat());
    this.wallGl.into(null);
    this.wall.use({ uRes: [this.wallGl.canvas.width, this.wallGl.canvas.height], uT: still.matches ? 0 : t, uGo: this.go, uFrom: this.from, uA: { list: 3, data: flat(this.a) }, uB: { list: 3, data: flat(this.b) } });
    this.wallGl.quad();
    if (this.typeDirty) {
      this.typeDirty = false;
      this.mirror();
    }
    const m = this.main,
      c = this.metalGl.canvas;
    this.metalGl.into(null);
    this.metal.use({
      uRes: [c.width, c.height],
      uT: t,
      uSpeed: this.speed,
      uMain: [m.x.v, m.y.v, Math.max(0, m.r.v), Math.max(0, m.l.v)],
      uMode: this.mode.map((s) => clamp(s.v, -0.28, 0.28)),
      uB: { list: 4, data: flat(this.balls.map((b) => [b.x.v, b.y.v, b.z.v, Math.max(0, b.r.v)])) },
      uK: Math.max(0.03, this.k.v),
      uWave: this.wave.v,
      uFlow: this.flow.v,
      uFlood: this.flood,
      uP: { list: 3, data: flat(this.a.map((x, i) => mix3(x, this.b[i], smooth(0.05, 0.6, this.go)))) },
      uType: { tex: this.typeTex, unit: 0 },
      uTypeOn: 1,
    });
    this.metalGl.quad();
  }
}
