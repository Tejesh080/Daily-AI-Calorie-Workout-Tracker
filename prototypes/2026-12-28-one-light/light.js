// The physics and the light: one ticker, one spring, the field of light behind the glass, and the thread that runs through the app.

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => 1 - Math.pow(1 - clamp(t), 4);

// ---------- one ticker for everything; it stops when nothing moves ----------
const jobs = new Set();
let raf = 0, last = 0;
function loop(t) {
  const dt = clamp((t - last) / 1000, 0.001, 0.05);
  last = t;
  for (const f of [...jobs]) if (f(dt, t) === false) jobs.delete(f);
  raf = jobs.size ? requestAnimationFrame(loop) : 0;
}
export function tick(f) {
  jobs.add(f);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  return () => jobs.delete(f);
}

// ---------- the spring: damping 18, stiffness 140 ----------
export const K = 140, C = 18;
export class Spring {
  constructor(x, paint, { k = K, c = C, eps = 0.001 } = {}) { Object.assign(this, { x, goal: x, v: 0, paint, k, c, eps, on: null }); }
  set(x) { this.x = this.goal = x; this.v = 0; this.on?.(); this.on = null; this.paint(x); return this; }
  to(goal, v) {
    this.goal = goal;
    if (v !== undefined) this.v = v;
    if (calm.matches) return this.set(goal);
    this.on ??= tick((dt) => {
      const n = Math.ceil(dt / 0.008), h = dt / n;
      for (let i = 0; i < n; i++) { this.v += (this.k * (this.goal - this.x) - this.c * this.v) * h; this.x += this.v * h; }
      const still = Math.abs(this.goal - this.x) < this.eps && Math.abs(this.v) < this.eps * 10;
      if (still) this.x = this.goal;
      this.paint(this.x);
      if (still) { this.on = null; return false; }
    });
    return this;
  }
}
/** The same spring written as a CSS curve, so that transitions and scripts move alike. */
export function springCurve(ms = 620, k = K, c = C) {
  let x = 0, v = 0;
  const out = [0], h = 0.001;
  for (let i = 1; i <= ms; i++) { v += (k * (1 - x) - c * v) * h; x += v * h; if (i % 20 === 0) out.push(+x.toFixed(4)); }
  out[out.length - 1] = 1;
  return `linear(${out.join(',')})`;
}

