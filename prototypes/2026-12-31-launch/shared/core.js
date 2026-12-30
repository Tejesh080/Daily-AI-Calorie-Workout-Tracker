'use strict';
/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/no-unused-expressions -- plain scripts on one page: the next one uses these names */
// Shared by the three prototypes: one clock, springs, the drag control, the steps and the app's own target formula.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => ((x = clamp((x - a) / (b - a), 0, 1)), x * x * (3 - 2 * x));
const fmt = (n) => Math.round(n).toLocaleString('en-IN');
const still = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- room ----------
 * A short or narrow window shows the whole phone smaller; nothing in it gets squeezed. Everything inside keeps
 * counting in the phone's own pixels, so places on the screen are read through rect() and divided by `shrink`. */
let shrink = 1;
const rect = (el) => {
  const b = el.getBoundingClientRect(),
    [left, top, width, height] = [b.left, b.top, b.width, b.height].map((v) => v / shrink);
  return { left, top, width, height, right: left + width, bottom: top + height };
};
{
  const css = $('#stage').style,
    page = document.documentElement;
  const settle = () => {
    if (document.activeElement?.tagName === 'INPUT') return; // the keyboard takes room, the phone stays as it is
    const wide = page.clientWidth >= 540, // the same line as in base.css
      w = page.clientWidth,
      h = wide ? Math.min(page.clientHeight - 48, 860) : page.clientHeight;
    shrink = Math.max(0.2, Math.min(1, wide ? h / 752 : Math.min(h / 640, w / 360)));
    css.width = shrink < 1 && !wide ? `${w / shrink}px` : '';
    css.height = shrink < 1 ? `${h / shrink}px` : '';
    css.transform = shrink < 1 ? `scale(${shrink})` : '';
  };
  settle();
  addEventListener('resize', settle);
}

/* ---------- time ----------
 * Everything that moves reads this one clock. With #manual in the address nothing runs by itself and a check
 * can walk through it frame by frame with __run(seconds). */
