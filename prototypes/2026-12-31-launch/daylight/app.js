'use strict';
/* global $, $$, ACTIVITY, after, buzz, clamp, DAY, DIETS, ease, everyFrame, feet, fmt, healthyKg, kilo, lerp, me, PACES, rect, running, Scene, Scrub, shrink, smooth, startClock, Steps, still, target, tween */
/* eslint-disable @typescript-eslint/no-unused-expressions -- plain scripts on one page: the next one uses these names */
// Daylight: the glass is the app. Through it dal is 126, a scale becomes one number, and a choice turns blue.

const stage = $('#stage'),
  scene = new Scene(stage),
  bar = $('.bar'),
  QUESTIONS = ['sex', 'age', 'height', 'weight', 'goal', 'week', 'food'],
  NAMES = ['launch', 'welcome', ...QUESTIONS, 'target'];
const sect = (n) => $(`[data-step="${n}"]`);

/* ---------- words the page is made of ---------- */
const lineOf = (s) => s.split('<br>').map((t) => `<span data-ink="see" class="lbl">${t}</span>`).join('<br>');
for (const [name, list] of [['week', ACTIVITY], ['food', DIETS]]) $('.rows', sect(name)).innerHTML = list.map((x, i) => `<button data-i="${i}" aria-pressed="false">${lineOf(x.br || x.label)}</button>`).join('');
$('.pace').innerHTML = PACES.map((p) => `<button data-p="${p}" aria-pressed="${p === me.pace}" aria-label="${p} kilos a week"><span data-ink="see" class="lbl">${p} kg</span></button>`).join('');

