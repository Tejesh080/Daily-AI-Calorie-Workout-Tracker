'use strict';
/* global $, $$, ACTIVITY, after, buzz, clamp, Clock, DIETS, ease, everyFrame, feet, fmt, healthyKg, kilo, lerp, me, PACES, rect, running, Scene, Scrub, shrink, smooth, Spring, startClock, Steps, still, target, tween */
/* eslint-disable @typescript-eslint/no-unused-expressions -- plain scripts on one page: the next one uses these names */
// Titanium: calories are heat. A finger warms the plate and it takes on colour, a number that changes melts, and every
// step sends one wave of heat from the button over the whole screen.

const stage = $('#stage'),
  scene = new Scene(stage),
  bar = $('.bar'),
  QUESTIONS = ['sex', 'age', 'height', 'weight', 'goal', 'week', 'food'],
  NAMES = ['launch', 'welcome', ...QUESTIONS, 'target'];
const sect = (n) => $(`[data-step="${n}"]`);

/** The metal of each step: its skin in nanometres (3 silver, 13 champagne, 70 ice), how far that drifts, where the light stands. */
const METAL = {
  launch: { nm: 2, drift: 6, turn: 0.5 },
  welcome: { nm: 4, drift: 9, turn: 0.75 },
  sex: { nm: 9, drift: 12, turn: 1.15 },
  age: { nm: 71, drift: 12, turn: 0.5 },
  height: { nm: 5, drift: 10, turn: 1.0 },
  weight: { nm: 80, drift: 12, turn: 0.55 },
  goal: { nm: 10, drift: 11, turn: 1.1 },
  week: { nm: 77, drift: 11, turn: 0.6 },
  food: { nm: 8, drift: 12, turn: 1.05 },
  target: { nm: 4, drift: 9, turn: 0.7 },
};

const lineOf = (s) => s.split('<br>').map((t) => `<span data-cut>${t}</span>`).join('<br>');
for (const [name, list] of [['week', ACTIVITY], ['food', DIETS]]) $('.rows', sect(name)).innerHTML = list.map((x, i) => `<button data-i="${i}" aria-pressed="false">${lineOf(x.br || x.label)}</button>`).join('');
$('.pace').innerHTML = PACES.map((p) => `<button data-p="${p}" aria-pressed="${p === me.pace}" aria-label="${p} kilos a week"><span>${p} kg</span></button>`).join('');

/* ---------- where things lie ---------- */
const cuts = {},
  spots = {},
  slot = { open: new Spring(0, 2.6, 0.86), seen: new Spring(0, 2.2, 1), heat: 0 },
  pill = { x: new Spring(0, 2.6, 0.8), heat: 0 };
function boxOf(el) {
  const s = rect(el.closest('section')),
    b = rect(el),
    k = scene.w / s.width || 1;
  return { x: (b.left - s.left + b.width / 2) * k, y: (b.top - s.top + b.height / 2) * k, w: (b.width / 2) * k, h: (b.height / 2) * k };
}
function measure() {
  if (!scene.ok) return;
  for (const name of NAMES) {
    const s = sect(name),
      was = s.hidden;
    s.hidden = false;
    const old = cuts[name];
    cuts[name] = $$('[data-cut]', s).map((el, i) => {
      const btn = el.closest('button'),
        on = !btn || !btn.hasAttribute('aria-pressed') || btn.getAttribute('aria-pressed') === 'true';
      return { el, btn, text: el.textContent, to: el.dataset.to, size: parseFloat(getComputedStyle(el).fontSize), ...boxOf(el), lift: old?.[i].lift || new Spring(+on, 2.8, 0.9), press: new Spring(0, 5, 0.7), t: old?.[i].t || new Spring(0, 1.15, 1), heat: 0 };
    });
    spots[name] = Object.fromEntries([...$$('.spot', s).map((el) => [el.classList[1] || 'main', boxOf(el)]), ['fine', $$('.fine button', s).map((el) => ({ el, heat: 0, ...boxOf(el) }))], ['pace', $$('.pace button', s).map(boxOf)]]);
    const go = $('.go', s);
    if (go) Object.assign(slot, boxOf(go));
    s.hidden = was;
  }
  pill.x.jump(spots.target.pace[PACES.indexOf(me.pace)].x);
}

