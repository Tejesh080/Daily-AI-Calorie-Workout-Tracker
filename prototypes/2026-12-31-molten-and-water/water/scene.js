'use strict';
/* global $, clamp, ease, everyFrame, GL, Glass, mix3, onDraw, rgb, Sharpness, Skin, Spring, still, tween */
/* eslint-disable @typescript-eslint/no-unused-vars -- plain scripts on one page: the next one uses these names */
// The background: clear shallow water in the sun, seen from above. World units: the stage is 4 high, y goes up.
// The waves bend the sunlight into a net of bright lines on the floor, and whatever floats on the water throws its shadow there.

/** The floor of each screen: three colours that run into each other like dye. */
const FLOOR = {
  launch: ['#0fa3d8', '#22c3c9', '#2f7de8'],
  welcome: ['#36c9d6', '#54b4ff', '#7fe0b8'],
  sex: ['#ff9d86', '#ff8fb0', '#ffc46b'],
  age: ['#9aa2ff', '#c69bff', '#63c4ff'],
  height: ['#4ed6b6', '#5fc6ff', '#b6e36a'],
  weight: ['#ffc658', '#ff9f7a', '#ffd98a'],
  goal: ['#6fdc8e', '#3fd0c6', '#c4e65e'],
  week: ['#ff9a78', '#ffc24d', '#ff8fae'],
  food: ['#9fdf6a', '#ffd95a', '#52d3a8'],
  target: ['#8fd8f2', '#bfe6ee', '#a9c4ff'],
  home: ['#3fcbdc', '#6fb9ff', '#86e3c0'],
  eaten: ['#ffd95e', '#ffe795', '#ffbe5c'],
  meals: ['#7fdc7c', '#e2ec62', '#41d0b2'],
  add: ['#ffa765', '#ff8f84', '#ffcf6e'],
  train: ['#ff94a4', '#c79bff', '#ffb377'],
  done: ['#ffcb5e', '#ff9fa6', '#ffe28a'],
  progress: ['#a99bff', '#6fb8ff', '#ef9fe0'],
};
const floorOf = (name) => FLOOR[name].map(rgb);