/** Where an element lies on its own sheet, whatever the sheet is doing. */
function boxOf(el) {
  const s = rect(el.closest('section')),
    b = rect(el);
  return { x: b.left - s.left + b.width / 2, y: b.top - s.top + b.height / 2, w: b.width / 2, h: b.height / 2 };
}
/** Prints the words of one step: red channel on the paper, green and blue what the glass shows of them. */
function setType(x, el, sheet) {
  const css = getComputedStyle(el),
    b = rect(el),
    left = b.left - sheet.left,
    mid = b.top - sheet.top + b.height / 2;
  x.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  x.letterSpacing = css.letterSpacing === 'normal' ? '0px' : css.letterSpacing;
  const write = (text, color, dx = 0) => {
    const m = x.measureText(text);
    x.fillStyle = color;
    x.fillText(text, left + dx, mid + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
  };
  const kind = el.dataset.ink,
    text = el.textContent;
  write(text, '#f00');
  if (kind === 'solid') write(text, '#0f0');
  if (kind === 'see') write(text, '#00f');
  if (kind === 'swap') {
    x.font = x.font.replace(/[\d.]+px/, (s) => `${parseFloat(s) * 0.84}px`);
    write(el.dataset.through, '#00f', (b.width - x.measureText(el.dataset.through).width) / 2);
  }
}
const pics = {};
function print() {
  if (!scene.ok) return;
  for (const name of NAMES) {
    const s = sect(name),
      was = s.hidden;
    s.hidden = false;
    const words = $$('[data-ink]', s);
    if (pics[name]) scene.gl.g.deleteTexture(pics[name].tex);
    const sheet = rect(s);
    pics[name] = words.length ? scene.picture(scene.w, scene.h, 2, (x) => words.forEach((el) => setType(x, el, sheet))) : null;
    spots[name] = Object.fromEntries($$('.spot', s).map((el) => [el.classList[1] || 'main', boxOf(el)]));
    s.hidden = was;
  }
  for (const s of scene.sheets) s.pic = pics[s.name];
}
const spots = {};

/** The figures 0 to 9, drawn once large and used at any size. */
let figures;
function castFigures() {
  const size = 200,
    pad = 14,
    all = '0123456789.,';
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `${size}px "Rozha One"`;
  let at = pad;
  const cut = {};
  for (const c of all) {
    const w = probe.measureText(c).width;
    cut[c] = { x: at, w };
    at += w + pad * 2;
  }
  const m = probe.measureText('0'),
    h = 260,
    base = 200;
  figures = { cut, size, pad, W: at, H: h, base, mid: base - m.actualBoundingBoxAscent / 2 };
  figures.pic = scene.picture(at, h, 1, (x) => {
    x.font = probe.font;
    x.fillStyle = '#fff';
    for (const c of all) x.fillText(c, cut[c].x, base);
  });
}
const widthOf = (text, size) => [...text].reduce((a, c) => a + figures.cut[c].w * 0.985, 0) * (size / figures.size);
/** A number with its middle at x, y. */
function number(text, x, y, size, to) {
  const f = figures,
    k = size / f.size;
  let at = x - widthOf(text, size) / 2;
  for (const c of text) {
    const g = f.cut[c],
      x0 = g.x - f.pad * 0.9,
      w = g.w + f.pad * 1.8;
    scene.press(f.pic, at - f.pad * 0.9 * k, y - f.mid * k, w * k, f.H * k, to, [x0 / f.W, 0, (x0 + w) / f.W, 1]);
    at += g.w * 0.985 * k;
  }
}

/* ---------- numbers: a long scale on the paper, the exact figure in the glass ---------- */
const scrubs = {};
const SCALE = {
  age: { every: 5, gap: 34, small: 0.42, big: 0.6, show: (v) => `${v}` },
  height: { every: 5, gap: 27, small: 0.62, big: 0.74, show: (v) => `${v}`, down: true },
  weight: { every: 5, gap: 34, small: 0.56, big: 0.68, show: (v) => (v % 1 ? v.toFixed(1) : `${v}`) },
  goal: { every: 5, gap: 34, small: 0.56, big: 0.68, show: (v) => (v % 1 ? v.toFixed(1) : `${v}`) },
};
function scrub(name, opt, show) {
  const s = sect(name),
    hint = $('.hint', s);
  const c = new Scrub($('.drag', s), {
    ...opt,
    px: SCALE[name].gap * opt.step,
    axis: SCALE[name].down ? 'y' : 'x',
    way: -1, // the scale lies under the finger and goes where the finger goes
    onInput(v, first) {
      show(v);
      $('.val', s).textContent = SCALE[name].show(v);
      if (!first) hint.classList.add('done');
    },
  });
  $$('.fine button', s).forEach((b, i) =>
    b.addEventListener('click', () => {
      buzz(6);
      c.nudge(+b.dataset.n);
      const g = scene.ok && scene.glass[2 + i];
      if (g) g.w.vel = g.h.vel = -260;
    }),
  );
  scrubs[name] = c;
}
scrub('age', { min: 18, max: 100, step: 1, value: me.age, label: 'Age', text: (v) => `${v} years` }, (v) => (me.age = v));
scrub('height', { min: 120, max: 230, step: 1, value: me.heightCm, label: 'Height', text: (v) => `${v} cm, ${feet(v)[0]} feet ${feet(v)[1]} inches` }, (v) => {
  me.heightCm = v;
  $('#feet').textContent = `${feet(v)[0]} ft ${feet(v)[1]} in`;
});
scrub('weight', { min: 30, max: 300, step: 0.5, value: me.kg, label: 'Weight now', text: (v) => `${kilo(v)} kilos` }, (v) => (me.kg = v));
scrub('goal', { min: 30, max: 299.5, step: 0.5, value: me.goalKg, label: 'Goal weight', text: (v) => `${kilo(v)} kilos, ${kilo(me.kg - v)} to lose` }, (v) => {
  me.goalKg = v;
  const low = scrubs.goal && v <= scrubs.goal.min;
  $('.under b', sect('goal')).textContent = `${kilo(me.kg - v)} kg`;
  $('.under span', sect('goal')).textContent = low ? 'to lose, the lowest healthy goal' : 'to lose';
});
everyFrame((t, dt) => scrubs[steps.name]?.tick(dt));

/** Draws the scale of one step and, for the glass, the figures that pass under it. */
function scale(name, x0) {
  const c = scrubs[name],
    o = SCALE[name],
    s = spots[name].main,
    unit = s.h * 2,
    small = unit * o.small,
    big = Math.min(unit * o.big, (s.w * 1.55 * 200) / widthOf(o.show(c.value), 200)),
    reach = (o.down ? scene.h : scene.w) / o.gap / 2 + 4;
  for (let n = Math.ceil((c.x - reach) / o.every) * o.every; n <= c.x + reach; n += o.every) {
    if (n < c.min || n > c.max) continue;
    const d = (n - c.x) * o.gap;
    // the scale fades towards the heading and the buttons
    const seen = o.down ? 1 - smooth(0.2, 0.34, Math.abs(d) / scene.h) : 1;
    number(`${n}`, x0 + s.x + (o.down ? 0 : d), s.y - (o.down ? d : 0), small, [0.36 * seen, 0, 0]);
  }
  // most of the way a figure rests in the middle of the glass, then it is quickly followed by the next
  const f = (c.x - c.value) / c.step,
    slip = 8 * f * f * f * Math.abs(f),
    pitch = o.down ? s.h * 2.3 : s.w * 2.1;
  for (const k of [-1, 0, 1]) {
    const v = c.value + k * c.step;
    if (v < c.min || v > c.max || (k && Math.abs(f) < 0.05)) continue;
    const d = (k - slip) * pitch;
    number(o.show(v), x0 + s.x + (o.down ? 0 : d), s.y - (o.down ? d : 0), big, [0, 0, 1]);
  }
}

/* ---------- choices: the glass goes and lies on them ---------- */
const pick = {};
function choose(name, b) {
  buzz(8);
  $$('button[aria-pressed]', sect(name)).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  if (name !== 'target') $('.go', sect(name)).disabled = false;
  pick[name] = b;
}
$$('.words button').forEach((b) => b.addEventListener('click', () => ((me.sex = b.dataset.v), choose('sex', b))));
$$('.rows button', sect('week')).forEach((b) => b.addEventListener('click', () => ((me.activity = ACTIVITY[+b.dataset.i].v), choose('week', b))));
$$('.rows button', sect('food')).forEach((b) => b.addEventListener('click', () => ((me.diet = DIETS[+b.dataset.i].v), choose('food', b))));
$$('.pace button').forEach((b) =>
  b.addEventListener('click', () => {
    me.pace = +b.dataset.p;
    choose('target', b);
    showTarget(0.8);
  }),
);
/** The box around all lines of a choice. */
function around(b) {
  const l = $$('.lbl', b).map(boxOf),
    x0 = Math.min(...l.map((a) => a.x - a.w)),
    x1 = Math.max(...l.map((a) => a.x + a.w)),
    y0 = Math.min(...l.map((a) => a.y - a.h)),
    y1 = Math.max(...l.map((a) => a.y + a.h));
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: (x1 - x0) / 2, h: (y1 - y0) / 2 };
}

