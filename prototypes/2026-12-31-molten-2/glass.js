'use strict';
/* global $$, clamp, everyFrame, GL, rect, Spring, still */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// Everything that is glass or metal, on one clear sheet in front of the screen: the glass that lies on whatever is chosen, tubes with
// something liquid in them, and the titanium wheel. The words on the screen are ordinary text. Only where glass lies on them it draws them
// itself, bent and a little larger. Nothing is drawn while nothing changes.

/** Where something of the page stands: its middle, half its width and half its height, in pixels of the stage. */
const boxOf = (el) => {
  const a = rect(Glass.stage),
    b = rect(el);
  return [b.left - a.left + b.width / 2, b.top - a.top + b.height / 2, b.width / 2, b.height / 2];
};
/** How much of it can be seen while screens come and go. */
const seen = (el) => {
  let v = 1;
  for (let e = el; e && e !== Glass.stage; e = e.parentElement) if (e.style.opacity) v *= +e.style.opacity;
  return v;
};

/** A picture of what stands in one control, in its own colours, for the glass to bend. below(pen, w, h) draws more by hand. */
class Words {
  constructor(el, draw) {
    this.el = el;
    this.draw = draw;
    this.dirty = true;
    this.canvas = document.createElement('canvas');
    this.pen = this.canvas.getContext('2d');
  }
  paint(d) {
    const box = (this.box = rect(this.el)),
      x = this.pen,
      w = Math.max(1, Math.round(box.width * d)),
      h = Math.max(1, Math.round(box.height * d));
    if (this.canvas.width !== w || this.canvas.height !== h) Object.assign(this.canvas, { width: w, height: h });
    else {
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, w, h);
    }
    x.setTransform(d, 0, 0, d, 0, 0);
    x.imageSmoothingQuality = 'high';
    x.textBaseline = 'alphabetic';
    x.fillStyle = x.strokeStyle = getComputedStyle(this.el).color;
    if (this.draw) return this.draw(x, box.width, box.height);
    for (const el of $$('[data-ink]', this.el)) {
      const b = rect(el);
      if (!b.width) continue;
      if (el.tagName === 'IMG') {
        if (!el.complete || !el.naturalWidth) {
          if (!el._late) el.addEventListener('load', () => (this.dirty = true), { once: true });
          el._late = true;
        } else x.drawImage(el, b.left - box.left, b.top - box.top, b.width, b.height);
        continue;
      }
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden') continue;
      x.fillStyle = x.strokeStyle = s.color;
      x.globalAlpha = +el.dataset.ink || 1;
      if (el.tagName === 'svg') {
        const k = b.width / el.viewBox.baseVal.width;
        x.save();
        x.translate(b.left - box.left, b.top - box.top);
        x.scale(k, k);
        x.lineWidth = +el.getAttribute('stroke-width') || 2;
        x.lineCap = x.lineJoin = 'round';
        for (const p of $$('path', el)) {
          const path = new Path2D(p.getAttribute('d'));
          if (p.getAttribute('fill') === 'currentColor') x.fill(path);
          else x.stroke(path);
        }
        x.restore();
        x.globalAlpha = 1;
        continue;
      }
      const text = el.textContent.trim();
      x.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      x.fontStretch = el.dataset.wide || this.wide || 'normal';
      x.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing;
      const m = x.measureText(text),
        base = b.top - box.top + b.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      x.save();
      x.translate(b.left - box.left, base);
      if (m.width > 1) x.scale(b.width / m.width, 1);
      x.fillText(text, 0, 0);
      x.restore();
      x.globalAlpha = 1;
    }
  }
}

