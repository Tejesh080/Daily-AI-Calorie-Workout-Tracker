'use strict';
/* global $$, clamp, everyFrame, GL, rect, Spring, still */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// What a finger does to the background, and the glass that lies on whatever is chosen.
// The words on the screen are ordinary text. Only where glass lies on them it draws them itself, bent and a little larger.

/** The surface of a thick liquid as a coarse net: it is pulled along by a finger, rings run through it, and it comes to rest. */
class Skin {
  constructor(speed = 1.5, calm = 2.2) {
    Object.assign(this, { W: 44, H: 92, speed, calm });
    const n = this.W * this.H;
    this.data = new Float32Array(n * 4); // pulled sideways, pulled up, height, light
    this.v = new Float32Array(n);
    this.busy = 0;
  }
  /** x and y from 0 to 1, y going down; far is the reach in parts of the height. */
  each(x, y, far, f) {
    const { W, H } = this,
      wide = this.wide || 0.5,
      X = x * W - 0.5,
      Y = (1 - y) * H - 0.5,
      ry = far * H,
      rx = (far / wide) * W;
    for (let j = Math.max(0, Math.floor(Y - ry * 2.4)); j <= Math.min(H - 1, Y + ry * 2.4); j++)
      for (let i = Math.max(0, Math.floor(X - rx * 2.4)); i <= Math.min(W - 1, X + rx * 2.4); i++) {
        const d = ((i - X) / rx) ** 2 + ((j - Y) / ry) ** 2;
        f(j * W + i, Math.exp(-d));
      }
    this.busy = 3;
  }
  /** Something moved over it by dx, dy (parts of the height). */
  pull(x, y, dx, dy, far = 0.09, light = 1) {
    const a = this.data,
      far2 = Math.hypot(dx, dy);
    this.each(x, y, far, (k, w) => {
      a[k * 4] = clamp(a[k * 4] + dx * 3 * w, -0.9, 0.9);
      a[k * 4 + 1] = clamp(a[k * 4 + 1] - dy * 3 * w, -0.9, 0.9);
      a[k * 4 + 3] = Math.min(1, a[k * 4 + 3] + far2 * 9 * w * light);
    });
  }
  /** A drop falls on it. */
  drop(x, y, deep = 1, far = 0.045) {
    this.each(x, y, far, (k, w) => {
      this.v[k] -= 3.4 * deep * w;
      this.data[k * 4 + 3] = Math.min(1, this.data[k * 4 + 3] + 0.5 * deep * w);
    });
  }
  step(dt) {
    if (still.matches || this.busy <= 0) return;
    this.busy -= dt;
    const { W, H, data: a, v } = this,
      n = Math.max(1, Math.ceil(dt / 0.012)),
      h = dt / n,
      c = (this.speed * H) / 4;
    for (let s = 0; s < n; s++) {
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const k = j * W + i,
            z = a[k * 4 + 2],
            l = a[(i ? k - 1 : k) * 4 + 2] + a[(i < W - 1 ? k + 1 : k) * 4 + 2] + a[(j ? k - W : k) * 4 + 2] + a[(j < H - 1 ? k + W : k) * 4 + 2] - 4 * z;
          v[k] += (c * c * l - 5 * z - this.calm * v[k]) * h;
        }
      for (let k = 0; k < W * H; k++) a[k * 4 + 2] += v[k] * h;
    }
    const back = Math.exp(-dt * 0.9),
      dim = Math.exp(-dt * 1.25);
    for (let k = 0; k < W * H; k++) {
      a[k * 4] *= back;
      a[k * 4 + 1] *= back;
      a[k * 4 + 3] *= dim;
    }
  }
  /** Hands the net to a graphics context. */
  into(gl, tex) {
    const g = gl.g;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, tex);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, this.W, this.H, 0, g.RGBA, g.FLOAT, this.data);
  }
}

/**
 * A picture of the words and signs of one control (green) and of the white plates below them (red), for the glass to
 * bend. plates() lists them as [element, is it a hole]; below(pen, w, h) draws some by hand.
 */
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
    x.fillStyle = '#f00';
    for (const [el, hole] of this.plates?.() || []) {
      const b = rect(el);
      if (hole) x.globalCompositeOperation = 'destination-out';
      x.beginPath();
      x.roundRect(b.left - box.left, b.top - box.top, b.width, b.height, Math.min(parseFloat(getComputedStyle(el).borderRadius) || 0, b.width / 2, b.height / 2));
      x.fill();
      x.globalCompositeOperation = 'source-over';
    }
    this.below?.(x, box.width, box.height);
    x.fillStyle = x.strokeStyle = '#0f0';
    x.textBaseline = 'alphabetic';
    if (this.draw) return this.draw(x, box.width, box.height);
    for (const el of $$('[data-ink]', this.el)) {
      const b = rect(el),
        s = getComputedStyle(el);
      if (!b.width || s.visibility === 'hidden') continue;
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
        continue;
      }
      const text = s.textTransform === 'uppercase' ? el.textContent.toUpperCase() : el.textContent.trim();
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
    }
    x.globalAlpha = 1;
  }
}