/* ---------- welcome: the glass goes from dal to roti to chai, or where the finger takes it ---------- */
const foods = $$('.food'),
  lens = { held: false, x: 0, y: 0, i: 0 };
function tour(wait) {
  after('tour', wait, () => {
    if (steps.name !== 'welcome' || lens.held) return;
    lens.i = (lens.i + 1) % 3;
    lens.free = false;
    tour(2.3);
  });
}
{
  const s = sect('welcome');
  const to = (e) => {
    const r = rect(stage);
    lens.x = clamp(e.clientX / shrink - r.left, 20, scene.w - 20);
    lens.y = clamp(e.clientY / shrink - r.top - (e.pointerType === 'mouse' ? 0 : 58), 40, scene.h * 0.7);
  };
  s.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || !scene.ok) return;
    s.setPointerCapture?.(e.pointerId);
    lens.held = lens.free = true;
    stop('tour');
    to(e);
  });
  s.addEventListener('pointermove', (e) => lens.held && to(e));
  for (const k of ['pointerup', 'pointercancel'])
    s.addEventListener(k, () => {
      if (!lens.held) return;
      lens.held = false;
      if (!still.matches) tour(3);
    });
}

/* ---------- where the glass lies, step by step ---------- */
const glass = {
  launch() {},
  welcome() {
    const r = Math.min(66, scene.h * 0.082),
      w = boxOf(foods[lens.i]);
    lens.free ? scene.put(0, lens.x, lens.y, r) : scene.put(0, w.x, w.y + 2, r);
    scene.form(200, r * 0.95, r * 0.86, 0.5, 1.2);
  },
  sex: () => choice('sex', 1.02, 20, 9),
  age() {
    const s = spots.age.main,
      v = rush('age');
    scene.put(0, s.x, s.y, s.w * (1 + v * 0.16), s.w * (1 - v * 0.1));
    scene.form(200, s.w * 0.62, s.w * 0.52, 0.42, 1.1);
    buttons('age');
  },
  height() {
    const s = spots.height.main,
      v = rush('height');
    scene.put(0, s.x, s.y, s.w * (1 - v * 0.08), s.h * (1 + v * 0.22));
    scene.form(s.h * 0.72, 46, s.h * 0.66, 0.36, 1.1);
    buttons('height');
  },
  weight() {
    const s = spots.weight.main,
      v = rush('weight');
    scene.put(0, s.x, s.y, s.w * (1 + v * 0.14), s.h * (1 - v * 0.12));
    scene.form(200, 48, s.h * 0.66, 0.36, 1.1);
    buttons('weight');
  },
  goal() {
    const s = spots.goal.main,
      c = scrubs.goal;
    scene.put(0, s.x, s.y, s.w, s.h);
    // the weight of now is marked by a small one that comes closer as the goal does
    const d = (me.kg - c.x) * SCALE.goal.gap,
      r = 34 * smooth(0, 0.4, me.kg - c.x);
    scene.put(1, Math.min(s.x + s.w * 0.7 + d * 0.4 + r, scene.w - 46), s.y - s.h - 8 - r * 0.42, r);
    scene.form(200, 48, s.h * 0.66, 0.36, 1.1);
    buttons('goal');
  },
  week: () => choice('week', 1.02, 20, 12),
  food: () => choice('food', 1.02, 20, 14),
  target() {
    const s = spots.target.prism;
    if (!glass.sweeping) scene.put(0, s.x, s.y, s.w, s.h);
    scene.form(20, 36, 20, 0.24, 1.02);
    const b = pick.target || $('.pace [aria-pressed="true"]'),
      a = around(b);
    scene.put(1, a.x, a.y - 1, glass.sweeping ? 0 : a.w + 14, glass.sweeping ? 0 : 23);
  },
};
/** How fast the scale goes, 0 to 1. */
const rush = (name) => {
  const c = scrubs[name],
    v = Math.abs(c.x - (c.before ?? c.x)) / c.step;
  c.before = c.x;
  return still.matches ? 0 : (c.rush = lerp(c.rush || 0, clamp(v / 1.6, 0, 1), 0.2));
};
function choice(name, mag, padX, padY) {
  const b = pick[name];
  if (!b) {
    const s = spots[name].rest;
    scene.put(0, s.x, s.y, s.w);
    return scene.form(200, 48, s.w * 0.86, 0.5, 1.2);
  }
  // from the edge of the page to a little after the last letter
  const a = around(b),
    x0 = 9,
    x1 = Math.min(a.x + a.w * mag + padX, scene.w - 9);
  scene.put(0, (x0 + x1) / 2, a.y, (x1 - x0) / 2, a.h + padY);
  scene.form(24, 20, 9, 0.12, mag);
}
function buttons(name) {
  $$('.fine button', sect(name)).forEach((b, i) => {
    const a = boxOf(b);
    scene.put(2 + i, a.x, a.y, 27);
  });
}
everyFrame(() => {
  if (!scene.ok || !spots.launch) return;
  if (!/age|height|weight|goal/.test(steps.name)) for (const i of [2, 3]) scene.put(i, scene.glass[i].x.to, scene.glass[i].y.to, 0);
  if (!/goal|target/.test(steps.name)) scene.put(1, scene.glass[1].x.to, scene.glass[1].y.to, 0);
  glass[steps.name]?.();
});

