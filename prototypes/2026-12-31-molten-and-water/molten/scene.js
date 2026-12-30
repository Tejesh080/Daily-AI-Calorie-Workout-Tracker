'use strict';
/* global $, clamp, ease, everyFrame, GL, Glass, mix3, onDraw, rgb, Sharpness, Skin, Spring, still, tween */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// The background: molten metal seen from above, a mirror for coloured light. World units: the stage is 4 high, y goes up.

/** The light of each screen: the shade in the folds, three colours that drift into each other, and the bright light. */
const LIGHT = {
  launch: ['#4a0a02', '#df3410', '#c4163f', '#ee6d16', '#ffd9bd'],
  sex: ['#3d0420', '#c2164a', '#7d1c9e', '#e0402a', '#ffd0d6'],
  age: ['#0a0e52', '#2a42df', '#6d2bd4', '#1585ea', '#d5dcff'],
  height: ['#03264f', '#0a68c6', '#0a93a4', '#4450e4', '#cdeeff'],
  weight: ['#012c30', '#08747e', '#128a56', '#116fb6', '#ccfff2'],
  goal: ['#012a1c', '#0b8a4d', '#05857a', '#3f9a2b', '#e2ffd2'],
  week: ['#451a02', '#c25506', '#c62f22', '#cf8509', '#ffebc2'],
  food: ['#1a1022', '#70358c', '#b32a5e', '#3b4bb4', '#ffdcd0'],
  target: ['#8f97a6', '#dfe2e9', '#e9e4f1', '#d0e2f0', '#ffffff'],
  today: ['#0a0e52', '#2a42df', '#6d2bd4', '#1585ea', '#d5dcff'],
  meals: ['#022c1b', '#0a7c48', '#07857f', '#2f8f2a', '#d8ffe0'],
  add: ['#4a1203', '#cf4a0c', '#c4163f', '#d6780c', '#ffe0c2'],
  train: ['#3d0420', '#c2164a', '#7d1c9e', '#e0402a', '#ffd0d6'],
  rest: ['#03264f', '#0a68c6', '#0a93a4', '#4450e4', '#cdeeff'],
  done: ['#1a1022', '#70358c', '#b32a5e', '#3b4bb4', '#ffdcd0'],
  progress: ['#1f0a3d', '#6a2bbf', '#b32a8a', '#3b4bb4', '#ecd9ff'],
};
const lightOf = (name) => LIGHT[name].map(rgb);
/** How far the colours of a screen wander, in degrees: warm ones towards red, because the other way they turn to mud. */
const SWAY = { launch: [-26, 12], week: [-34, 2], add: [-34, 2], goal: [-6, 34], meals: [-6, 34], weight: [-14, 34], train: [-34, 14], target: [-20, 20] };