/** What all of them know: the round box, the room behind, and lamps to mirror. */
const COMMON = `
uniform vec2 uRes,uSun,uClip; uniform float uPx,uOn; uniform vec3 uGlow; uniform sampler2D uBack;
float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 back(vec2 p){return pow(texture(uBack,vec2(p.x/uRes.x,1.-p.y/uRes.y)).rgb,vec3(2.2));}
float lamp(vec2 q,vec2 b,float s){vec2 d=abs(q)-b+s;return 1.-smoothstep(-s,s,length(max(d,0.))+min(max(d.x,d.y),0.)-s*.5);}
float within(float y){return smoothstep(uClip.x,uClip.x+14.,y)*(1.-smoothstep(uClip.y-14.,uClip.y,y));}
vec3 out3(vec3 c){c=max(c,0.);c=c/(1.+max(c-.92,0.)*.6);return pow(c,vec3(1./2.2));}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;

const GLASS = `
out vec4 o;${COMMON}
uniform float uMag,uShade; uniform vec4 uG[3],uForm,uTint,uInkAt; uniform float uR[3]; uniform sampler2D uInk;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float gsd(vec2 p){float d=1e4;for(int i=0;i<3;i++)if(uG[i].z>.6)d=smin(d,sdBox(p-uG[i].xy,uG[i].zw,min(uR[i],min(uG[i].z,uG[i].w))),i==0?18.:46.);return d;}
float gh(vec2 p){ // how high the glass stands: a round edge, and a very slight swelling towards the middle
  float d=gsd(p);if(d>=0.)return 0.;
  float b=min(uForm.y,min(uG[0].z,uG[0].w)),x=clamp(-d/b,0.,1.),e=pow(1.-pow(1.-x,2.4),1./2.4);
  vec2 k=(p-uG[0].xy)/uG[0].zw;float j=max(0.,1.-k.x*k.x)*max(0.,1.-k.y*k.y); // without a fold, or letters would break there
  return min(uForm.x,b*1.25)*(e*(1.-uForm.z)+uForm.z*j);
}
vec4 print_(vec2 p){vec2 q=(p-uInkAt.xy)/uInkAt.zw;return uInkAt.z>0.&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.?texture(uInk,q):vec4(0);}
vec4 under(vec2 p,out vec3 ink){ // the room, and what stands here in its own colours
  vec3 c=mix(back(p),uTint.rgb,uTint.a);vec4 k=print_(p);ink=k.a>0.?pow(clamp(k.rgb/k.a,0.,1.),vec3(2.2)):vec3(0);
  return vec4(mix(c,ink,k.a),k.a);
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx;
  float d=gsd(p),cov=clamp(.5-d*uPx,0.,1.);vec2 sun=normalize(uSun);
  // beside the glass: its shadow, and the light it gathers on the far side
  float s1=gsd(p-sun*uForm.x*.42),sh=.38*exp(-max(s1,0.)*max(s1,0.)/(uForm.x*uForm.x*.22))+.16*exp(-max(d,0.)/2.6);
  float s2=gsd(p-sun*uForm.x*.85),lit=smoothstep(uForm.x*.34,-uForm.x*.62,s2)*exp(-max(d,0.)/(uForm.x*.42));
  vec4 c=vec4(pow(uGlow*lit*.30,vec3(1./2.2))*.55,clamp(sh*(1.-lit*.8)*uShade,0.,1.));
  if(cov>0.){
    const float e=.7;vec3 n=normalize(vec3(gh(p-vec2(e,0))-gh(p+vec2(e,0)),gh(p-vec2(0,e))-gh(p+vec2(0,e)),2.*e));
    float h=gh(p),ct=n.z;vec2 m=uG[0].xy;vec3 g=vec3(0),ic=vec3(0),x;float ink=0.;
    for(int k=0;k<3;k++){ // each colour takes its own way through
      float ior=1.50+(float(k)-1.)*.030;vec3 r=refract(vec3(0,0,-1),n,1./ior);
      vec2 q=p+r.xy/max(-r.z,.1)*(h*1.5+3.);q=m+(q-m)/uMag;vec4 s=under(q,x);ink+=s.a/3.;
      if(k==0)g.r=s.r;else if(k==1){g.g=s.g;ic=x;}else g.b=s.b;
    }
    float to=dot(normalize(n.xy+1e-5),sun),rim=smoothstep(.95,.35,ct);
    vec3 r=reflect(vec3(0,0,-1),n),room=back(p+r.xy*vec2(110.,150.))*1.15+uGlow*.10;
    g*=1.-rim*(.34-.24*to);
    g=mix(mix(g,room,(.045+.955*pow(1.-ct,4.))*.85),ic,ink*.8*ct); // what is printed keeps its colour through every reflection
    // one window and one long lamp stand in the room
    vec3 W=normalize(vec3(-sun*1.75,1.)),U=normalize(cross(W,vec3(0,1,.2))),V=cross(U,W);float f=dot(r,W);
    if(f>0.){vec2 q=vec2(dot(r,U),dot(r,V))/f;g=mix(g,vec3(1.05),lamp(q,vec2(.30,.42),.10)*.88);}
    W=normalize(vec3(0.,-2.5,1.));U=vec3(1,0,0);V=cross(U,W);f=dot(r,W);
    if(f>0.){vec2 q=vec2(dot(r,U),dot(r,V))/f;g=mix(g,vec3(1.02),lamp(q,vec2(2.4,.13),.09)*.46);}
    // light that went in on one side comes out along the other
    g+=uGlow*rim*pow(max(to,0.),2.)*(1.-smoothstep(.45,.15,ct))*.85;
    g*=1.-.34*smoothstep(1.7,.2,-d)*(.8-.45*to);
    c=mix(c,vec4(out3(g),1.),cov);
  }
  o=c*uOn*within(p.y);
}`;

/** A tube of glass that lies on the wall, and in it something thick and bright up to a level. */
const TUBE = `
out vec4 o;${COMMON}
uniform vec4 uBox; uniform vec3 uA,uB; uniform float uLevel,uFlow,uLean,uCast;
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx,q=p-uBox.xy,sun=normalize(uSun);float R=uBox.w,L=uBox.z-R,px=1./uPx;
  vec2 v=q-vec2(clamp(q.x,-L,L),0.);float d=length(v)-R,cov=clamp(.5-d*uPx,0.,1.);
  // the liquid: a round front that runs on when it moves
  float r=R*.80,x0=-L,x1=max(x0,mix(-uBox.z+r*.4,uBox.z-R*.2-r,uLevel)),lean=uLean*(1.-pow(q.y/r,2.));
  vec2 k=vec2(q.x-lean*r*smoothstep(x1-r*2.,x1+r*.5,q.x),q.y);k.x-=clamp(k.x,x0,x1);
  float full=step(.002,uLevel),dl=length(k)-r;
  // on the wall: the shadow of the tube, and coloured light under what is full
  vec2 w=p-sun*min(R*.55,8.)-uBox.xy;float ds=length(w-vec2(clamp(w.x,-L,L),0.))-R,dc=length(w-vec2(clamp(w.x,x0,x1),0.))-R*.55;
  float sh=.38*exp(-max(ds+R*.25,0.)*max(ds+R*.25,0.)/(R*R*.12))+.18*exp(-max(d,0.)/2.6),glow=exp(-max(dc,0.)/(R*.42))*full*uCast*(1.-smoothstep(R*.9,R*2.1,d));
  vec4 c=vec4(pow(uB*.34*glow,vec3(1./2.2))*.62,clamp(sh*(1.-glow*.35),0.,1.));
  if(cov>0.){
    vec3 n=vec3(v/R,0.);n.z=sqrt(max(1.-dot(n.xy,n.xy),0.));float ct=n.z,to=dot(normalize(n.xy+1e-5),sun);
    // empty glass: the wall seen through it, darker where the glass is thick
    vec3 g=back(p+n.xy*R*.55)*(.60-.22*smoothstep(.55,.95,length(n.xy)));
    float cl=clamp(.5-dl*uPx*.7,0.,1.)*full;
    if(cl>0.){
      vec3 m=vec3(k/r,0.);m.z=sqrt(max(1.-dot(m.xy,m.xy),0.));float a=dot(m.xy,sun),e=length(m.xy),lit=dot(m.xy/max(e,.001),sun);
      float swirl=vn(vec2(q.x/R*.55-uFlow,q.y/R*1.3+3.))*.6+vn(vec2(q.x/R*1.3-uFlow*1.6,q.y/R*2.2+9.))*.4;
      vec3 b=mix(uA,uB,clamp(.30+.62*m.z+(swirl-.5)*.42,0.,1.));
      b*=1.-.42*smoothstep(.15,.95,-a)*(1.-m.z*.4);
      b+=uB*vec3(1.,.95,.9)*.85*smoothstep(.25,.80,e)*(1.-smoothstep(.86,1.,e))*smoothstep(-.1,.9,lit); // the light collects on the far side
      float top=smoothstep(.15,.95,-lit);
      b=mix(b,vec3(1.,.98,.95),.80*exp(-pow((e-.66)/.085,2.))*top);
      b=mix(b,b+vec3(.20),exp(-pow((e-.42)/.17,2.))*.8*top);
      g=mix(g,b,cl);
    }
    float rim=smoothstep(.55,.12,ct);
    g=mix(g,back(p+vec2(0.,-60.))*1.2+uGlow*.16,(.04+.96*pow(1.-ct,3.4))*.62);
    g+=uGlow*rim*pow(max(to,0.),1.5)*.34;
    g=mix(g,vec3(1.03),.62*exp(-pow((length(n.xy)-.84)/.05,2.))*smoothstep(.30,.95,-to));
    g*=1.-.30*smoothstep(1.8,.2,-d);
    c=mix(c,vec4(out3(g),1.),cov);
  }
  o=c*uOn*within(p.y);
}`;

/** A wheel of titanium in a slot, knurled like the grip of a barbell, turned from the side. */
const WHEEL = `
out vec4 o;${COMMON}
uniform vec4 uBox; uniform float uTurn,uHeld; uniform vec3 uWall;
vec3 room(vec3 r){ // a bright window high on the left, a softer one on the right, and the wall below
  float e=-r.y,w=smoothstep(.10,.62,dot(r,normalize(vec3(-uSun.x*.9,-.72,.52)))),s=smoothstep(.35,.95,dot(r,normalize(vec3(.92,-.22,.30))));
  vec3 c=mix(uWall*.75+.035,vec3(.30,.31,.33),smoothstep(-.55,.75,e));
  return c+vec3(1.42,1.36,1.27)*w*w+vec3(.36,.39,.44)*s;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx,q=p-uBox.xy,b=uBox.zw;float rr=b.y*.62,d=sdBox(q,b,rr),cov=clamp(.5-d*uPx,0.,1.);
  // the edge of the slot catches the light below and to the right
  float to=dot(normalize(q/b+1e-5),normalize(uSun)),ring=exp(-pow(max(d-.4,0.)/1.5,2.));
  vec4 c=vec4(vec3(.95,.93,.90)*ring*max(to,0.)*.42,ring*(.16+.34*max(to,0.)));
  c+=vec4(0,0,0,.30*exp(-max(d,0.)/3.)*(1.-max(to,0.)));
  if(cov>0.){
    float R=b.x*1.03,sx=clamp(q.x/R,-.999,.999),cx=sqrt(1.-sx*sx),th=asin(sx)+uTurn,y=q.y/b.y;
    // from the middle outwards: the knurled band, a groove, a polished ring
    float band=smoothstep(.72,.70,abs(y)),groove=smoothstep(.045,.0,abs(abs(y)-.735));
    float N=R/5.4,u=th*N,v=q.y/5.4;vec2 g=vec2(u+v,u-v)*.5,t=fract(g)*2.-1.,a=1.-abs(t);
    float aa=clamp(1.-fwidth(g.x)*1.7,0.,1.); // where they stand too close to see, the bars melt into one shade
    vec2 tilt=a.x<a.y?vec2(sign(t.x))*vec2(1.,1.):vec2(sign(t.y))*vec2(1.,-1.);
    vec3 nn=vec3(sx,0.,cx),T=vec3(cx,0.,-sx);
    vec3 n1=normalize(nn+(T*tilt.x+vec3(0,1,0)*tilt.y)*.46),n2=normalize(nn+vec3(0,1,0)*(abs(y)>.76?sign(y)*smoothstep(.76,1.05,abs(y))*1.6:0.)+T*(vn(vec2(th*3.,q.y*2.2))-.5)*.05);
    vec3 f=vec3(0.,0.,-1.),tint=vec3(.70,.665,.615);
    float cut=min(a.x,a.y);vec3 kn=vec3(0);
    for(int i=0;i<4;i++){vec2 s=vec2(i<2?1.:-1.,i%2==0?1.:-1.);kn+=room(reflect(f,normalize(nn+(T*s.x+vec3(0,1,0)*s.y)*.32)))*.25;}
    vec3 k1=room(reflect(f,n1))*mix(.34,1.,smoothstep(.0,.30,cut));k1=mix(kn*.80,k1,aa);
    vec3 m=mix(room(reflect(f,n2)),k1,band)*tint;
    m*=1.-.75*groove;
    m*=mix(.16,1.,smoothstep(.0,.55,cx)); // it turns away into the dark at both ends
    // the slot throws its shadow on the wheel
    vec2 e=p-normalize(uSun)*5.-uBox.xy;m*=mix(.22,1.,smoothstep(1.,-9.,sdBox(e,b,rr)));m*=mix(.30,1.,smoothstep(0.,-3.,d));
    m*=1.+uHeld*.10;
    c=mix(c,vec4(out3(m),1.),cov);
  }
  o=c*uOn*within(p.y);
}`;

/** One piece of glass. Places are pixels of the stage. On its way it draws a drop of itself behind it, as something thick would. */
class Lens {
  constructor(opt = {}) {
    const S = (hz, d) => new Spring(0, hz, d);
    this.parts = [
      { x: S(2.1, 0.78), y: S(2.1, 0.78), w: S(2.7, 0.6), h: S(2.7, 0.6), r: S(2.6, 1) },
      { x: S(1.25, 1), y: S(1.25, 1), w: S(0, 1), h: S(0, 1), r: S(0, 1) },
      { x: S(0, 1), y: S(0, 1), w: S(0, 1), h: S(0, 1), r: S(0, 1) },
    ];
    this.round = false;
    this.on = new Spring(0, 3.4, 1);
    this.lift = new Spring(0, 3, 0.7);
    Object.assign(this, { tall: 20, bevel: 15, dome: 0.1, mag: 1.05, shade: 1, tint: 0, ink: null, order: 0, tail: 0.5 }, opt);
    Glass.all.push(this);
  }
  /** Half the width and height around a middle. */
  put(x, y, w, h, r = Math.min(w, h), now) {
    const p = this.parts[0],
      round = (a) => a.r >= Math.min(a.w, a.h) - 0.5;
    this.round = round({ w, h, r }) && (now || round({ w: p.w.v, h: p.h.v, r: this.round ? 1e3 : p.r.v })); // what is round stays round on its way
    [p.x.to, p.y.to, p.w.to, p.h.to, p.r.to] = [x, y, w, h, r];
    if (!now) return;
    for (const k in p) p[k].jump(p[k].to);
    for (const k of ['x', 'y']) this.parts[1][k].jump(p[k].to);
  }
  /** Lies down on an element. */
  cover(el, { pad = 0, r, now } = {}) {
    const a = rect(Glass.stage),
      b = rect(el);
    this.put(b.left - a.left + b.width / 2, b.top - a.top + b.height / 2, b.width / 2 + pad, b.height / 2 + pad, r ?? (parseFloat(getComputedStyle(el).borderRadius) || 0) + pad, now);
  }
  /** How wide the round edge is; with `slim` never more than that part of a small piece, so that its words stay flat. */
  get edge() {
    const { w, h } = this.parts[0],
      b = this.bevel * (1 + this.lift.v * 0.25);
    return this.slim && !this.round ? Math.min(b, this.slim * Math.max(1, Math.min(w.v, h.v))) : b;
  }
  get x() {
    return this.parts[0].x.v;
  }
  get y() {
    return this.parts[0].y.v;
  }
  step(dt) {
    const [p, t] = this.parts;
    for (const k in p) p[k].step(dt);
    t.x.to = p.x.v;
    t.y.to = p.y.v;
    t.x.step(dt);
    t.y.step(dt);
    const far = Math.hypot(t.x.v - p.x.v, t.y.v - p.y.v),
      much = still.matches ? 0 : this.tail * clamp((far - 6) / 70, 0, 1);
    t.w.v = p.w.v * much;
    t.h.v = p.h.v * much;
    t.r.v = 1e3;
    this.on.step(dt);
    this.lift.step(dt);
  }
}

/** A level in a tube that is part of the page. */
class Tube {
  constructor(el, deep, bright, { order = 0 } = {}) {
    Object.assign(this, { el, a: deep, b: bright, order, level: new Spring(0, 0.62, 0.92), on: { v: 0 }, flow: 0 });
    Glass.more.push(this);
  }
  /** How much of it is full, from 0 to 1. */
  set(part, now) {
    this.level.to = clamp(part, 0, 1);
    if (now) this.level.jump(this.level.to);
    this.el.style.setProperty('--part', this.level.to.toFixed(4));
  }
  step(dt) {
    this.level.step(dt);
    this.flow += this.level.vel * dt * 9;
  }
  values(g, box) {
    return [g.tube, { uBox: box, uA: this.a, uB: this.b, uLevel: this.level.v, uFlow: this.flow, uLean: clamp(this.level.vel * 1.3, -0.7, 0.7), uCast: clamp(0.72 - (g.wall[0] * 0.3 + g.wall[1] * 0.6 + g.wall[2] * 0.1) * 1.8, 0.1, 0.72) }, box[3] * 2.4 + 6];
  }
}
/** The titanium wheel. Its turn is the way the finger went over it. */
class Wheel {
  constructor(el) {
    Object.assign(this, { el, order: 0, turn: 0, on: { v: 0 }, held: new Spring(0, 4, 1) });
    Glass.more.push(this);
  }
  step(dt) {
    this.held.step(dt);
  }
  values(g, box) {
    return [g.wheel, { uBox: box, uTurn: this.turn / box[2], uHeld: this.held.v, uWall: g.wall }, 14];
  }
}
/** The clear sheet in front of the screen on which all glass is drawn. */
class Glass {
  static all = [];
  static more = [];
  /** back(gl) gives a program and its values for drawing the room, small, into the glass's own memory. */
  constructor(stage, canvas, back) {
    Glass.stage = stage;
    this.stage = stage;
    const gl = (this.gl = new GL(canvas, { alpha: true, premultipliedAlpha: true }));
    this.ok = !!gl.g;
    everyFrame((t, dt) => [...Glass.all, ...Glass.more].forEach((l) => l.step(dt)));
    if (!this.ok) return;
    this.glass = gl.program(GLASS);
    this.tube = gl.program(TUBE);
    this.wheel = gl.program(WHEEL);
    this.back = back(gl);
    this.blank = gl.texture();
    gl.g.texImage2D(gl.g.TEXTURE_2D, 0, gl.g.RGBA, 1, 1, 0, gl.g.RGBA, gl.g.UNSIGNED_BYTE, new Uint8Array(4));
    Object.assign(this, { sun: [0.42, 0.9], glow: [1, 1, 1], pane: [1, 1, 1], wall: [0.2, 0.2, 0.2], shade: 1, scale: 2, old: [], fresh: true });
  }
  size() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h || !this.ok) return;
    const c = this.gl.canvas,
      d = Math.min(this.scale, Math.max(1, devicePixelRatio)),
      W = Math.round(w * d),
      H = Math.round(h * d);
    Object.assign(this, { w, h, d, fresh: true });
    if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H });
    const bw = Math.round(w * 0.36),
      bh = Math.round(h * 0.36);
    if (this.behind?.w !== bw || this.behind?.h !== bh) {
      this.behind?.free();
      this.behind = this.gl.target(bw, bh, this.gl.g.RGBA8);
    }
    for (const l of Glass.all) if (l.ink) l.ink.dirty = true;
  }
  /** changed: the room looks different from the last time. */
  draw(t, changed) {
    const { gl, w, h, d } = this,
      g = gl.g;
    if (!this.ok || gl.lost || !w) return;
    if (this.over) {
      gl.into(null);
      g.disable(g.SCISSOR_TEST);
      g.disable(g.BLEND);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
      this.fresh = true;
      return void this.over(t);
    }
    const at = rect(this.stage),
      list = [
        ...Glass.all.filter((l) => l.on.v > 0.004 && l.parts[0].w.v > 0.6 && l.parts[0].h.v > 0.6),
        ...Glass.more.filter((l) => l.el.offsetParent && (l.on.v = seen(l.el)) > 0.004).map((l) => ((l.at = boxOf(l.el)), l)),
      ].sort((a, b) => a.order - b.order),
      now = [];
    for (const l of list) {
      if (l.at) now.push(...l.at, l.on.v, l.level?.v ?? l.turn, l.level?.vel ?? l.held.v);
      else {
        const b = l.ink && rect(l.ink.el);
        if (b) l.inkAt = [b.left - at.left, b.top - at.top, b.width, b.height];
        for (const p of l.parts) now.push(p.x.v, p.y.v, p.w.v, p.h.v, p.r.v);
        now.push(l.on.v, l.lift.v, l.ink?.dirty ? t : 0, ...(l.ink ? l.inkAt : [0]));
      }
    }
    if (!changed && !this.fresh && now.length === this.old.length && now.every((v, i) => Math.abs(v - this.old[i]) < 0.004)) return;
    this.fresh = false;
    this.old = now;
    g.disable(g.BLEND);
    if (list.length && (changed || !this.seen)) {
      gl.into(this.behind);
      this.back(this.behind.w, this.behind.h);
      gl.quad();
      this.seen = true;
    }
    if (changed && !list.length) this.seen = false;
    gl.into(null);
    g.disable(g.SCISSOR_TEST);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    if (!list.length) return;
    g.enable(g.SCISSOR_TEST);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    for (const l of list) {
      const [top, end] = l.clip || this.clip || [-60, h + 60],
        all = { uRes: [w, h], uPx: d, uSun: this.sun, uOn: clamp(l.on.v, 0, 1), uClip: [top, end], uGlow: this.glow, uBack: { tex: this.behind.tex, unit: 1 } };
      let box, use;
      if (l.at) {
        const [prog, more, m] = l.values(this, l.at),
          [x, y, a, b] = l.at;
        box = [x - a - m, y - b - m, x + a + m, y + b + m];
        use = () => prog.use({ ...all, ...more });
      } else {
        const G = new Float32Array(12),
          R = new Float32Array(3),
          tall = l.tall * (1 + l.lift.v * 0.5),
          m = tall * 2.1 + 8;
        box = [1e9, 1e9, -1e9, -1e9];
        l.parts.forEach((p, i) => {
          const a = [p.x.v, p.y.v, Math.max(0, p.w.v), Math.max(0, p.h.v)];
          G.set(a, i * 4);
          R[i] = i || l.round ? 1e3 : Math.max(0, p.r.v);
          if (a[2] < 0.6 || a[3] < 0.6) return void (G[i * 4 + 2] = 0);
          box = [Math.min(box[0], a[0] - a[2] - m), Math.min(box[1], a[1] - a[3] - m), Math.max(box[2], a[0] + a[2] + m), Math.max(box[3], a[1] + a[3] + m)];
        });
        const k = l.ink;
        if (k) {
          k.tex ??= gl.texture();
          if (k.dirty) {
            k.dirty = false;
            k.paint(Math.min(3, Math.max(2, d)));
            g.activeTexture(g.TEXTURE0);
            g.bindTexture(g.TEXTURE_2D, k.tex);
            g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
            g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, k.canvas);
            g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          }
        }
        use = () =>
          this.glass.use({ ...all, uMag: l.mag + l.lift.v * 0.05, uShade: this.shade * l.shade, uG: { list: 4, data: G }, uR: { list: 1, data: R }, uForm: [tall, l.edge, l.dome, 0], uTint: [...this.pane, l.tint], uInkAt: k ? l.inkAt : [0, 0, 0, 0], uInk: { tex: k ? k.tex : this.blank, unit: 2 } });
      }
      const x0 = clamp(Math.floor(box[0] * d), 0, w * d),
        x1 = clamp(Math.ceil(box[2] * d), 0, w * d),
        y0 = clamp(Math.floor(Math.max(box[1], top) * d), 0, h * d),
        y1 = clamp(Math.ceil(Math.min(box[3], end) * d), 0, h * d);
      if (x1 <= x0 || y1 <= y0) continue;
      g.scissor(x0, Math.round(h * d) - y1, x1 - x0, y1 - y0);
      use();
      gl.quad();
    }
    g.disable(g.SCISSOR_TEST);
    g.disable(g.BLEND);
  }
}