const Clock = {
  t: 0,
  manual: /\bmanual\b/.test(location.hash),
  updates: [],
  draws: [],
  tick(dt) {
    this.t += dt;
    for (const f of this.updates) f(this.t, dt);
  },
  draw() {
    for (const f of this.draws) f(this.t);
  },
};
const everyFrame = (f) => Clock.updates.push(f);
const onDraw = (f) => Clock.draws.push(f);
function startClock() {
  if (Clock.manual) {
    window.__run = (seconds, fps = 60) => {
      for (let n = Math.round(seconds * fps); n > 0; n--) Clock.tick(1 / fps);
      Clock.draw();
    };
    return Clock.draw();
  }
  let last = performance.now();
  const loop = (now) => {
    // a phone that draws few pictures still tells the time right: the time between two of them goes by in small steps
    const passed = clamp((now - last) / 1000, 0, 0.3),
      n = Math.ceil(passed / 0.05);
    last = now;
    for (let i = 0; i < n; i++) Clock.tick(passed / n);
    Clock.draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/* ---------- movement ---------- */
const ease = {
  out: (x) => 1 - Math.pow(1 - x, 4),
  soft: (x) => 1 - Math.pow(1 - x, 2.4),
  inOut: (x) => (x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2),
  in: (x) => x * x * x,
};
const running = new Map();
/** Runs `f` from 0 to 1. A second tween under the same key takes over from the first. */
function tween(key, dur, f, { delay = 0, curve = ease.out, end } = {}) {
  const t0 = Clock.t + delay;
  running.set(key, (t) => {
    if (t < t0) return;
    const x = dur ? clamp((t - t0) / dur, 0, 1) : 1;
    f(curve(x));
    if (x === 1) {
      running.delete(key);
      end?.();
    }
  });
}
const stop = (key) => running.delete(key);
const after = (key, seconds, f) => tween(key, 0, () => {}, { delay: seconds, end: f });
everyFrame((t) => {
  for (const f of [...running.values()]) f(t);
});

/** A spring with a frequency (Hz) and a damping ratio (1 settles without overshoot). */
class Spring {
  constructor(v = 0, hz = 1.8, damp = 0.8) {
    Object.assign(this, { v, to: v, vel: 0, hz, damp });
  }
  step(dt) {
    if (still.matches) return void ((this.v = this.to), (this.vel = 0));
    const w = 2 * Math.PI * this.hz,
      n = Math.max(1, Math.ceil(dt * 240)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vel += (w * w * (this.to - this.v) - 2 * this.damp * w * this.vel) * h;
      this.v += this.vel * h;
    }
  }
  jump(v) {
    this.v = this.to = v;
    this.vel = 0;
  }
}

/** A short tick of the phone, where it has one. */
const buzz = (ms = 6) => {
  try {
    if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms);
  } catch {}
};

/* ---------- words that come and go ----------
 * Each line rises out of its own edge. `lines` splits an element at its <br>s once. */
function lines(el) {
  if (el._lines) return el._lines;
  const parts = el.innerHTML.split(/<br\s*\/?>/i);
  el.innerHTML = parts.map((p) => `<span class="ln"><span class="li">${p.trim()}</span></span>`).join(' ');
  return (el._lines = $$('.li', el));
}
const place = (el, y, o) => {
  el.style.transform = y ? `translate3d(0,${y.toFixed(2)}%,0)` : '';
  el.style.opacity = o === 1 ? '' : o.toFixed(3);
};
function rise(els, { delay = 0, gap = 0.07, dur = 0.8, from = 105, fade = false } = {}) {
  els.forEach((el, i) => {
    if (still.matches) return place(el, 0, 1);
    place(el, from, fade ? 0 : 1);
    tween(el, dur, (x) => place(el, (1 - x) * from, fade ? x : 1), { delay: delay + i * gap });
  });
}
function leave(els, { delay = 0, gap = 0.03, dur = 0.28, to = -105, fade = false } = {}) {
  els.forEach((el, i) => {
    if (still.matches) return;
    tween(el, dur, (x) => place(el, x * to, fade ? 1 - x : 1), { delay: delay + i * gap, curve: ease.in });
  });
}

/* ---------- a value set by dragging ----------
 * Follows the finger, keeps its speed when let go, and always comes to rest on a step. */
class Scrub {
  constructor(el, { min, max, step, value, px, label, text, onInput, axis = 'both', way = 1 }) {
    Object.assign(this, { el, min, max, step, px: px * way, text, onInput, axis });
    this.x = this.goal = value;
    this.vel = 0;
    this.held = false;
    this.shown = null;
    el.setAttribute('role', 'slider');
    el.tabIndex = 0;
    el.setAttribute('aria-label', label);
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, (e) => this.up(e));
    el.addEventListener('keydown', (e) => this.key(e));
    el.addEventListener('wheel', (e) => (e.preventDefault(), this.nudge(-Math.sign(e.deltaY || e.deltaX))), { passive: false });
    this.range(min, max);
  }
  range(min, max) {
    this.min = min;
    this.max = max;
    this.el.setAttribute('aria-valuemin', min);
    this.el.setAttribute('aria-valuemax', max);
    this.goal = clamp(this.goal, min, max);
    this.x = clamp(this.x, min, max);
    this.shown = null;
  }
  get value() {
    return clamp(Math.round(this.x / this.step) * this.step, this.min, this.max);
  }
  set(v) {
    this.x = this.goal = clamp(v, this.min, this.max);
    this.vel = 0;
    this.shown = null;
  }
  down(e) {
    if (e.button) return;
    this.el.setPointerCapture?.(e.pointerId);
    this.held = true;
    this.id = e.pointerId;
    this.px0 = [e.clientX / shrink, e.clientY / shrink];
    this.vel = 0;
    this.last = Clock.t;
    this.onHold?.(true, e);
  }
  move(e) {
    if (!this.held || e.pointerId !== this.id) return;
    const dx = e.clientX / shrink - this.px0[0],
      dy = e.clientY / shrink - this.px0[1];
    this.px0 = [e.clientX / shrink, e.clientY / shrink];
    const d = (this.axis === 'x' ? dx : this.axis === 'y' ? -dy : dx - dy) / this.px * this.step;
    const over = this.x > this.max || this.x < this.min;
    this.x += over ? d * 0.25 : d;
    const dt = Math.max(1 / 240, Clock.t - this.last);
    if (dt > 0.004) {
      this.vel = lerp(this.vel, d / dt, 0.45);
      this.last = Clock.t;
    }
    this.onMove?.(e, dx, dy);
  }
  up(e) {
    if (!this.held || e.pointerId !== this.id) return;
    this.held = false;
    const fling = Clock.t - this.last > 0.09 ? 0 : clamp(this.vel, -260 * this.step, 260 * this.step) * 0.22;
    this.goal = clamp(Math.round((this.x + fling) / this.step) * this.step, this.min, this.max);
    this.onHold?.(false, e);
  }
  nudge(n) {
    this.goal = clamp(Math.round((this.goal + n * this.step) / this.step) * this.step, this.min, this.max);
    this.held = false;
  }
  key(e) {
    const n = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (n) {
      e.preventDefault();
      this.nudge(n);
      this.onNudge?.(n);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      this.goal = e.key === 'Home' ? this.min : this.max;
    }
  }
  tick(dt) {
    if (!this.held) {
      const k = still.matches ? 1 : 1 - Math.exp(-dt * 7.5);
      this.x += (this.goal - this.x) * k;
      if (Math.abs(this.goal - this.x) < this.step * 0.004) this.x = this.goal;
    }
    const v = this.value;
    if (v !== this.shown) {
      const first = this.shown === null;
      this.shown = v;
      this.el.setAttribute('aria-valuenow', v);
      this.el.setAttribute('aria-valuetext', this.text(v));
      if (!first) buzz(4);
      this.onInput(v, first);
    }
  }
}