const GLASS = `
out vec4 o;
uniform vec2 uRes,uSun,uClip; uniform float uPx,uMag,uOn,uShade; uniform vec4 uG[3],uForm,uTint,uInkAt; uniform float uR[3]; uniform vec3 uInkC,uGlow,uDeep; uniform sampler2D uBack,uInk;
float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float gsd(vec2 p){float d=1e4;for(int i=0;i<3;i++)if(uG[i].z>.6)d=smin(d,sdBox(p-uG[i].xy,uG[i].zw,min(uR[i],min(uG[i].z,uG[i].w))),18.);return d;}
float gh(vec2 p){ // how high the glass stands: a round edge, and a very slight swelling towards the middle
  float d=gsd(p);if(d>=0.)return 0.;
  float m=1e4;for(int i=0;i<3;i++)if(uG[i].z>.6)m=min(m==1e4?0.:m,min(uG[i].z,uG[i].w))+(m==1e4?min(uG[i].z,uG[i].w):0.);
  float b=min(uForm.y,m),x=clamp(-d/b,0.,1.),e=pow(1.-pow(1.-x,2.4),1./2.4),j=0.;
  for(int i=0;i<3;i++)if(uG[i].z>.6){vec2 k=(p-uG[i].xy)/uG[i].zw;j=max(j,max(0.,1.-k.x*k.x)*max(0.,1.-k.y*k.y));} // without a fold, or letters would break there
  return min(uForm.x,b*1.25)*(e*(1.-uForm.z)+uForm.z*j);
}
vec3 back(vec2 p){return pow(texture(uBack,vec2(p.x/uRes.x,1.-p.y/uRes.y)).rgb,vec3(2.2));}
vec4 under(vec2 p){ // the background, the white plates on it, and how much of a letter stands here
  vec3 c=mix(back(p),uTint.rgb,uTint.a);vec2 q=(p-uInkAt.xy)/uInkAt.zw;
  vec2 k=uInkAt.z>0.&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.?texture(uInk,q).rg:vec2(0);
  return vec4(mix(c*(1.-k.r)+vec3(.95)*k.r,uInkC,k.g),k.g);
}
float lamp(vec2 q,vec2 b,float s){vec2 d=abs(q)-b+s;return 1.-smoothstep(-s,s,length(max(d,0.))+min(max(d.x,d.y),0.)-s*.5);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y*uPx-gl_FragCoord.y)/uPx;
  float d=gsd(p),cov=clamp(.5-d*uPx,0.,1.);vec2 sun=normalize(uSun);
  // beside the glass: its shadow, and the light it gathers on the far side
  float s1=gsd(p-sun*uForm.x*.55),sh=.34*exp(-max(s1,0.)*max(s1,0.)/(uForm.x*uForm.x*.9))+.16*exp(-max(d,0.)/3.5);
  float s2=gsd(p-sun*uForm.x*.85),lit=smoothstep(uForm.x*.34,-uForm.x*.62,s2)*exp(-max(d,0.)/(uForm.x*.42));
  vec4 c=vec4(pow(uGlow*lit*.30,vec3(1./2.2))*.55,clamp(sh*(1.-lit*.8)*uShade,0.,1.));
  if(cov>0.){
    const float e=.7;vec3 n=normalize(vec3(gh(p-vec2(e,0))-gh(p+vec2(e,0)),gh(p-vec2(0,e))-gh(p+vec2(0,e)),2.*e));
    float h=gh(p),ct=n.z;vec2 m=vec2(0);float ws=1e-5;
    for(int i=0;i<3;i++)if(uG[i].z>.6){float w=exp(-max(sdBox(p-uG[i].xy,uG[i].zw,min(uR[i],min(uG[i].z,uG[i].w))),-30.)/9.);m+=uG[i].xy*w;ws+=w;}
    m/=ws;vec3 g=vec3(0);float ink=0.;
    for(int k=0;k<3;k++){ // each colour takes its own way through
      float ior=1.50+(float(k)-1.)*.030;vec3 r=refract(vec3(0,0,-1),n,1./ior);
      vec2 q=p+r.xy/max(-r.z,.1)*(h*1.5+3.);q=m+(q-m)/uMag;vec4 s=under(q);ink+=s.a/3.;
      if(k==0)g.r=s.r;else if(k==1)g.g=s.g;else g.b=s.b;
    }
    float to=dot(normalize(n.xy+1e-5),sun),rim=smoothstep(.95,.35,ct);
    vec3 r=reflect(vec3(0,0,-1),n),room=back(p+r.xy*vec2(110.,150.))*1.15+uGlow*.10;
    g*=1.-rim*(.34-.24*to);
    g=mix(mix(g,room,(.045+.955*pow(1.-ct,4.))*.85),uInkC,ink*.8*ct); // letters keep their colour through every reflection
    // one window and one long lamp stand in the room
    vec3 W=normalize(vec3(-sun*1.75,1.)),U=normalize(cross(W,vec3(0,1,.2))),V=cross(U,W);float f=dot(r,W);
    if(f>0.){vec2 q=vec2(dot(r,U),dot(r,V))/f;g=mix(g,vec3(1.05),lamp(q,vec2(.30,.42),.10)*.88);}
    W=normalize(vec3(0.,-2.5,1.));U=vec3(1,0,0);V=cross(U,W);f=dot(r,W);
    if(f>0.){vec2 q=vec2(dot(r,U),dot(r,V))/f;g=mix(g,vec3(1.02),lamp(q,vec2(2.4,.13),.09)*.46);}
    // light that went in on one side comes out along the other
    g+=uGlow*rim*pow(max(to,0.),2.)*(1.-smoothstep(.45,.15,ct))*.85;
    g*=1.-.34*smoothstep(1.7,.2,-d)*(.8-.45*to);
    g=g/(1.+max(g-.92,0.)*.6);
    c=mix(c,vec4(pow(max(g,0.),vec3(1./2.2)),1.),cov);
  }
  o=c*uOn*smoothstep(uClip.x,uClip.x+14.,p.y)*(1.-smoothstep(uClip.y-14.,uClip.y,p.y));
}`;