const METAL = `
in vec2 vUv; out vec4 o;
uniform vec2 uRes,uFrom; uniform vec3 uBand; uniform float uS,uGo,uShine,uTop; uniform vec3 uA[5],uB[5]; uniform sampler2D uSkin; uniform vec2 uGrid;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec4 skin(vec2 uv){ // what the finger did, smooth between the cells
  vec2 q=uv*uGrid-.5,i=floor(q),f=q-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3;
  vec2 a=(i+.5+w1/g0-1.)/uGrid,b=(i+.5+w3/g1+1.)/uGrid;
  return (texture(uSkin,a)*g0.x+texture(uSkin,vec2(b.x,a.y))*g1.x)*g0.y+(texture(uSkin,vec2(a.x,b.y))*g0.x+texture(uSkin,b)*g1.x)*g1.y;
}
float ring(vec2 p){ // the front of the next colour, seen from where it was touched
  vec2 d=p-uFrom;float a=atan(d.y,d.x);return length(d)+.10*sin(a*3.+uS)+.06*sin(a*5.-uS*1.7)-uGo*6.2+.5;
}
float height(vec2 p,out vec4 k){
  k=skin(p/vec2(uRes.x/uRes.y*4.,4.)+.5);
  vec2 q=p*.92-k.xy;
  q.x+=.42*sin(q.y*1.25+uS*.27);q.y+=.38*sin(q.x*1.45-uS*.23+.6);q.x+=.20*sin(q.y*2.7-uS*.31+1.7);q.y+=.13*sin(q.x*3.1+uS*.37);
  float w=sin(q.x*1.55+q.y*.7+uS*.24)*.36+sin(q.y*1.9-q.x*.9-uS*.21+1.3*sin(q.x*.9))*.24+sin(q.y*3.4+q.x*2.1+uS*.35)*.070+sin(q.x*4.6-q.y*2.7-uS*.5)*.030;
  w+=k.z;
  if(uGo>0.&&uGo<1.){float r=ring(p);w+=.16*exp(-r*r*14.);} // the new colour comes with a wave
  return w;
}
vec3 hues(vec3 c[5],vec2 p){ // three colours that never stand still
  float a=.5+.5*sin(p.x*.8+p.y*.55+uS*.21+1.5*sin(p.y*.7-uS*.13)),b=.5+.5*sin(p.x*-.7+p.y*.9-uS*.17+1.4*sin(p.x*.9+uS*.11));
  return mix(mix(c[1],c[2],smoothstep(.25,.9,a)),c[3],smoothstep(.45,.95,b));
}
vec3 metal(vec3 c[5],vec2 p,vec3 n,float shine,float bend){
  vec3 r=reflect(vec3(0,0,-1),n);float e=clamp(r.y*.92+r.x*.30,-1.,1.),w=min(.20,bend);
  vec3 hue=hues(c,p*.8+r.xy*.9);
  // a mirror in a room of coloured light: what would be black is the deepest shade of the colour, what would be white is its brightest
  float v=mix(.52,.20,smoothstep(-1.,-.40,e));
  v=mix(v,.0,smoothstep(-.42-w,-.07+w,e));v=mix(v,1.,smoothstep(-.045-w,.035+w,e));v=mix(v,.46,smoothstep(.03,.40,e));
  v=mix(v,.26,smoothstep(.36,.60,e));v=mix(v,.96,smoothstep(.62-w,.74+w,e));v=mix(v,.60,smoothstep(.74,1.,e));
  vec3 q=mix(c[0],hue*.72,smoothstep(.0,.42,v));
  q=mix(q,hue*1.04,smoothstep(.36,.66,v));
  return mix(q,mix(hue*1.7,c[4],.10+.75*shine),smoothstep(.62,1.,v)*(.42+.58*shine));
}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y*2.;const float e=.012;
  vec4 k,u;float h=height(p,k),hx=height(p+vec2(e,0),u),hy=height(p+vec2(0,e),u);
  vec2 g=vec2(hx-h,hy-h)/e;vec3 n=normalize(vec3(-g*.62,1.));
  float bend=min(.2,length(fwidth(n.xy))*1.6);
  float at=1.-gl_FragCoord.y/uRes.y,free=smoothstep(uBand.x-.12,uBand.x+.04,at)*(1.-smoothstep(uBand.y-.04,uBand.y+.12,at)); // where no words stand the metal may gleam
  float shine=clamp(uShine+free*uBand.z+k.w*.8,0.,1.),t=uGo<=0.?0.:uGo>=1.?1.:1.-smoothstep(-.10,.10,ring(p));
  vec3 c=vec3(0);
  if(t<1.)c+=metal(uA,p,n,shine,bend)*(1.-t);
  if(t>0.)c+=metal(uB,p,n,shine,bend)*t;
  // letters stay readable: whatever is too bright for white words is taken down softly
  float top=uTop*(1.+shine*3.),l=dot(c,vec3(.2126,.7152,.0722));
  c*=l>top*.7?(top*.7+(top*.3)*(1.-exp(-(l-top*.7)/(top*.3))))/l:1.;
  c=c/(1.+c*.20)*1.03;
  c=pow(max(c,0.),vec3(1./2.2));c+=(h21(gl_FragCoord.xy)+h21(gl_FragCoord.xy+7.3)-1.)*.010;
  o=vec4(c,1.);
}`;