/* ---------- sheets ---------- */
const LIVE = {
  age: (x) => scale('age', x),
  height: (x) => scale('height', x),
  weight: (x) => scale('weight', x),
  goal(x) {
    scale('goal', x);
    const g = scene.glass[1];
    if (g.w.v > 4) number(kilo(me.kg), g.x.v + x, g.y.v, 23, [0, 0, 1]);
  },
  target(x) {
    const s = spots.target.total,
      text = fmt(total),
      size = Math.min(s.h * 2.1, ((s.w * 2) / widthOf('2,888', 200)) * 200);
    number(text, x + s.x - s.w + widthOf(text, size) / 2 - 2, s.y, size, [1, 0, 1]);
  },
};
let total = 0;
function slide(old, el, dir, name) {
  const cur = scene.sheets.at(-1),
    next = { name, pic: pics[name], x: dir * scene.w, live: LIVE[name] },
    W = scene.w;
  scene.sheets = cur ? [cur, next] : [next];
  if (old && cur) old.hidden = false;
  tween('slide', still.matches || !cur ? 0 : 0.95, (x) => {
    next.x = dir * W * (1 - x);
    el.style.transform = x === 1 ? '' : `translate3d(${next.x.toFixed(1)}px,0,0)`;
    if (cur && old) {
      cur.x = -dir * W * 0.14 * x;
      old.style.transform = `translate3d(${cur.x.toFixed(1)}px,0,0)`;
      const cover = Math.max(0, W - Math.abs(next.x) + cur.x * dir);
      old.style.clipPath = dir > 0 ? `inset(0 ${cover.toFixed(1)}px 0 0)` : `inset(0 0 0 ${cover.toFixed(1)}px)`;
    }
    scene.slip = x < 1 ? [dir > 0 ? next.x : next.x + W, dir] : [0, 0];
  }, {
    curve: (x) => 1 - Math.pow(1 - x, 3.4),
    end() {
      if (old && old !== el) {
        old.hidden = true;
        old.style.transform = old.style.clipPath = '';
      }
      scene.sheets = [next];
    },
  });
}