/* ---------- the wave of heat between two steps ---------- */
const wave = { x: 0, y: 0, r: 1e5 };
const passed = (x, y) => wave.r - Math.hypot(x - wave.x, y - wave.y);
function spread(x, y, name, dur = 1.25) {
  const { w, h } = scene,
    far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 460;
  Object.assign(wave, { x, y, r: 0 });
  scene.base = [scene.base[1], METAL[name].nm, METAL[name].drift];
  scene.front = [x, y, 0, 60];
  scene.fade = 5; // what the last step left behind goes with it
  if (still.matches) scene.wipe();
  tween('wave', still.matches ? 0 : dur, (k) => {
    wave.r = scene.front[2] = far * k;
    scene.pulse = still.matches ? 0 : 60 * (1 - smooth(0.7, 1, k));
  }, {
    curve: (x) => 1 - Math.pow(1 - x, 2),
    end() {
      wave.r = scene.front[2] = 1e5;
      scene.pulse = 0;
      scene.fade = 0.75;
      for (const a of acts)
        if (a.out) {
          a.el.hidden = true;
          a.el.classList.remove('gone');
        }
      acts = acts.filter((a) => !a.out);
      printed(acts[0].el).forEach((el) => (el.style.opacity = ''));
    },
  });
}
/** What is printed on the plate, not cut: it comes and goes as the wave passes. */
const printed = (el) => [...el.children].filter((c) => !c.matches('.spot,.val,.drag,.go,.foods,.words,.rows,.mark'));
let acts = [];

/* ---------- numbers ---------- */
const scrubs = {};
function scrub(name, opt, show) {
  const s = sect(name),
    hint = $('.hint', s);
  const c = new Scrub($('.drag', s), {
    ...opt,
    onInput(v, first) {
      show(v);
      $('.val', s).textContent = opt.step < 1 ? kilo(v) : v;
      if (!first) hint.classList.add('done');
    },
  });
  c.onMove = (_, dx, dy) => {
    light.drag += (dx - dy) * 0.0032;
    scene.tilt.x.to = clamp(-dx * 0.16, -0.9, 0.9);
    scene.tilt.y.to = -1 + clamp(-dy * 0.1, -0.5, 1.4);
  };
  c.onHold = (on) => {
    if (!on) (scene.tilt.x.to = 0), (scene.tilt.y.to = -1);
  };
  $$('.fine button', s).forEach((b, i) =>
    b.addEventListener('click', () => {
      buzz(6);
      c.nudge(+b.dataset.n);
      light.drag += b.dataset.n * 0.05;
      if (scene.ok) spots[name].fine[i].heat = 1;
    }),
  );
  scrubs[name] = c;
}
scrub('age', { min: 18, max: 100, step: 1, value: me.age, px: 26, label: 'Age', text: (v) => `${v} years` }, (v) => (me.age = v));
scrub('height', { min: 120, max: 230, step: 1, value: me.heightCm, px: 18, label: 'Height', text: (v) => `${v} cm, ${feet(v)[0]} feet ${feet(v)[1]} inches` }, (v) => {
  me.heightCm = v;
  $('#feet').textContent = `${feet(v)[0]} ft ${feet(v)[1]} in`;
});
scrub('weight', { min: 30, max: 300, step: 0.5, value: me.kg, px: 14, label: 'Weight now', text: (v) => `${kilo(v)} kilos` }, (v) => (me.kg = v));
scrub('goal', { min: 30, max: 299.5, step: 0.5, value: me.goalKg, px: 16, label: 'Goal weight', text: (v) => `${kilo(v)} kilos, ${kilo(me.kg - v)} to lose` }, (v) => {
  me.goalKg = v;
  const low = scrubs.goal && v <= scrubs.goal.min;
  $('.under b', sect('goal')).textContent = `${kilo(me.kg - v)} kg`;
  $('.under span', sect('goal')).textContent = low ? 'to lose, the lowest healthy goal' : 'to lose';
});
everyFrame((t, dt) => scrubs[steps.name]?.tick(dt));