// ---------- the field of light (WebGL, a third of the size, 30 pictures a second) ----------
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r; uniform float t,lv; uniform vec4 A,B; uniform vec2 W;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+vec2(17.,9.);a*=.5;}return s;}
void main(){
  vec2 p=vec2(gl_FragCoord.x/r.x-.5,(gl_FragCoord.y-.5*r.y)/r.x);
  float ca=cos(A.x),sa=sin(A.x); vec2 q=vec2(ca*p.x+sa*p.y,-sa*p.x+ca*p.y);
  float bend=.15*sin(q.x*2.3+t*.13)+.07*sin(q.x*4.7-t*.09)+(f(q*1.5+t*.035)-.5)*.42;
  float d=q.y-A.y-bend;
  float veil=exp(-d*d/(A.z*A.z)), body=exp(-d*d/(A.z*A.z*.16));
  float grainy=.35+1.05*f(vec2(q.x*2.2-t*.06,d*5.+3.));
  float ribbon=(veil*.34+body*.72)*grainy*A.w;
  vec2 c=(p-B.xy)/B.z;
  vec2 w=vec2(f(p*2.1+vec2(0.,-t*.10)),f(p*2.1+vec2(5.2,-t*.08)));
  float s=f(p*2.6+w*1.9+vec2(0.,-t*.13));
  s=smoothstep(.34,.86,s)*exp(-dot(c,c)*1.1)*B.w;
  vec3 moss=vec3(.13,.24,.06), lime=vec3(.72,1.,.17), lamp=vec3(1.,.62,.26);
  vec3 col=vec3(.0275,.0353,.0275);
  col+=moss*(veil*.30*A.w+exp(-dot(c,c)*.7)*.20*B.w)*lv;
  col+=mix(moss*1.5,lime,clamp(ribbon,0.,1.))*ribbon*.30*lv;
  col+=mix(moss*1.7,lime*.9,s*s)*s*.42*lv;
  vec2 l=p-vec2(-.42,.55*r.y/r.x); col+=lamp*exp(-dot(l,l)*1.5)*.17*W.x;
  float v=length(p*vec2(1.,.52)); col*=1.-W.y*smoothstep(.35,1.05,v);
  col+=(h(gl_FragCoord.xy+fract(t))-.5)*.011;
  gl_FragColor=vec4(col,1.);
}`;
/** angle, place, width and strength of the ribbon | x, y, size and strength of the smoke | the lamp, the dark at the edges */
const FIELDS = {
  welcome: [[0.62, 0.02, 0.2, 0.55], [0.0, 0.16, 0.5, 1.25], [1, 0.55]],
  about: [[-0.5, 0.62, 0.22, 0.75], [0.3, 0.9, 0.4, 0.2], [0.12, 0.5]],
  habits: [[-0.18, 0.55, 0.22, 0.7], [-0.3, -0.7, 0.4, 0.25], [0.12, 0.5]],
  goal: [[0.3, 0.42, 0.24, 0.75], [0.1, -0.5, 0.5, 0.25], [0.12, 0.5]],
  target: [[0.05, 0.3, 0.3, 0.45], [0, 0.3, 0.6, 1.1], [0.35, 0.5]],
  today: [[-0.36, 0.26, 0.26, 1], [0.35, -0.8, 0.4, 0.22], [0.2, 0.42]],
  meals: [[0.8, 0.5, 0.18, 0.55], [-0.2, -0.6, 0.5, 0.2], [0.4, 0.5]],
  log: [[0.2, 0.1, 0.24, 0.5], [0, 0.1, 0.46, 0.55], [0.6, 0.5]],
  reading: [[0.2, 0.1, 0.2, 0.75], [0, 0.12, 0.58, 1.7], [0.5, 0.5]],
  plus: [[-0.1, -0.55, 0.3, 1], [0, -0.95, 0.6, 0.9], [0.1, 0.5]],
};
export class Field {
  constructor(canvas) {
    this.c = canvas;
    this.now = FIELDS.welcome.map((a) => [...a]);
    this.want = FIELDS.welcome;
    this.level = this.goal = 1;
    this.t = 20;
    const gl = (this.gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }));
    if (!gl) return void canvas.classList.add('flat');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['r', 't', 'lv', 'A', 'B', 'W'].map((k) => [k, gl.getUniformLocation(p, k)]));
    this.size();
    let wait = 0;
    tick((dt) => {
      if (document.hidden) return;
      wait += dt;
      if (wait < 0.031) return;
      this.step(wait); wait = 0;
    });
  }
  size() {
    const b = this.c.getBoundingClientRect(), s = 0.42;
    this.c.width = Math.max(2, Math.round(b.width * s)); this.c.height = Math.max(2, Math.round(b.height * s));
    this.gl?.viewport(0, 0, this.c.width, this.c.height);
    this.dirty = true;
  }
  to(name) { this.want = FIELDS[name] ?? FIELDS.today; this.dirty = true; }
  light(level) { this.goal = level; this.dirty = true; }
  step(dt) {
    if (calm.matches && !this.dirty) return;
    const f = calm.matches ? 1 : 1 - Math.exp(-dt * 2.6), gl = this.gl;
    this.dirty = false;
    if (!calm.matches) this.t += dt;
    this.level = mix(this.level, this.goal, f);
    this.now.forEach((a, i) => a.forEach((x, j) => (a[j] = mix(x, this.want[i][j], f))));
    gl.uniform2f(this.u.r, this.c.width, this.c.height); gl.uniform1f(this.u.t, this.t); gl.uniform1f(this.u.lv, this.level);
    gl.uniform4fv(this.u.A, this.now[0]); gl.uniform4fv(this.u.B, this.now[1]); gl.uniform2fv(this.u.W, this.now[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

// ---------- the thread: 150 points that always belong to one line ----------
const N = 150, TAU = Math.PI * 2;
const at = (i) => i / (N - 1);
/** A rounded box, once round from the top middle. */
export function roundBox({ x, y, w, h }, r, u) {
  r = Math.min(r, w / 2, h / 2);
  const a = w - 2 * r, b = h - 2 * r, q = (Math.PI / 2) * r, all = 2 * a + 2 * b + 4 * q;
  let d = (((u % 1) + 1) % 1) * all;
  const arc = (cx, cy, from, s) => [cx + r * Math.cos(from + s / r), cy + r * Math.sin(from + s / r)];
  for (const [len, f] of [
    [a / 2, (s) => [x + w / 2 + s, y]], [q, (s) => arc(x + w - r, y + r, -Math.PI / 2, s)], [b, (s) => [x + w, y + r + s]],
    [q, (s) => arc(x + w - r, y + h - r, 0, s)], [a, (s) => [x + w - r - s, y + h]], [q, (s) => arc(x + r, y + h - r, Math.PI / 2, s)],
    [b, (s) => [x, y + h - r - s]], [q, (s) => arc(x + r, y + r, Math.PI, s)], [a / 2 + 1, (s) => [x + r + s, y]],
  ]) { if (d <= len) return f(d); d -= len; }
  return [x + w / 2, y];
}
export class Thread {
  constructor(back, front, box) {
    this.back = back.getContext('2d'); this.front = front.getContext('2d'); this.box = box;
    this.p = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 1, a: 0 }));
    this.from = this.p.map((q) => ({ ...q }));
    this.level = 1; this.t = 0; this.age = 9; this.span = 1; this.shape = null; this.on = null; this.live = false;
    this.size();
  }
  size() {
    const b = this.box.getBoundingClientRect(), d = Math.min(2.5, devicePixelRatio || 1);
    for (const g of [this.back, this.front]) { g.canvas.width = b.width * d; g.canvas.height = b.height * d; g.setTransform(d, 0, 0, d, 0, 0); }
    this.w = b.width; this.h = b.height; this.draw();
  }
  /** `shape(u, t)` gives a place for every point of the line; `live` shapes keep moving, the others are drawn once. */
  to(shape, { ms = 900, live = false, whip = 0.45, swing = 26 } = {}) {
    this.from = this.p.map((q) => ({ ...q }));
    Object.assign(this, { shape, live, whip, swing, age: 0, span: calm.matches ? 0.001 : ms / 1000 });
    this.wake();
  }
  wake() { this.on ??= tick((dt) => { const more = this.move(dt); if (!more) this.on = null; return more; }); }
  /** What the line hangs on has moved: a scroll, a new size. */
  again() { if (this.shape) this.wake(); }
  move(dt) {
    this.age += dt;
    if (!calm.matches) this.t += dt;
    const run = this.age / this.span;
    this.p = this.p.map((_, i) => {
      const u = at(i), [x, y, z = 1, a = 1] = this.shape(u, this.t), k = ease((run * (1 + this.whip) - (1 - u) * this.whip));
      if (k >= 1) return { x, y, z, a };
      const o = this.from[i], s = Math.sin(k * Math.PI) * this.swing * Math.sin(u * 5);
      return { x: mix(o.x, x, k) + s, y: mix(o.y, y, k) - s * 0.6, z: mix(o.z, z, k), a: mix(o.a, a, k) };
    });
    this.draw();
    return run < 1 || (this.live && !calm.matches);
  }
  draw() {
    const { back, front, p, w, h } = this;
    back.clearRect(0, 0, w, h); front.clearRect(0, 0, w, h);
    if (!this.level) return;
    for (const g of [back, front]) { g.lineCap = 'butt'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter'; }
    // Three strokes make the light: a wide faint one, a narrow one, and a bright hair in the middle.
    for (const [wide, rgb, k] of [[15, '176,255,50', 0.05], [6, '190,255,55', 0.13], [1.7, '226,255,150', 0.95]])
      for (let i = 0; i < N - 1; i += 2) {
        const a = p[i], b = p[Math.min(i + 1, N - 1)], c = p[Math.min(i + 2, N - 1)], al = ((a.a + c.a) / 2) * k * this.level;
        if (al < 0.004) continue;
        const g = b.z < 0 ? back : front, depth = b.z < 0 ? 0.55 : 1;
        g.strokeStyle = `rgba(${rgb},${(al * depth).toFixed(3)})`; g.lineWidth = wide * (b.z < 0 ? 0.75 : 1);
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.stroke();
      }
    // The tip is a spark.
    const e = p[N - 1];
    if (e.a > 0.2) {
      const g = e.z < 0 ? back : front, s = g.createRadialGradient(e.x, e.y, 0, e.x, e.y, 13), k = e.a * this.level;
      s.addColorStop(0, `rgba(245,255,220,${k})`); s.addColorStop(0.16, `rgba(215,255,110,${0.7 * k})`); s.addColorStop(1, 'rgba(190,255,60,0)');
      g.fillStyle = s; g.beginPath(); g.arc(e.x, e.y, 13, 0, TAU); g.fill();
    }
  }
}