/** One piece of glass (or up to three that run into each other). Places are pixels of the stage. */
class Lens {
  constructor(opt = {}) {
    const S = (hz, d) => new Spring(0, hz, d);
    this.parts = Array.from({ length: 3 }, () => ({ x: S(2.1, 0.78), y: S(2.1, 0.78), w: S(2.7, 0.6), h: S(2.7, 0.6), r: S(2.6, 1) }));
    this.round = [false, false, false];
    this.on = new Spring(0, 3.4, 1);
    this.lift = new Spring(0, 3, 0.7);
    Object.assign(this, { tall: 20, bevel: 15, dome: 0.1, mag: 1.05, shade: 1, tint: [1, 1, 1, 0], inkC: [1, 1, 1], ink: null, order: 0, clip: null }, opt);
    Glass.all.push(this);
  }
  /** Half the width and height around a middle. */
  put(x, y, w, h, r = Math.min(w, h), now, i = 0) {
    const p = this.parts[i],
      round = (a) => a.r >= Math.min(a.w, a.h) - 0.5;
    this.round[i] = round({ w, h, r }) && (now || round({ w: p.w.v, h: p.h.v, r: this.round[i] ? 1e3 : p.r.v })); // what is round stays round on its way
    [p.x.to, p.y.to, p.w.to, p.h.to, p.r.to] = [x, y, w, h, r];
    if (now) for (const k in p) p[k].jump(p[k].to);
  }
  /** Lies down on an element. */
  cover(el, { pad = 0, r, now, i = 0 } = {}) {
    const a = rect(Glass.stage),
      b = rect(el);
    this.put(b.left - a.left + b.width / 2, b.top - a.top + b.height / 2, b.width / 2 + pad, b.height / 2 + pad, r ?? (parseFloat(getComputedStyle(el).borderRadius) || 0) + pad, now, i);
  }
  /** How wide the round edge is; with `slim` never more than that part of a small piece, so that its words stay flat. */
  get edge() {
    const { w, h } = this.parts[0],
      b = this.bevel * (1 + this.lift.v * 0.25);
    return this.slim && !this.round[0] ? Math.min(b, this.slim * Math.max(1, Math.min(w.v, h.v))) : b;
  }
  get x() {
    return this.parts[0].x.v;
  }
  get y() {
    return this.parts[0].y.v;
  }
  step(dt) {
    for (const p of this.parts) for (const k in p) p[k].step(dt);
    this.on.step(dt);
    this.lift.step(dt);
  }
}