/** Two neighbours of a value and how far the one has melted into the other. */
const between = (x, every, a, b) => {
  const f = Math.floor(x / every + 1e-6),
    k = still.matches ? Math.round(x / every - f) : smooth(a, b, x / every - f);
  return [f * every, (f + 1) * every, k];
};
function numeral(name, seen, dt) {
  const c = scrubs[name],
    s = spots[name].main,
    row = (v) => scene.letters.row(v),
    x = clamp(c.x, c.min, c.max),
    speed = Math.abs(c.x - (c.before ?? c.x)) / c.step / Math.max(dt, 1e-3);
  c.before = c.x;
  c.rush = lerp(c.rush || 0, clamp(speed / 26, 0, 1), 1 - Math.exp(-dt * 9));
  const warm = 0.19 + (still.matches ? 0 : c.rush * 0.95 + (c.held ? 0.1 : 0)),
    [a, b, t] = c.step < 1 ? between(x, 1, 0.62, 0.9) : between(x, 1, 0.22, 0.78),
    A = `${a}`,
    B = b > c.max ? A : `${b}`,
    wide = lerp(row(A).w, row(B).w, t);
  if (c.step === 1) return scene.word({ a: A, b: B, t, x: s.x, y: s.y, size: Math.min(s.h * 2.36, (s.w * 2) / wide), show: seen, warm, rate: 7 });
  const half = '.5',
    size = Math.min(s.h * 2.1, s.w / (wide / 2 + row(half).w * 0.42 - 0.04)),
    on = still.matches ? +(x % 1 === 0.5) : 1 - smooth(0.12, 0.38, Math.abs(x - Math.floor(x + 1e-6) - 0.5));
  const x0 = s.x - size * 0.07; // a little to the left, so that the half has room
  scene.word({ a: A, b: B, t, x: x0, y: s.y, size, show: seen, warm, rate: 7 });
  scene.word({ a: half, x: x0 + (wide / 2 + row(half).w * 0.21 + 0.03) * size, y: s.y + 0.345 * size * 0.58, size: size * 0.42, show: (x, y, i) => on * seen(x, y, i), warm: warm * 1.1, rate: 7 });
}

/* ---------- choices ---------- */
const pick = {};
function choose(name, b) {
  buzz(8);
  $$('button[aria-pressed]', sect(name)).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  if (name !== 'target') $('.go', sect(name)).disabled = false;
  pick[name] = b;
  for (const c of cuts[name] || []) if (c.btn === b) c.heat = 1.25;
}
$$('.words button').forEach((b) => b.addEventListener('click', () => ((me.sex = b.dataset.v), choose('sex', b))));
$$('.rows button', sect('week')).forEach((b) => b.addEventListener('click', () => ((me.activity = ACTIVITY[+b.dataset.i].v), choose('week', b))));
$$('.rows button', sect('food')).forEach((b) => b.addEventListener('click', () => ((me.diet = DIETS[+b.dataset.i].v), choose('food', b))));
$$('.pace button').forEach((b, i) =>
  b.addEventListener('click', () => {
    me.pace = +b.dataset.p;
    choose('target', b);
    pill.heat = 1.1;
    if (scene.ok) pill.x.to = spots.target.pace[i].x;
    forge.heat = 1.2;
    showTarget(0.9);
  }),
);