/** The colours the opening mirror stands in. */
const RED = ['#ec4420', '#cd2c0c', '#8e1503', '#ee5f22', '#ffc29a'].map(rgb);
const MIRROR = `
in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform float uWave,uFlow,uFlood,uSpeed; uniform vec3 uP[5]; uniform sampler2D uSkin;
float slab(vec3 p){ // the whole screen as one mirror, up to the level uFlood
  float lv=uFlood+.06*sin(p.x*2.6+uSpeed*2.2)+.035*sin(p.x*6.1-uSpeed*3.1);
  vec2 q=vec2(p.y-lv+.22,abs(p.z)-.10);
  return length(max(q,0.))+min(max(q.x,q.y),0.)-.22;
}
float map(vec3 p){
  float d=slab(p);
  vec3 q=p;q.x+=.35*sin(q.y*1.9+uSpeed*.55);q.y+=.30*sin(q.x*2.3-uSpeed*.48+q.z);q.z+=.25*sin(q.y*2.1+uSpeed*.4);
  float w=sin(q.x*2.6+uSpeed*.6)*sin(q.y*2.2-uSpeed*.5)*.6+sin(q.y*4.7+q.x*2.9+uSpeed*.9+1.3*sin(q.z*2.6))*.26+sin(q.x*9.1-q.y*5.3+q.z*4.-uSpeed*2.2)*.10;
  vec4 k=texture(uSkin,p.xy/vec2(uRes.x/uRes.y*4.,4.)+.5); // a finger leaves its mark here too
  return d+w*uWave-k.z*.7*step(0.,p.z);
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

/** The same colour, turned by some degrees. */
function turned([r, g, b], deg) {
  if (!deg) return [r, g, b];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b),
    L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    c = Math.cos((deg * Math.PI) / 180),
    n = Math.sin((deg * Math.PI) / 180),
    [p, q] = [A * c - B * n, A * n + B * c],
    [x, y, z] = [L + 0.3963377774 * p + 0.2158037573 * q, L - 0.1055613458 * p - 0.0638541728 * q, L - 0.0894841775 * p - 1.291485548 * q].map((v) => v * v * v);
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z].map((v) => Math.max(0, v));
}

class Scene {
  constructor(stage) {
    this.stage = stage;
    this.skin = new Skin();
    const S = (v, hz, d) => new Spring(v, hz, d);
    Object.assign(this, { s: 3, go: 1, from: [0, 0], shine: S(0, 0.7, 1), top: S(0.18, 0.9, 1), turn: S(0, 1.1, 1), pace: S(1, 0.5, 1), flood: -9, wave: 0.055, flow: 0.36, speed: 0, drift: 0 });
    this.band = [S(0, 0.8, 1), S(0.3, 0.8, 1), S(0, 0.8, 1)];
    this.a = this.b = lightOf('launch');
    this.name = 'launch';
    this.gl = new GL($('#back'), { alpha: false });
    this.glass = new Glass(stage, $('#glass'), (gl) => {
      const p = gl.program(METAL),
        tex = gl.texture();
      return (w, h) => (this.skin.into(gl, tex), p.use(this.values(w, h, tex)));
    });
    this.ok = !!this.gl.g && this.glass.ok;
    if (this.ok) {
      this.metal = this.gl.program(METAL);
      this.tex = this.gl.texture();
      this.mirror = this.glass.gl.program(MIRROR);
      this.mirrorTex = this.glass.gl.texture();
      this.glass.shade = 0.7;
      this.sharp = new Sharpness([[0.5, 1.5], [0.7, 2], [0.85, 2.5], [1, 3]], devicePixelRatio >= 1.5 ? 2 : 1, () => this.size());
      for (const c of [this.gl.canvas, this.glass.gl.canvas]) c.addEventListener('webglcontextlost', () => stage.classList.add('flat'));
    } else stage.classList.add('flat');
    new ResizeObserver(() => this.size()).observe(stage);
    this.size();
    everyFrame((t, dt) => this.step(dt));
    onDraw((t) => this.draw(t));
  }
  size() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h) return;
    Object.assign(this, { w, h, unit: h / 4 });
    this.skin.wide = w / h;
    if (!this.ok) return this.onSize?.();
    const [back, front] = this.sharp?.scale ?? [0.85, 2],
      c = this.gl.canvas,
      W = Math.round(w * back),
      H = Math.round(h * back);
    if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H });
    // while the mirror covers everything it is drawn coarser: there is no text in it
    this.glass.scale = this.flood > -3.2 ? Math.min(front, 1.25) : front;
    this.glass.size();
    this.onSize?.();
  }
  /** Pixels of the stage to parts of it, and the other way round to world units. */
  world(x, y) {
    return [(x - this.w / 2) / this.unit, (this.h / 2 - y) / this.unit];
  }
  /** The next light runs over the metal from a place on the screen. */
  paint(name, x = this.w / 2, y = this.h * 0.86, dur = 1.5) {
    if (this.name === name) return;
    this.name = name;
    this.a = this.go >= 1 ? this.light(this.b) : this.a.map((c, i) => mix3(c, this.b[i], this.go));
    this.b = lightOf(name);
    this.turn.jump(0);
    this.wander = 0;
    this.from = this.world(x, y);
    this.go = 0;
    this.pace.vel += 5;
    this.skin.drop(x / this.w, y / this.h, 1.2, 0.06);
    document.documentElement.style.setProperty('--deep', LIGHT[name][0]);
    document.documentElement.style.setProperty('--mid', LIGHT[name][1]);
    tween('light', still.matches ? 0 : dur, (k) => (this.go = k), { curve: ease.soft });
  }
  /** The colours as they are now, turned a little by the time and by whatever is being set. */
  light(c) {
    const d = this.turn.v + this.drift;
    return Math.abs(d) < 0.05 ? c : c.map((v) => turned(v, d));
  }
  /** The part of the screen without small words, from the top (0) to the bottom (1). */
  gleam([from, to, much] = [0, 0, 0]) {
    [from, to, much].forEach((v, i) => (this.band[i].to = v));
  }
  touch(x, y, dx, dy, far, light) {
    this.skin.pull(x / this.w, y / this.h, dx / this.h, dy / this.h, far, light);
    this.pace.vel += Math.min(1, Math.hypot(dx, dy) * 0.02);
  }
  step(dt) {
    for (const k of ['shine', 'top', 'turn', 'pace']) this[k].step(dt);
    for (const b of this.band) b.step(dt);
    if (!still.matches) this.s += dt * clamp(this.pace.v, 0.2, 4);
    // the colours are never quite still, they wander to their neighbours and back
    this.wander = (this.wander || 0) + dt;
    const [a, b] = SWAY[this.name] || [-28, 28],
      k = still.matches ? 0 : 0.75 * Math.sin(this.wander * 0.36) + 0.25 * Math.sin(this.wander * 0.83);
    this.drift = k < 0 ? -k * a : k * b;
    this.speed += dt * 3.4;
    this.skin.step(dt);
  }
  values(w, h, tex) {
    const f = (l) => new Float32Array(l.flat());
    return { uRes: [w, h], uFrom: this.from, uS: this.s, uGo: this.go, uShine: this.shine.v, uTop: this.top.v, uBand: this.band.map((b) => b.v), uA: { list: 3, data: f(this.a) }, uB: { list: 3, data: f(this.light(this.b)) }, uSkin: { tex, unit: 0 }, uGrid: [this.skin.W, this.skin.H] };
  }
  draw(t) {
    if (!this.ok || !this.w) return;
    if (!this.gl.lost) {
      this.skin.into(this.gl, this.tex);
      this.gl.into(null);
      this.metal.use(this.values(this.gl.canvas.width, this.gl.canvas.height, this.tex));
      this.gl.quad();
    }
    const c = this.light(this.b);
    this.glass.glow = c[4];
    this.glass.draw(t);
  }
  /** The opening: the whole screen is a mirror. It runs off at the bottom. */
  open(on) {
    this.flood = on ? 2.7 : -9;
    this.size();
    const gl = this.glass.gl;
    this.glass.over = on
      ? () => {
          const c = gl.canvas;
          this.skin.into(gl, this.mirrorTex);
          this.mirror.use({ uRes: [c.width, c.height], uSpeed: this.speed, uWave: this.wave, uFlow: this.flow, uFlood: this.flood, uP: { list: 3, data: new Float32Array(RED.flat()) }, uSkin: { tex: this.mirrorTex, unit: 0 } });
          gl.quad();
        }
      : null;
  }
}