/* ---------- coming and going ---------- */
let leaving = null;
const steps = new Steps(NAMES, enter, (name, el) => (leaving = el), 0);
function enter(name, el, dir) {
  stage.dataset.on = name;
  const q = QUESTIONS.indexOf(name);
  bar.classList.toggle('on', q >= 0 || name === 'target');
  $('#count').textContent = q >= 0 ? `${q + 1} of ${QUESTIONS.length}` : '';
  $$('section').forEach((s) => (s.style.transform = s.style.clipPath = ''));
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
  scene.rays = 0;
  scene.cut = 1e4;
  if (name === 'launch') return launch();
  if (name === 'target') return dawn(old, el, dir);
  scene.hour(name);
  slide(old, el, dir, name);
  if (name === 'welcome') {
    lens.i = 0;
    lens.free = false;
    if (!still.matches) tour(3.2);
  }
}

/** Before sunrise the paper is empty. Light comes in, the glass goes down the page and leaves the name behind it. */
function launch() {
  scene.sheets = [{ name: 'launch', pic: pics.launch, x: 0 }];
  Object.assign(scene.now, structuredClone(DAY.night));
  const w = scene.w,
    h = scene.h,
    on = () => steps.name === 'launch' && steps.go('welcome');
  scene.hour('launch', 2.1);
  if (still.matches) {
    scene.put(0, w * 0.78, h * 0.83, 56, 56, true);
    scene.form(200, 56, 48, 0.5, 1.2, true);
    return after('launch', 1.2, on);
  }
  scene.put(0, w / 2, -60, w / 2 - 18, 40, true);
  scene.form(40, 44, 34, 0.3, 1.14, true);
  sweep(-60, h * 0.79, 1.75, 0.55, () => {
    scene.put(0, w - 86, h * 0.815, 60);
    scene.form(200, 58, 52, 0.5, 1.2);
  });
  after('launch', 3.15, on);
}
/** The bar goes down; above it the print is there, below it the paper is still white. */
function sweep(from, to, dur, delay, end) {
  glass.sweeping = true;
  scene.cut = from;
  tween('sweep', dur, (x) => {
    const y = lerp(from, to, x);
    scene.glass[0].y.jump(y);
    scene.cut = y;
  }, {
    delay,
    curve: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
    end() {
      scene.cut = 1e4;
      glass.sweeping = false;
      end?.();
    },
  });
}
/** Night goes by, and the target comes with the next morning. */
function dawn(old, el, dir) {
  const parts = [...el.children].filter((c) => !c.matches('.spot,.val'));
  slide(old, el, dir, 'target');
  if (still.matches) {
    scene.hour('target', 0);
    scene.rays = 1;
    return showTarget(0);
  }
  scene.hour('night', 0.55);
  after('dawn', 0.6, () => scene.hour('target', 1.9));
  parts.forEach((c) => (c.style.opacity = 0));
  const s = spots.target.prism;
  scene.put(0, s.x, -50, s.w, s.h);
  scene.form(20, 36, 20, 0.24, 1.02);
  total = target().kcal;
  sweep(-50, s.y, 1.35, 0.75, () => {
    tween('rays', 1.3, (x) => (scene.rays = x), { curve: ease.soft });
    showTarget(1.3, true);
  });
  parts.forEach((c, i) => tween(c, 0.7, (x) => (c.style.opacity = x), { delay: i === 0 ? 0.7 : i === 1 ? 1.55 : 2 + i * 0.09 }));
}
function showTarget(dur, first) {
  const g = target(),
    all = g.protein * 4 + g.carbs * 4 + g.fat * 9,
    to = [g.kcal, g.protein, g.carbs, g.fat, (g.protein * 4) / all, (g.protein * 4 + g.carbs * 4) / all],
    el = ['#gP', '#gC', '#gF'].map((s) => $(s)),
    a = first || !showTarget.at ? [g.kcal, 0, 0, 0, 1 / 3, 2 / 3] : showTarget.at,
    s = spots.target?.prism;
  $('.val', sect('target')).textContent = fmt(g.kcal);
  tween('count', still.matches ? 0 : dur, (x) => {
    const v = (showTarget.at = a.map((p, i) => lerp(p, to[i], x)));
    total = v[0];
    el.forEach((e, i) => (e.textContent = fmt(v[i + 1])));
    $('.split').style.gridTemplateColumns = `${v[4].toFixed(4)}fr ${(v[5] - v[4]).toFixed(4)}fr ${(1 - v[5]).toFixed(4)}fr`;
    if (s) scene.bands = [s.y + s.h - 5, 24, v[4], v[5]];
  });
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
  steps.go('launch', true);
}