/* ---------- welcome: dal, roti and chai melt into their calories, one after the other or under a finger ---------- */
const food = { i: -1, held: -1 };
function tour(wait) {
  after('tour', wait, () => {
    if (steps.name !== 'welcome') return;
    food.i = (food.i + 1) % 3;
    tour(2.1);
  });
}
$$('.foods button').forEach((b, i) => {
  b.addEventListener('pointerdown', (e) => {
    b.releasePointerCapture?.(e.pointerId);
    stop('tour');
    food.i = food.held = i;
    buzz(6);
  });
  b.addEventListener('pointerenter', (e) => {
    if (food.held < 0 && e.pointerType !== 'mouse') return;
    stop('tour');
    food.i = i;
  });
});
for (const k of ['pointerup', 'pointercancel'])
  addEventListener(k, () => {
    if (steps.name === 'welcome' && (food.held >= 0 || !running.has('tour')) && !still.matches) tour(1.6);
    food.held = -1;
  });

/* ---------- a finger warms the plate ---------- */
const finger = { x: 0, y: 0, down: false, at: -9 };
{
  const to = (e) => {
    const r = rect(stage);
    finger.x = e.clientX / shrink - r.left;
    finger.y = e.clientY / shrink - r.top;
    finger.at = Clock.t;
  };
  stage.addEventListener('pointerdown', (e) => ((finger.down = true), to(e)), true);
  stage.addEventListener('pointermove', to, true);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => (finger.down = false), true);
}

/* ---------- every frame: what is cut into the plate now ---------- */
const light = { drag: 0 };
const cool = (o, dt, speed = 2.6) => (o.heat = Math.max(0, (o.heat || 0) * Math.exp(-dt * speed)));
function draw({ name, out }, dt) {
  const seen = out ? (x, y) => 1 - smooth(-120, -20, passed(x, y)) : (x, y) => smooth(26, 170, passed(x, y));
  if (name === 'launch') return drawLaunch(out ? seen : null, dt);
  for (const [i, c] of cuts[name].entries()) {
    const chosen = !c.btn || !c.btn.hasAttribute('aria-pressed') || c.btn === pick[name];
    c.lift.to = +chosen;
    c.lift.step(dt);
    c.press.to = +!!c.btn?.matches(':active');
    c.press.step(dt);
    cool(c, dt);
    let t = 0,
      warm = c.lift.v * 0.22 * clamp(c.size / 120, 0.5, 1) + c.heat;
    if (c.to) {
      c.t.to = +(food.i === i);
      c.t.step(dt);
      t = clamp(c.t.v, 0, 1);
      warm = 0.24 + 3.2 * t * (1 - t) + t * 0.12;
      if (still.matches) t = Math.round(t);
    }
    scene.word({ a: c.text, b: c.to || c.text, t, x: c.x, y: c.y, size: c.size * (1 - 0.045 * c.press.v), lift: clamp(c.lift.v, 0, 1), show: seen, warm, rate: 8 });
  }
  if (scrubs[name]) numeral(name, seen, dt);
  for (const b of spots[name].fine) {
    cool(b, dt, 3.4);
    scene.box({ x: b.x, y: b.y, w: 29, h: 29, r: 29, lift: -1, show: seen(b.x, b.y), warm: b.heat, rate: 12 });
  }
  if (name === 'target') drawTarget(seen, out, dt);
}
function drawSlot(dt) {
  if (steps.name === 'launch') slot.seen.to = 0;
  const b = $('.go', sect(steps.name));
  if (b) {
    slot.seen.to = 1;
    slot.open.to = +!b.disabled;
  }
  slot.open.step(dt);
  slot.seen.step(dt);
  cool(slot, dt, 2.2);
  const { x, y, w, h } = slot,
    show = clamp(slot.seen.v, 0, 1) * (steps.name === 'welcome' ? smooth(-40, 90, passed(x, y)) : 1),
    open = clamp(slot.open.v, 0, 1);
  if (show < 0.01) return;
  if (open < 0.99) scene.box({ x, y, w, h, r: 14, lift: -1, show });
  if (open > 0.01) scene.box({ x, y, w, h: h * open, r: 14, show, warm: 0.13 + slot.heat, rate: 9 });
}
/** Where the light has its middle: on the number, or on what was chosen. */
function middle(name) {
  const { w, h } = scene,
    s = spots[name],
    c = cuts[name];
  if (name === 'launch') return [w / 2, c[1].y];
  if (name === 'welcome') return [w / 2, c[food.i]?.y ?? c[1].y];
  if (s.main) return [s.main.x, s.main.y];
  if (s.total) return [s.total.x, s.total.y];
  const on = c.filter((x) => x.btn === pick[name]),
    all = on.length ? on : c;
  return [w / 2, (all[0].y + all.at(-1).y) / 2 || h / 2];
}
everyFrame((t, dt) => {
  if (!scene.ok || !spots.launch || !acts.length) return;
  scene.clear();
  const name = steps.name,
    [mx, my] = middle(name);
  scene.mid.x.to = mx;
  scene.mid.y.to = my;
  scene.turn.to = METAL[name].turn + light.drag + (still.matches ? 0 : 0.2 * Math.sin(t * 0.42));
  for (const a of acts) {
    draw(a, dt);
    if (acts.length > 1)
      for (const el of printed(a.el)) {
        const b = a.boxes.get(el);
        const p = passed(b.x, b.y);
        el.style.opacity = (a.out ? 1 - smooth(-170, -70, p) : smooth(30, 200, p)).toFixed(3);
      }
  }
  drawSlot(dt);
  if (!still.matches) {
    if (finger.down) scene.flame(finger.x, finger.y, 22, 0.85, 10);
    else if (t - finger.at < 0.12) scene.flame(finger.x, finger.y, 17, 0.36, 6);
  }
  scene.step(t, dt);
});