/* ---------- the person, and the app's own formula (src/nutrients.ts) ---------- */
const me = { sex: null, age: 30, heightCm: 170, kg: 80, goalKg: 72, activity: null, diet: null, pace: 0.5 };
const ACTIVITY = [
  { v: 1.2, label: 'Mostly sitting, little exercise', br: 'Mostly sitting,<br>little exercise' },
  { v: 1.375, label: 'On your feet, or 1 or 2 workouts', br: 'On your feet, or<br>1 or 2 workouts' },
  { v: 1.55, label: '3 to 5 workouts', br: '3 to 5 workouts' },
  { v: 1.725, label: '6 or 7 hard workouts', br: '6 or 7 hard workouts' },
];
const DIETS = [
  { v: 'veg', label: 'Veg' },
  { v: 'egg', label: 'Veg + egg' },
  { v: 'nonveg', label: 'Non-veg' },
  { v: 'jain', label: 'Jain' },
];
const PACES = [0.25, 0.5, 0.75, 1];
/** Lowest daily energy the app will ever suggest, for safety. */
const kcalFloor = (sex) => (sex === 'm' ? 1500 : 1200);
/** The lowest goal that is still a healthy weight for the height (BMI 18.5), on a half kilo. */
const healthyKg = (cm) => Math.ceil(18.5 * (cm / 100) ** 2 * 2) / 2;
function target(p = me) {
  const bmr = 10 * p.kg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161),
    act = p.activity ?? 1.375,
    tdee = bmr * act,
    train = act > 1.2, // the app asks this on its own; here a week with workouts counts as training
    kcal = Math.max(kcalFloor(p.sex), Math.round((tdee - (p.pace * 7700) / 7) / 10) * 10),
    want = (train ? 1.6 : 1.2) * Math.min(p.goalKg, p.kg),
    protein = Math.round(Math.max(p.sex === 'm' ? 54 : 46, Math.min(want, (0.3 * kcal) / 4))),
    fat = Math.round((kcal * 0.25) / 9),
    carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)),
    loss = Math.max(0, ((tdee - kcal) * 7) / 7700), // what these calories really give, never more than the pace asked for
    pace = Math.min(p.pace, loss),
    weeks = pace > 0.04 ? Math.ceil((p.kg - p.goalKg) / pace) : null;
  return { kcal, protein, carbs, fat, tdee: Math.round(tdee), weeks, pace };
}
const feet = (cm) => {
  const inches = Math.round(cm / 2.54);
  return [Math.floor(inches / 12), inches % 12];
};
const kilo = (v) => (Math.round(v * 2) / 2).toString();