/** The clear sheet in front of the screen on which all glass is drawn. */
class Glass {
  static all = [];
  /** back(gl) gives a program and its values for drawing the background, small, into the glass's own memory. */
  constructor(stage, canvas, back) {
    Glass.stage = stage;
    this.stage = stage;
    const gl = (this.gl = new GL(canvas, { alpha: true, premultipliedAlpha: true }));
    this.ok = !!gl.g;
    if (!this.ok) return;
    this.glass = gl.program(GLASS);
    this.back = back(gl);
    this.blank = gl.texture();
    gl.g.texImage2D(gl.g.TEXTURE_2D, 0, gl.g.RGBA, 1, 1, 0, gl.g.RGBA, gl.g.UNSIGNED_BYTE, new Uint8Array(4));
    this.sun = [0.42, 0.9];
    this.glow = [1, 1, 1];
    this.deep = [0, 0, 0];
    this.shade = 1;
    this.scale = 2;
    everyFrame((t, dt) => Glass.all.forEach((l) => l.step(dt)));
  }
  size() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h || !this.ok) return;
    const c = this.gl.canvas,
      d = Math.min(this.scale, Math.max(1, devicePixelRatio)),
      W = Math.round(w * d),
      H = Math.round(h * d);
    Object.assign(this, { w, h, d });
    if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H });
    const bw = Math.round(w * 0.42),
      bh = Math.round(h * 0.42);
    if (this.behind?.w !== bw || this.behind?.h !== bh) {
      this.behind?.free();
      this.behind = this.gl.target(bw, bh, this.gl.g.RGBA8);
    }
    for (const l of Glass.all) if (l.ink) l.ink.dirty = true;
  }
  draw(t) {
    const { gl, w, h, d } = this,
      g = gl.g;
    if (!this.ok || gl.lost || !w) return;
    const list = Glass.all.filter((l) => l.on.v > 0.004 && l.parts.some((p) => p.w.v > 0.6 && p.h.v > 0.6)).sort((a, b) => a.order - b.order);
    if (!list.length && !this.drawn && !this.over) return;
    g.disable(g.BLEND);
    if (list.length) {
      gl.into(this.behind);
      this.back(this.behind.w, this.behind.h, t);
      gl.quad();
    }
    gl.into(null);
    g.disable(g.SCISSOR_TEST);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    this.drawn = list.length > 0;
    if (this.over) return void this.over(t);
    if (!list.length) return;
    g.enable(g.SCISSOR_TEST);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    const at = rect(this.stage);
    for (const l of list) {
      const G = new Float32Array(12),
        R = new Float32Array(3),
        box = [1e9, 1e9, -1e9, -1e9],
        tall = l.tall * (1 + l.lift.v * 0.5),
        m = tall * 2.1 + 8;
      l.parts.forEach((p, i) => {
        const a = [p.x.v, p.y.v, Math.max(0, p.w.v), Math.max(0, p.h.v)];
        G.set(a, i * 4);
        R[i] = l.round[i] ? 1e3 : Math.max(0, p.r.v);
        if (a[2] < 0.6 || a[3] < 0.6) return void (G[i * 4 + 2] = 0);
        box[0] = Math.min(box[0], a[0] - a[2] - m);
        box[1] = Math.min(box[1], a[1] - a[3] - m);
        box[2] = Math.max(box[2], a[0] + a[2] + m);
        box[3] = Math.max(box[3], a[1] + a[3] + m);
      });
      const x0 = clamp(Math.floor(box[0] * d), 0, w * d),
        x1 = clamp(Math.ceil(box[2] * d), 0, w * d),
        [top, end] = l.clip || [-40, h + 40],
        y0 = clamp(Math.floor(Math.max(box[1], top) * d), 0, h * d),
        y1 = clamp(Math.ceil(Math.min(box[3], end) * d), 0, h * d);
      if (x1 <= x0 || y1 <= y0) continue;
      let inkAt = [0, 0, 0, 0];
      if (l.ink) {
        const k = l.ink;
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
        const b = rect(k.el);
        inkAt = [b.left - at.left, b.top - at.top, b.width, b.height];
      }
      g.scissor(x0, Math.round(h * d) - y1, x1 - x0, y1 - y0);
      this.glass.use({
        uRes: [w, h],
        uPx: d,
        uSun: this.sun,
        uMag: l.mag + l.lift.v * 0.05,
        uOn: clamp(l.on.v, 0, 1),
        uShade: this.shade * l.shade,
        uClip: [top, end],
        uG: { list: 4, data: G },
        uR: { list: 1, data: R },
        uForm: [tall, l.edge, l.dome, 0],
        uTint: l.tint,
        uInkC: l.inkC,
        uGlow: this.glow,
        uDeep: this.deep,
        uInkAt: inkAt,
        uBack: { tex: this.behind.tex, unit: 1 },
        uInk: { tex: l.ink ? l.ink.tex : this.blank, unit: 2 },
      });
      gl.quad();
    }
    g.disable(g.SCISSOR_TEST);
    g.disable(g.BLEND);
  }
}