/* ---------- coming and going ---------- */
let leaving = null;
const steps = new Steps(NAMES, enter, (name, el) => (leaving = { name, el }), 0);
function settle() {
  if (!running.has('wave')) return;
  const f = running.get('wave');
  f(Clock.t + 99);
}
function enter(name, el) {
  stage.dataset.on = name;
  const q = QUESTIONS.indexOf(name);
  bar.classList.toggle('on', q >= 0 || name === 'target');
  $('#count').textContent = q >= 0 ? `${q + 1} of ${QUESTIONS.length}` : '';
  const old = leaving;
  leaving = null;
  if (name === 'goal') {
    // a goal is under the weight of now, and never under a healthy weight for the height
    const lo = Math.min(healthyKg(me.heightCm), me.kg),
      hi = Math.max(lo, me.kg - 0.5),
      c = scrubs.goal;
    c.range(lo, hi);
    if (!c.touched) c.set(clamp(Math.round(me.kg * 0.9 * 2) / 2, lo, hi));
    c.touched = true;
  }
  if (!scene.ok) return name === 'launch' ? after('launch', 1, () => steps.go('welcome')) : name === 'target' && showTarget(0);
  settle();
  for (const k of ['forge', 'seam', 'seam-end']) stop(k);
  if (name === 'launch' || !old) acts = [];
  // the button stays where it is, only its word is another one
  if ($('.go', el)) $('.go', el).style.opacity = '';
  if (old && $('.go', old.el)) $('.go', old.el).style.opacity = 0;
  const act = (n, e, out) => ({ name: n, el: e, out, boxes: new Map(printed(e).map((c) => [c, boxOf(c)])) });
  if (old && name !== 'launch') {
    old.el.hidden = false;
    old.el.classList.add('gone');
    acts = [act(old.name, old.el, true)];
  }
  acts.push(act(name, el, false));
  if (name === 'launch') return launch();
  stop('fire');
  const glow = scene.fire[2];
  if (glow) tween('fire', still.matches ? 0 : 0.9, (x) => (scene.fire[2] = glow * (1 - x)), { curve: ease.soft });
  printed(el).forEach((c) => (c.style.opacity = still.matches ? '' : 0));
  const near = Clock.t - finger.at < 0.5 && !still.matches,
    [cx, cy] = old?.name === 'launch' ? middle('launch') : [scene.w / 2, slot.y || scene.h / 2];
  spread(near ? finger.x : cx, near ? finger.y : cy, name);
  if (near) slot.heat = 0.9;
  if (name === 'welcome') {
    food.i = -1;
    if (still.matches) food.i = 0;
    else tour(1.7);
  }
  if (name === 'target') forge();
}