/* ---------- drawing with the graphics chip ---------- */
const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2));
};
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
class GL {
  constructor(canvas, opt = {}) {
    this.canvas = canvas;
    const g = (this.g = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: Clock.manual, ...opt }));
    if (!g) return;
    g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float');
    g.getExtension('OES_texture_float_linear');
    g.getExtension('EXT_float_blend');
    canvas.addEventListener('webglcontextlost', (e) => (e.preventDefault(), (this.lost = true)));
    canvas.addEventListener('webglcontextrestored', () => location.reload());
  }
  program(frag, vert) {
    const g = this.g,
      make = (type, src) => {
        const s = g.createShader(type);
        g.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n' + src);
        g.compileShader(s);
        if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) console.error(g.getShaderInfoLog(s));
        return s;
      },
      p = g.createProgram(),
      at = {};
    g.attachShader(p, make(g.VERTEX_SHADER, vert || 'out vec2 vUv;void main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}'));
    g.attachShader(p, make(g.FRAGMENT_SHADER, frag));
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) console.error(g.getProgramInfoLog(p));
    const loc = (n) => (n in at ? at[n] : (at[n] = g.getUniformLocation(p, n)));
    const set = (u) => {
      for (const n in u) {
        const v = u[n],
          l = loc(n);
        if (l === null) continue;
        if (typeof v === 'number') g.uniform1f(l, v);
        else if (v.tex !== undefined) {
          g.activeTexture(g.TEXTURE0 + v.unit);
          g.bindTexture(g.TEXTURE_2D, v.tex);
          g.uniform1i(l, v.unit);
        } else if (v.list) g['uniform' + v.list + 'fv'](l, v.data);
        else g['uniform' + v.length + 'fv'](l, v);
      }
    };
    return { use: (u) => (g.useProgram(p), set(u)), p };
  }
  quad() {
    this.g.drawArrays(this.g.TRIANGLES, 0, 3);
  }
  texture(filter) {
    const g = this.g,
      t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    for (const [k, v] of [
      [g.TEXTURE_MIN_FILTER, filter || g.LINEAR],
      [g.TEXTURE_MAG_FILTER, g.LINEAR],
      [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE],
      [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE],
    ])
      g.texParameteri(g.TEXTURE_2D, k, v);
    return t;
  }
  target(w, h, format) {
    const g = this.g,
      tex = this.texture(),
      fb = g.createFramebuffer();
    g.texStorage2D(g.TEXTURE_2D, 1, format || g.RGBA16F, w, h);
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h, free: () => (g.deleteTexture(tex), g.deleteFramebuffer(fb)) };
  }
  into(t) {
    const g = this.g;
    g.bindFramebuffer(g.FRAMEBUFFER, t ? t.fb : null);
    g.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height);
  }
}

/** Picks how many pixels to draw: fewer when frames come late, more again when there is room. */
class Sharpness {
  constructor(levels, start, change) {
    Object.assign(this, { levels, i: start, change, sum: 0, all: [], hold: 0 });
    let last = 0;
    if (!Clock.manual)
      onDraw(() => {
        const now = performance.now(),
          ms = now - last;
        last = now;
        if (ms > 900 || document.hidden) return;
        this.all.push(ms);
        this.sum += ms;
        if (this.all.length < 40 && this.sum < 800) return;
        // one late picture says nothing: the slowest few are left out
        const most = this.all.sort((a, b) => a - b).slice(0, Math.ceil(this.all.length * 0.85)),
          avg = most.reduce((a, b) => a + b, 0) / most.length;
        this.all = [];
        this.sum = 0;
        if (this.hold-- > 0) return;
        if (avg > 45 && this.i > 0) this.go(0, 1);
        else if (avg > 21 && this.i > 0) this.go(this.i - 1, 1);
        else if (avg < 17.4 && this.i < this.levels.length - 1 && !this.failed) this.go(this.i + 1, 2);
      });
  }
  go(i, hold) {
    if (i < this.i) this.failed = true; // it was too much once: stay at the level that works
    this.i = i;
    this.hold = hold;
    this.change(this.scale);
  }
  get scale() {
    return this.levels[this.i];
  }
}

/* ---------- the steps ---------- */
class Steps {
  constructor(names, enter, exit, gap = 0.26) {
    Object.assign(this, { names, enter, exit, gap, i: -1 });
    this.say = $('#say');
  }
  get name() {
    return this.names[this.i];
  }
  el(i = this.i) {
    return $(`[data-step="${this.names[i]}"]`);
  }
  go(to, instant = false) {
    const i = typeof to === 'string' ? this.names.indexOf(to) : clamp(to, 0, this.names.length - 1);
    if (i === this.i || i < 0) return;
    const from = this.i,
      dir = i > from ? 1 : -1,
      old = this.el(from);
    if (old) this.exit(this.names[from], old, dir);
    this.i = i;
    const el = this.el();
    const wait = old && !instant && !still.matches ? this.gap : 0;
    after('step', wait, () => {
      $$('[data-step]').forEach((s) => (s.hidden = s !== el));
      this.enter(this.name, el, dir, from < 0);
      const h = $('h1,h2', el);
      if (h && from >= 0) {
        h.tabIndex = -1;
        h.focus({ preventScroll: true });
      }
      window.dispatchEvent(new CustomEvent('step', { detail: this.name }));
    });
  }
  next() {
    this.go(this.i + 1);
  }
  back() {
    this.go(this.i - 1);
  }
}