const WAVES = `
in vec2 vUv; out vec4 o; uniform vec2 uHalf,uGrid; uniform float uS,uAmp,uDrops,uK; uniform sampler2D uSkin;
vec4 skin(vec2 uv){ // what the finger did, smooth between the cells
  vec2 q=uv*uGrid-.5,i=floor(q),f=q-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3;
  vec2 a=(i+.5+w1/g0-1.)/uGrid,b=(i+.5+w3/g1+1.)/uGrid;
  return (texture(uSkin,a)*g0.x+texture(uSkin,vec2(b.x,a.y))*g1.x)*g0.y+(texture(uSkin,vec2(a.x,b.y))*g0.x+texture(uSkin,b)*g1.x)*g1.y;
}
vec3 wave(vec2 p,vec2 k,float w,float a,float f){float x=dot(p,k)+w*uS+f;return a*vec3(sin(x),cos(x)*k);}
void main(){
  vec2 p=(vUv*2.-1.)*uHalf,q=p;
  q.x+=.22*sin(p.y*1.7+uS*.31)+.10*sin(p.y*4.1-uS*.42+1.);q.y+=.22*sin(p.x*1.9-uS*.27+2.)+.10*sin(p.x*3.7+uS*.38);
  q*=uK;vec3 h=wave(q,vec2(3.9,1.6),.92,.052,0.)+wave(q,vec2(-2.3,3.8),-.98,.050,1.3)+wave(q,vec2(5.4,-3.1),1.22,.024,2.1)+wave(q,vec2(1.2,6.3),-1.26,.024,.7)
    +wave(q,vec2(-6.6,-2.4),1.38,.018,4.)+wave(q,vec2(7.4,5.2),-1.62,.009,5.2)+wave(q,vec2(-4.6,8.3),1.71,.008,3.3);
  const float e=.02;vec4 s=skin(vUv);
  vec2 d=vec2(skin(vUv+vec2(e/uHalf.x*.5,0)).z-s.z,skin(vUv+vec2(0,e/uHalf.y*.5)).z-s.z)/e;
  o=vec4(h.yz*uAmp/uK+d*uDrops,s.xy);
}`;
const SOFT = `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep;
void main(){vec3 c=texture(uTex,vUv).rgb*.28;c+=(texture(uTex,vUv+uStep*1.4).rgb+texture(uTex,vUv-uStep*1.4).rgb)*.26+(texture(uTex,vUv+uStep*3.3).rgb+texture(uTex,vUv-uStep*3.3).rgb)*.10;o=vec4(c,1.);}`;
const NET = `
layout(location=0) in vec2 aP; uniform sampler2D uWave; uniform vec2 uHalf; uniform float uDeep; uniform vec4 uGl[4],uGlass[4]; out vec2 vO,vN;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float high(vec2 p){ // the glass above this place: how thick it is
  float h=0.;for(int i=0;i<4;i++){if(uGlass[i].w<=0.)continue;float d=box(p-uGl[i].xy,uGl[i].zw,uGlass[i].x);if(d>=0.)continue;
    float x=clamp(-d/uGlass[i].y,0.,1.);vec2 k=(p-uGl[i].xy)/uGl[i].zw;h=max(h,uGlass[i].w*uGlass[i].z*(pow(1.-pow(1.-x,2.4),1./2.4)*.86+.14*(1.-k.x*k.x)*(1.-k.y*k.y)));}
  return h;
}
void main(){
  vec2 uv=aP*1.2-.1;vec2 p=(uv*2.-1.)*uHalf,q=p-textureLod(uWave,uv,0.).xy*uDeep;
  const float e=.012;vec2 k=p-vec2(.035,-.085); // the sun stands a little to the side
  q+=vec2(high(k+vec2(e,0))-high(k-vec2(e,0)),high(k+vec2(0,e))-high(k-vec2(0,e)))/(2.*e)*.13;
  vO=p;vN=q;gl_Position=vec4(q/uHalf,0,1);
}`;
const NET_FS = `
in vec2 vO,vN; out vec4 o;
void main(){ // as bright as the light was pressed together on its way down
  vec2 ax=dFdx(vO),ay=dFdy(vO),bx=dFdx(vN),by=dFdy(vN);
  float a=abs(ax.x*ay.y-ax.y*ay.x),b=abs(bx.x*by.y-bx.y*by.x);o=vec4(vec3(min(a/max(b,1e-7),9.)),1.);
}`;
const POOL = `
in vec2 vUv; out vec4 o;
uniform vec2 uRes,uHalf,uFrom; uniform float uS,uGo,uDeep,uSun,uNet,uWordOn,uWordOut; uniform vec3 uA[3],uB[3],uInk; uniform sampler2D uWave,uLight,uWord; uniform vec4 uTile[16]; uniform float uTileR[16],uTileO[16],uTileH;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 hues(vec3 c[3],vec2 p){ // three dyes that never quite mix
  p.x+=.34*sin(p.y*1.3+uS*.23);p.y+=.30*sin(p.x*1.5-uS*.19+.8);
  float a=.5+.5*sin(p.x*1.1+p.y*.75+uS*.17+1.3*sin(p.y*.9-uS*.12)),b=.5+.5*sin(p.x*-.9+p.y*1.2-uS*.14+1.2*sin(p.x*1.1+uS*.10));
  return mix(mix(c[0],c[1],smoothstep(.2,.9,a)),c[2],smoothstep(.45,1.,b));
}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y*2.;
  vec4 w=texture(uWave,p/uHalf*.5+.5);vec2 g=w.xy,q=p-g*uDeep*.42;
  // dye spreads from where it was touched, with arms, not with an edge
  vec2 d=q-uFrom-w.zw*.6;d+=.24*vec2(sin(q.y*2.9+uS*.5),sin(q.x*2.6-uS*.4))+.09*vec2(sin(q.y*7.1+uS*.9),sin(q.x*6.4-uS*.8));
  float t=uGo<=0.?0.:uGo>=1.?1.:1.-smoothstep(-1.05,.25,length(d)-uGo*6.6+.6);
  vec3 c=vec3(0);vec2 z=q-w.zw*.9;
  if(t<1.)c+=hues(uA,z)*(1.-t);
  if(t>0.)c+=hues(uB,z)*t;
  if(uGo>0.&&uGo<1.)c*=1.-.16*t*(1.-t)*4.;
  // the net of light, a little split into its colours at the brightest lines
  vec2 u=q/uHalf*.5+.5,f=vec2(.0016,.0011);
  vec3 l=vec3(texture(uLight,u-f).r,texture(uLight,u).r,texture(uLight,u+f).r);
  l=l/(1.+max(l-1.4,0.)*.42);
  // things that float shade the floor; the waves bend their shadows too
  float sh=1.;
  for(int i=0;i<16;i++){vec4 b=uTile[i];if(uTileO[i]<=0.)break;
    vec2 k=q-b.xy-vec2(.05,-.125)*uTileH;float s=sdBox(k,b.zw,min(uTileR[i],min(b.z,b.w)));sh*=1.-uTileO[i]*.86*smoothstep(.055,-.075,s);}
  // less light makes a dyed floor deeper in colour, not grey
  vec3 b=1.04-uNet+uSun*uNet*l*sh-(1.-sh)*.15,low=max(1.-b,0.);
  float warm=clamp((c.r-c.b)*1.3,0.,1.); // and yellow turns towards orange there, not towards olive
  vec3 lit=pow(c,1.+low*1.15*mix(vec3(1),vec3(.4,1.3,1.),warm))*(1.-low*mix(.42,.12,warm)+max(b-1.,0.));
  lit+=vec3(1.,.97,.88)*pow(max(l-1.15,0.),vec3(1.2))*.25*uNet*sh*uSun;
  // letters on the floor of the pool
  if(uWordOn>0.){vec2 k=vec2(q.x*uRes.y/uRes.x/4.+.5,.5-q.y/4.);vec2 e=g*.0035;
    vec3 a=vec3(texture(uWord,k+e).a,texture(uWord,k).a,texture(uWord,k-e).a)*uWordOn*(1.-t*uWordOut);
    lit=mix(lit,uInk*(.55+.9*l*uSun*.5),a);}
  // the surface itself: a soft sheen on the slopes that look at the sky, and small sparks of the sun
  float up=dot(g,normalize(vec2(-.5,.86)));
  lit+=vec3(1)*(smoothstep(.05,.62,up)*.10+pow(smoothstep(.34,.86,up),3.)*.35)*uSun;
  lit=lit/(1.+max(lit-.86,0.)*.75);
  lit=pow(max(lit,0.),vec3(1./2.2));lit+=(h21(gl_FragCoord.xy)-.5)*.008;
  o=vec4(lit,1.);
}`;
const COPY = 'in vec2 vUv; out vec4 o; uniform sampler2D uTex; void main(){o=vec4(texture(uTex,vUv).rgb,1.);}';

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
    this.skin = new Skin(1.35, 1.5);
    const S = (v, hz, d) => new Spring(v, hz, d);
    Object.assign(this, { s: 2, go: 1, from: [0, 0], turn: S(0, 1.1, 1), pace: S(1, 0.5, 1), amp: 1, sun: 1, bright: 0.34, word: 0, away: 0, drift: 0, wander: 0, tiles: [], deep: 0.56, fine: 2.2, tileH: 1 });
    this.a = this.b = floorOf('launch');
    this.name = 'launch';
    const gl = (this.gl = new GL($('#back'), { alpha: false }));
    this.glass = new Glass(stage, $('#glass'), (gl2) => {
      const p = gl2.program(COPY),
        tex = gl2.texture();
      return () => {
        const g = gl2.g;
        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, tex);
        g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, this.gl.canvas);
        g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
        p.use({ uTex: { tex, unit: 0 } });
      };
    });
    this.ok = !!gl.g && this.glass.ok;
    if (this.ok) {
      this.waves = gl.program(WAVES);
      this.net = gl.program(NET_FS, NET);
      this.soft = gl.program(SOFT);
      this.pool = gl.program(POOL);
      this.skinTex = gl.texture();
      this.wordTex = gl.texture();
      gl.g.texImage2D(gl.g.TEXTURE_2D, 0, gl.g.RGBA, 1, 1, 0, gl.g.RGBA, gl.g.UNSIGNED_BYTE, new Uint8Array(4));
      this.glass.glow = [1, 0.98, 0.93];
      this.glass.sun = [0.38, 0.92];
      this.glass.shade = 0.55;
      this.mesh();
      this.sharp = new Sharpness([[0.5, 1.5], [0.75, 2], [1, 2.5], [1.25, 3]], devicePixelRatio >= 1.5 ? 2 : 1, () => this.size());
      for (const c of [this.gl.canvas, this.glass.gl.canvas]) c.addEventListener('webglcontextlost', () => stage.classList.add('flat'));
    } else stage.classList.add('flat');
    new ResizeObserver(() => this.size()).observe(stage);
    this.size();
    everyFrame((t, dt) => this.step(dt));
    onDraw((t) => this.draw(t));
  }
  /** The net of points that carries the sunlight down to the floor. */
  mesh() {
    const g = this.gl.g,
      X = 150,
      Y = 320,
      v = new Float32Array((X + 1) * (Y + 1) * 2),
      ix = new Uint32Array(X * Y * 6);
    let k = 0;
    for (let y = 0; y <= Y; y++)
      for (let x = 0; x <= X; x++) {
        v[k++] = x / X;
        v[k++] = y / Y;
      }
    k = 0;
    for (let y = 0; y < Y; y++)
      for (let x = 0; x < X; x++, k += 6) {
        const a = y * (X + 1) + x;
        ix.set([a, a + 1, a + X + 1, a + 1, a + X + 2, a + X + 1], k);
      }
    this.count = ix.length;
    this.vao = g.createVertexArray();
    g.bindVertexArray(this.vao);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, v, g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW);
    g.bindVertexArray(null);
  }
  size() {
    const w = this.stage.clientWidth,
      h = this.stage.clientHeight;
    if (!w || !h) return;
    Object.assign(this, { w, h, unit: h / 4 });
    this.skin.wide = w / h;
    if (!this.ok) return this.onSize?.();
    const [back, front] = this.sharp?.scale ?? [1, 2],
      c = this.gl.canvas,
      W = Math.round(w * back),
      H = Math.round(h * back);
    if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H });
    const n = [Math.round(w * 0.5), Math.round(h * 0.5)],
      m = [Math.round(w * 0.62), Math.round(h * 0.62)];
    if (this.waveT?.w !== n[0] || this.waveT?.h !== n[1]) {
      this.waveT?.free();
      this.lightT?.free();
      this.softT?.free();
      this.waveT = this.gl.target(...n);
      this.lightT = this.gl.target(...m);
      this.softT = this.gl.target(...m);
    }
    this.glass.scale = front;
    this.glass.size();
    this.onSize?.();
  }
  world(x, y) {
    return [(x - this.w / 2) / this.unit, (this.h / 2 - y) / this.unit];
  }
  /** The next colour spreads like dye from a place on the screen. */
  paint(name, x = this.w / 2, y = this.h * 0.86, dur = 2.1) {
    if (this.name === name) return;
    this.name = name;
    this.a = this.go >= 1 ? this.light(this.b) : this.a.map((c, i) => mix3(c, this.b[i], this.go));
    this.b = floorOf(name);
    this.turn.jump(0);
    this.wander = 0;
    this.from = this.world(x, y);
    this.go = 0;
    this.skin.drop(x / this.w, y / this.h, 1.1, 0.05);
    const css = document.documentElement.style;
    FLOOR[name].forEach((c, i) => css.setProperty(`--floor${i}`, c));
    tween('light', still.matches ? 0 : dur, (k) => (this.go = k), { curve: ease.soft });
  }
  light(c) {
    const d = this.turn.v + this.drift;
    return Math.abs(d) < 0.05 ? c : c.map((v) => turned(v, v[0] > v[1] && v[2] < v[1] * 0.45 ? Math.min(d, 2) : d)); // yellow never becomes green
  }
  touch(x, y, dx, dy, far = 0.05, light = 1) {
    this.skin.pull(x / this.w, y / this.h, dx / this.h, dy / this.h, far * 1.5, 0);
    const v = Math.min(1, Math.hypot(dx, dy) / 26);
    if (v > 0.02) this.skin.drop(x / this.w, y / this.h, v * 0.34 * light, far);
  }
  step(dt) {
    this.turn.step(dt);
    this.pace.step(dt);
    if (!still.matches) this.s += dt * clamp(this.pace.v, 0.2, 5);
    this.wander += dt;
    this.drift = still.matches ? 0 : 12 * Math.sin(this.wander * 0.33) + 5 * Math.sin(this.wander * 0.8);
    this.skin.step(dt);
  }
  /** How far the water stands up at a place on the screen, and how it leans there. */
  swell(x, y) {
    const { W, H, data, busy } = this.skin;
    if (busy <= 0) return [0, 0];
    const i = clamp(Math.round((x / this.w) * W - 0.5), 1, W - 2),
      j = clamp(Math.round((1 - y / this.h) * H - 0.5), 1, H - 2),
      z = (a, b) => data[(b * W + a) * 4 + 2];
    return [(z(i, j) + z(i - 1, j) + z(i + 1, j) + z(i, j - 1) + z(i, j + 1)) / 5, z(i + 1, j) - z(i - 1, j)];
  }
  /** The name, printed on the floor of the pool. */
  print(draw) {
    const d = 2,
      c = document.createElement('canvas'),
      g = this.gl.g;
    if (!this.ok) return;
    Object.assign(c, { width: this.w * d, height: this.h * d });
    const x = c.getContext('2d');
    x.scale(d, d);
    x.fillStyle = '#fff';
    draw(x, this.w, this.h);
    g.bindTexture(g.TEXTURE_2D, this.wordTex);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
  }
  draw(t) {
    if (!this.ok || !this.w) return;
    const { gl } = this,
      g = gl.g;
    if (!gl.lost) {
      const half = [(this.w / this.h) * 2, 2],
        f = (l) => new Float32Array(l.flat());
      g.disable(g.BLEND);
      this.skin.into(gl, this.skinTex);
      gl.into(this.waveT);
      this.waves.use({ uHalf: half, uGrid: [this.skin.W, this.skin.H], uS: this.s, uAmp: this.amp, uK: this.fine, uDrops: 1, uSkin: { tex: this.skinTex, unit: 0 } });
      gl.quad();
      gl.into(this.lightT);
      g.clearColor(0, 0, 0, 1);
      g.clear(g.COLOR_BUFFER_BIT);
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE);
      const at = new Float32Array(16),
        form = new Float32Array(16),
        u = this.unit;
      Glass.all
        .filter((k) => k.on.v > 0.02 && k.parts[0].w.v > 1 && (!k.clip || (k.y > k.clip[0] && k.y < k.clip[1])))
        .slice(0, 4)
        .forEach((k, i) => {
          const { w, h, r } = k.parts[0],
            [a, b] = [Math.max(1, w.v), Math.max(1, h.v)];
          at.set([...this.world(k.x, k.y), a / u, b / u], i * 4);
          form.set([Math.min(k.round[0] ? 1e3 : r.v, a, b) / u, Math.min(k.edge, a, b) / u, (Math.min(k.tall, Math.min(k.edge, a, b) * 1.25) * (1 + k.lift.v * 0.5)) / u, Math.min(1, k.on.v)], i * 4);
        });
      this.net.use({ uHalf: half, uDeep: this.deep, uWave: { tex: this.waveT.tex, unit: 0 }, uGl: { list: 4, data: at }, uGlass: { list: 4, data: form } });
      g.bindVertexArray(this.vao);
      g.drawElements(g.TRIANGLES, this.count, g.UNSIGNED_INT, 0);
      g.bindVertexArray(null);
      g.disable(g.BLEND);
      for (const [from, to, step] of [[this.lightT, this.softT, [1, 0]], [this.softT, this.lightT, [0, 1]]]) {
        gl.into(to);
        this.soft.use({ uTex: { tex: from.tex, unit: 0 }, uStep: [step[0] / to.w, step[1] / to.h] });
        gl.quad();
      }
      gl.into(null);
      const box = new Float32Array(64),
        r = new Float32Array(16),
        o = new Float32Array(16);
      this.tiles.slice(0, 16).forEach(([x, y, w, h, q, a = 1], i) => {
        const [X, Y] = this.world(x, y);
        box.set([X, Y, w / this.unit, h / this.unit], i * 4);
        r[i] = q / this.unit;
        o[i] = a;
      });
      this.pool.use({
        uRes: [gl.canvas.width, gl.canvas.height],
        uHalf: half,
        uFrom: this.from,
        uS: this.s,
        uGo: this.go,
        uDeep: this.deep,
        uSun: this.sun,
        uNet: this.bright,
        uWordOn: this.word,
        uWordOut: this.away,
        uInk: [0.006, 0.02, 0.07],
        uA: { list: 3, data: f(this.a) },
        uB: { list: 3, data: f(this.light(this.b)) },
        uTile: { list: 4, data: box },
        uTileR: { list: 1, data: r },
        uTileO: { list: 1, data: o },
        uTileH: this.tileH,
        uWave: { tex: this.waveT.tex, unit: 0 },
        uLight: { tex: this.lightT.tex, unit: 1 },
        uWord: { tex: this.wordTex, unit: 2 },
      });
      gl.quad();
    }
    this.glass.draw(t);
  }
}