/* ---------- launch: a dark plate, a flame cuts the name out of it, and its heat brings up the colour ---------- */
const pen = { x: 0, y: 0, on: 0, k: 0 },
  launched = { fire: 47 };
function launch() {
  const on = () => steps.name === 'launch' && steps.go('welcome');
  Object.assign(wave, { r: 1e5 });
  scene.wipe();
  scene.base = [2, 2, 6];
  scene.front = [0, 0, 1e5, 60];
  scene.pulse = 0;
  slot.seen.jump(0);
  slot.open.jump(1);
  light.drag = 0;
  const [mx, my] = [scene.w / 2, cuts.launch[1].y];
  scene.mid.x.jump(mx);
  scene.mid.y.jump(my);
  scene.fire = [scene.w * 0.62, scene.h * 0.36, 0];
  pen.k = 0;
  if (still.matches) {
    pen.k = 3;
    scene.lit = 1;
    scene.fire[2] = launched.fire;
    return after('launch', 1.3, on);
  }
  scene.turn.jump(-1.5);
  scene.lit = 0;
  tween('lit', 2.1, (x) => (scene.lit = 0.1 * smooth(0, 0.22, x) + 0.9 * smooth(0.42, 1, x)), { curve: (x) => x });
  tween('pen', 1.5, (x) => (pen.k = x * 3), { delay: 0.3, curve: (x) => x });
  tween('fire', 1.7, (x) => (scene.fire[2] = launched.fire * x), { delay: 1.05, curve: (x) => x * x * (3 - 2 * x) });
  after('launch', 3.35, on);
}
function drawLaunch(leaving, dt) {
  const [a, and, b] = cuts.launch,
    half = (c) => (scene.letters.row(c.text).w * c.size) / 2;
  // three strokes: Cals, and, Reps
  const part = pen.k < 1.25 ? 0 : pen.k < 1.6 ? 1 : 2,
    u = clamp([pen.k / 1.25, (pen.k - 1.25) / 0.35, (pen.k - 1.6) / 1.4][part], 0, 1),
    c = [a, and, b][part],
    x = c.x + lerp(-half(c) - 6, half(c) + 6, u);
  const lit = Math.min(1, pen.k / 0.12, (3 - pen.k) / 0.08);
  if (lit > 0 && !leaving) scene.torch(x, c.y + Math.sin(u * 19) * c.size * 0.1, part === 1 ? 10 : 17, lit * (0.9 + 0.1 * Math.sin(Clock.t * 90)));
  for (const [i, w] of [a, and, b].entries()) {
    const at = pen.k >= 2.99 || i < part ? 1e3 : i > part ? -1e3 : x;
    w.heat = i === part && pen.k < 2.99 ? 1.25 : (w.heat || 0) * Math.exp(-dt * 2.4);
    const cutAt = (lx) => smooth(-16, 34, at - lx);
    scene.word({ a: w.text, x: w.x, y: w.y, size: w.size, show: leaving || cutAt, warm: (lx) => 0.3 + w.heat * (at > 999 ? 1 : Math.exp(-Math.max(0, at - lx) / 170)), rate: 14 });
  }
}

/* ---------- target: the number comes out of molten metal, then one weld in three colours ---------- */
let total = 0,
  weldAt = 0;