/* ---------- buttons ---------- */
$$('[data-next]').forEach((b) => b.addEventListener('click', () => (buzz(10), steps.next())));
$('#back').addEventListener('click', () => steps.back());
$('#start').addEventListener('click', () => {
  if (!scene.ok || still.matches) return restart();
  // night falls, and it begins again
  scene.hour('night', 0.8);
  tween('rays', 0.4, (x) => (scene.rays = 1 - x));
  [...sect('target').children].forEach((c) => tween(c, 0.35, (x) => (c.style.opacity = 1 - x)));
  bar.classList.remove('on');
  after('again', 0.85, () => {
    [...sect('target').children].forEach((c) => (c.style.opacity = ''));
    restart();
  });
});
stage.addEventListener('click', () => {
  // a tap does not have to wait for the end of the opening
  if (steps.name !== 'launch' || !running.has('launch') || running.has('sweep')) return;
  stop('launch');
  steps.go('welcome');
});
const LABEL = { launch: 'Launch', welcome: 'Welcome', sex: 'Male or female', age: 'Age', height: 'Height', weight: 'Weight', goal: 'Goal', week: 'Normal week', food: 'Food', target: 'Target' };
$('#jump').innerHTML = NAMES.map((n) => `<button data-to="${n}">${LABEL[n]}</button>`).join('');
$('#jump').addEventListener('click', (e) => {
  const to = e.target.dataset?.to;
  if (!to || to === steps.name) return;
  for (const k of ['sweep', 'launch', 'dawn', 'again', 'rays', 'tour']) stop(k);
  glass.sweeping = false;
  me.sex ??= 'm';
  if (to === 'target') me.activity ??= 1.375;
  to === 'launch' ? restart() : steps.go(to);
});
addEventListener('step', (e) => $$('#jump button').forEach((b) => (b.dataset.to === e.detail ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'))));

const begin = (saved = {}) => {
  Object.assign(me, saved.me);
  if (scene.ok) {
    castFigures();
    print();
    scene.onSize = print;
  }
  steps.go(saved.step && saved.step !== 'launch' ? saved.step : 'launch', true);
  startClock();
};
window.claude?.hot?.snapshot?.(() => ({ me, step: steps.name }));
Promise.all([document.fonts.load('80px "Rozha One"'), document.fonts.load('600 20px "Anek Latin"')]).finally(() =>
  window.claude?.hot?.ready ? window.claude.hot.ready(begin) : begin(window.claude?.hot?.data),
);