const pour = { show: 1, fat: 0 };
function forge() {
  const el = sect('target'),
    s = spots.target.seam;
  total = target().kcal;
  scene.weld = [0, 0, 0, 0];
  const later = [$('.unit', el), $('.split', el), $('.pace', el), $('.when', el)];
  if (still.matches) {
    scene.weld = [s.x - s.w, s.x + s.w, s.y, 10];
    later.forEach((c) => (c.style.visibility = ''));
    return showTarget(0);
  }
  later.forEach((c) => (c.style.visibility = 'hidden'));
  Object.assign(pour, { show: 0, fat: 0 });
  forge.heat = 0;
  tween('forge', 1.5, (x) => {
    pour.show = smooth(0, 0.34, x);
    pour.fat = 15 * smooth(0.05, 0.4, x) * (1 - smooth(0.4, 0.86, x));
    forge.heat = 2.0 * smooth(0, 0.22, x) * (1 - 0.35 * smooth(0.55, 1, x));
  }, { delay: 0.5, curve: (x) => x });
  const fade = (c, delay) => after(c, delay, () => ((c.style.visibility = ''), tween(c, 0.6, (x) => (c.style.opacity = x))));
  fade(later[0], 1.75);
  const cols = [...$('.split', el).children];
  cols.forEach((c) => (c.style.opacity = 0));
  showTarget(0);
  const shares = showTarget.at.slice(4);
  after('seam', 1.75, () => {
    later[1].style.visibility = later[1].style.opacity = '';
    tween('seam', 1.25, (x) => {
      scene.weld = [s.x - s.w, s.x - s.w + 2 * s.w * x, s.y, 10];
      cols.forEach((c, i) => (c.style.opacity = smooth(0, 0.16, x - [0, ...shares][i])));
      weldAt = x;
    }, { curve: (x) => x + 0.12 * Math.sin(x * 6.283) * 0.5, end: () => ((weldAt = 0), cols.forEach((c) => (c.style.opacity = ''))) });
  });
  fade(later[2], 2.7);
  fade(later[3], 2.85);
}
forge.heat = 0;
function drawTarget(seen, out, dt) {
  const s = spots.target.total,
    [a, b, t] = between(total, 10, 0.2, 0.8),
    A = fmt(a),
    B = fmt(b),
    row = (v) => scene.letters.row(v).w,
    size = Math.min(s.h * 2, (s.w * 2) / lerp(row(A), row(B), t));
  if (!running.has('forge')) forge.heat = Math.max(0, forge.heat * Math.exp(-dt * 2.4));
  scene.word({ a: A, b: B, t, x: s.x, y: s.y, size, show: out ? seen : pour.show, fat: pour.fat, warm: 0.19 + forge.heat, rate: 10 });
  const p = spots.target.pace;
  pill.x.step(dt);
  cool(pill, dt);
  const look = $('.pace').style,
    shown = out ? seen(pill.x.v, p[0].y) : look.visibility === 'hidden' ? 0 : look.opacity === '' ? 1 : +look.opacity;
  scene.box({ x: pill.x.v, y: p[0].y, w: p[0].w, h: 22, r: 12, show: shown, warm: 0.12 + pill.heat, rate: 9, deep: 3 });
  if (weldAt && !out) scene.torch(scene.weld[1], scene.weld[2], 12, 0.85);
  if (out) scene.weld[3] = 10 * seen(s.x, spots.target.seam.y);
}
function showTarget(dur) {
  const g = target(),
    all = g.protein * 4 + g.carbs * 4 + g.fat * 9,
    to = [g.kcal, g.protein, g.carbs, g.fat, (g.protein * 4) / all, (g.protein * 4 + g.carbs * 4) / all],
    el = ['#gP', '#gC', '#gF'].map((s) => $(s)),
    a = showTarget.at || to,
    s = spots.target?.seam;
  $('.val', sect('target')).textContent = fmt(g.kcal);
  tween('count', still.matches ? 0 : dur, (x) => {
    const v = (showTarget.at = a.map((p, i) => lerp(p, to[i], x)));
    total = v[0];
    el.forEach((e, i) => (e.textContent = fmt(v[i + 1])));
    $('.split').style.gridTemplateColumns = `${v[4].toFixed(4)}fr ${(v[5] - v[4]).toFixed(4)}fr ${(1 - v[5]).toFixed(4)}fr`;
    if (s) scene.bands = [s.x - s.w + 2 * s.w * v[4], s.x - s.w + 2 * s.w * v[5]];
  });
  if (!dur) showTarget.at = to;
  const same = me.goalKg >= me.kg,
    slow = g.pace < me.pace - 0.05;
  $('.when').textContent = same
    ? 'This keeps your weight where it is.'
    : g.weeks
      ? `${slow ? `${fmt(g.kcal)} is as low as we go, so it’s about ${Math.round(g.pace * 20) / 20}\u00a0kg a week` : `Losing ${me.pace}\u00a0kg a week`}. You’d reach ${kilo(me.goalKg)}\u00a0kg in about ${g.weeks}\u00a0${g.weeks === 1 ? 'week' : 'weeks'}.`
      : 'We never go lower than this. Moving more is what will bring your weight down.';
}
function restart() {
  me.sex = me.activity = me.diet = null;
  me.pace = 0.5;
  for (const k in pick) delete pick[k];
  scrubs.goal.touched = false;
  $$('[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === '0.5')));
  for (const n of ['sex', 'week', 'food']) $('.go', sect(n)).disabled = true;
  if (scene.ok) pill.x.jump(spots.target.pace[1].x);
  for (const name in cuts) for (const c of cuts[name]) if (c.btn?.hasAttribute('aria-pressed')) c.lift.jump(0);
  steps.go('launch', true);
}

/* ---------- buttons ---------- */
$$('.go').forEach((b) => b.addEventListener('pointerdown', () => !b.disabled && (slot.heat = 1)));
$$('[data-next]').forEach((b) => b.addEventListener('click', () => (buzz(10), steps.next())));
$('#back').addEventListener('click', () => steps.back());
$('#start').addEventListener('click', () => {
  if (!scene.ok || still.matches) return restart();
  // the light goes out, and it begins again
  bar.classList.remove('on');
  const parts = printed(sect('target'));
  parts.concat($('#start')).forEach((c) => tween(c, 0.35, (x) => (c.style.opacity = 1 - x)));
  slot.heat = 1.6;
  tween('lit', 0.8, (x) => (scene.lit = 1 - x), { delay: 0.15, curve: ease.soft });
  after('again', 1, () => {
    parts.concat($('#start')).forEach((c) => (c.style.opacity = ''));
    scene.weld = [0, 0, 0, 0];
    restart();
  });
});
stage.addEventListener('click', () => {
  // a tap does not have to wait for the end of the opening
  if (steps.name !== 'launch' || !running.has('launch') || running.has('pen')) return;
  stop('launch');
  scene.lit = 1;
  stop('lit');
  steps.go('welcome');
});
const LABEL = { launch: 'Launch', welcome: 'Welcome', sex: 'Male or female', age: 'Age', height: 'Height', weight: 'Weight', goal: 'Goal', week: 'Normal week', food: 'Food', target: 'Target' };
$('#jump').innerHTML = NAMES.map((n) => `<button data-to="${n}">${LABEL[n]}</button>`).join('');
$('#jump').addEventListener('click', (e) => {
  const to = e.target.dataset?.to;
  if (!to || to === steps.name) return;
  for (const k of ['launch', 'pen', 'lit', 'again', 'tour']) stop(k);
  scene.lit = 1;
  scene.weld = [0, 0, 0, 0];
  pen.k = 3;
  me.sex ??= 'm';
  if (to === 'target') me.activity ??= 1.375;
  to === 'launch' ? restart() : steps.go(to);
});
addEventListener('step', (e) => $$('#jump button').forEach((b) => (b.dataset.to === e.detail ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'))));

const begin = (saved = {}) => {
  Object.assign(me, saved.me);
  measure();
  scene.onSize = measure;
  steps.go(saved.step && saved.step !== 'launch' ? saved.step : 'launch', true);
  startClock();
};
window.claude?.hot?.snapshot?.(() => ({ me, step: steps.name }));
Promise.all([document.fonts.load('700 expanded 80px "Anek Latin"'), document.fonts.load('600 20px "Anek Latin"')]).finally(() =>
  window.claude?.hot?.ready ? window.claude.hot.ready(begin) : begin(window.claude?.hot?.data),
);
