'use strict';
/* global $, $$, clamp, lerp, smooth, fmt, still, everyFrame, onDraw, startClock, tween, after, Spring, buzz, lines, rise, Scrub, me, ACTIVITY, DIETS, healthyKg, kilo, rgb, mix3, Sharpness, rect, COMB, WAVE, PULL, make, esc, Digits, drag, show, undoLine, Scenes, day, past, gym, DAYS, MEALS, usual, like, read, count, portion, fromDish, sum, eaten, left, plan, add, change, remove, putBack, shrink, nextMeal, dishesFor, twoLines, dateOf, sayDate, live, now, lostSoFar, arrival, one, startWorkout, move, allSets, setDone, clock, pretend */
/* eslint-disable @typescript-eslint/no-unused-expressions -- short forms, as in the shared tools */
// Ink: what was eaten is ink, what is left is clear water. The ink lies in flat layers; combs, waves and drops
// marble it. To read it, it is pulled straight again, and every layer becomes a line of a list.

const stage = $('#stage'),
  water = new Ink($('#water')),
  nav = $('#nav'),
  plus = $('#plus'),
  back = $('#back');
let W = 390,
  H = 844,
  TOP = 22;
const probe = stage.appendChild(make('<i style="position:absolute;top:max(22px,env(safe-area-inset-top));height:1px;width:1px" aria-hidden="true"></i>'));

/* ---------- colours ---------- */
const look = (clear, ink, vein, room, bands, plusHex) => ({ clear, ink, vein, room, bands, plusHex });
const LOOK = {
  today: look('#DCE7F2', '#10204A', '#F8FAFF', '#C9D7E6', [['#FF6B4A', '#FFC36B'], ['#12337F', '#5C93E6'], ['#FFC36B', '#FF6B4A'], ['#F6A9C4', '#12337F'], ['#5C93E6', '#DCE7F2']], '#FF6B4A'),
  paper: look('#F6EFE4', '#14203F', '#FFF9EE', '#E9DFCD', [['#F7C557', '#F08A3C'], ['#1E3F9E', '#8FB5EE'], ['#EF5A3C', '#F7B7B0'], ['#F3B4BC', '#1E3F9E'], ['#2E7D5B', '#BFE3C8']], '#EF5A3C'),
  rose: look('#F3D9DC', '#3A0F2B', '#FFF4EE', '#E7C6CB', [['#D8344F', '#F79A6B'], ['#F7C66B', '#D8344F'], ['#2C5C5A', '#A9CFC1'], ['#F3A3B4', '#D8344F'], ['#F79A6B', '#F7C66B']], '#F7C66B'),
  sand: look('#EFE9DA', '#191919', '#F7F2E6', '#DED6C2', [['#E4572E', '#F2C14E'], ['#191919', '#B9B1A0'], ['#F2C14E', '#E4572E'], ['#2E6E8E', '#A9C7D3'], ['#B9B1A0', '#191919']], '#E4572E'),
  night: look('#16398C', '#F8FAFF', '#4C74C9', '#0F2A6B', [['#FF6B4A', '#FFC36B'], ['#FFC36B', '#FF6B4A'], ['#F6A9C4', '#12337F'], ['#8FC7F5', '#12337F'], ['#F6EFE4', '#12337F']], '#FF6B4A'),
};
/** Every dish has inks of its own, so that a swipe always brings a new sheet. */
const DISH_INKS = [
  [['#1E3F9E', '#8FB5EE'], ['#F7C557', '#F08A3C'], ['#EF5A3C', '#F7B7B0']],
  [['#D8344F', '#F79A6B'], ['#F4B8C8', '#D8344F'], ['#2E7D5B', '#BFE3C8']],
  [['#EFA23C', '#F8DFA8'], ['#5B3A8C', '#C3A9EA'], ['#F07C6A', '#FAD4B0']],
  [['#2E7D5B', '#BFE3C8'], ['#F7C557', '#F08A3C'], ['#17405C', '#8CC0DA']],
  [['#E4572E', '#F2C14E'], ['#2E6E8E', '#A9C7D3'], ['#F3B4BC', '#D8344F']],
  [['#7A2E5D', '#E7A5C6'], ['#F08A3C', '#F7D98A'], ['#2A6FA8', '#A9D3F0']],
];
const light = (hex) => {
  const [r, g, b] = rgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const DARK = '#10204A',
  WHITE = '#FFFFFF';
/** The colour of words on an ink: the one that is easier to read. */
const words = (hex) => {
  const l = light(hex) + 0.05;
  return l / (light(DARK) + 0.05) > 1.05 / l ? DARK : WHITE;
};
let worn = LOOK.today;
function wear(name) {
  worn = LOOK[name];
  water.clear = rgb(worn.clear);
  water.vein = rgb(worn.vein);
  stage.style.setProperty('--clear', worn.clear);
  stage.style.setProperty('--ink', worn.ink);
  document.body.style.setProperty('--room', worn.room);
  document.body.style.setProperty('--ink', name === 'night' ? '#F8FAFF' : worn.ink);
}

/* ---------- the water ---------- */
const sea = {
  level: new Spring(1000, 0.95, 0.86), // where the ink begins on the screen
  marble: new Spring(1, 0.85, 0.8), // 1 marbled, 0 pulled straight
  veins: new Spring(1, 1.3, 1),
  dome: new Spring(0, 1.15, 0.95), // the clear hill with the sections on it
  lines: new Spring(0, 1.4, 1),
  curve: new Spring(0, 1.0, 0.9),
  wild: new Spring(0, 0.9, 0.8), // how much of the ink below `calm` is stirred, when only that part is
  mark: new Spring(0, 1.7, 0.8), // the small drop over the section one is in
  markR: new Spring(0, 1.7, 0.7),
};
/** How each world is marbled, in the order it was done: a comb down, one across, a wave. */
const STIRRED = {
  today: [[COMB, 1, 0, 0, 74, 64, 7, 1], [COMB, 0, 1, 10, 40, 58, 6, 1], [WAVE, 1, 0, 0, 22, 0.016]],
  paper: [[COMB, 1, 0, 0, 56, 46, 9, 1], [COMB, 0, 1, 0, 30, 36, 7, 1], [WAVE, 1, 0, 0, 16, 0.013]],
  rose: [[COMB, 1, 0, 0, 60, 30, 6, 0], [WAVE, 0, 1, 0, 40, 0.011], [COMB, 1, 0, 12, -50, 52, 9, 0]],
  sand: [[WAVE, 1, 0, 0, 46, 0.03], [WAVE, 0, 1, 0, 38, 0.02], [COMB, 0.7, 0.714, 0, 34, 60, 8, 1]],
  night: [[COMB, 1, 0, 0, 74, 64, 7, 1], [COMB, 0, 1, 10, 40, 58, 6, 1]],
};
const DOME = 430,
  HILL = 100;
const hill = () => ({ x: W / 2, y: H + DOME - HILL, r: DOME * clamp(sea.dome.v, 0, 1.2) });
/** From a place on the screen to the place in the water it was before the hill pushed it, and the other way round. */
const before = (x, y) => {
  const { x: a, y: b, r } = hill(),
    [dx, dy] = [x - a, y - b],
    k = Math.sqrt(Math.max(0, 1 - (r * r) / (dx * dx + dy * dy)));
  return [a + dx * k, b + dy * k];
};
const afterHill = (x, y) => {
  const { x: a, y: b, r } = hill(),
    [dx, dy] = [x - a, y - b],
    k = Math.sqrt(1 + (r * r) / (dx * dx + dy * dy));
  return [a + dx * k, b + dy * k];
};

/* ---------- drops ----------
 * `at()` says where a drop is seen: every newer one pushed it a little. */
let drops = []; // the newest first
class Drop {
  constructor(x, y, hex, r = 0, hz = 1.5) {
    Object.assign(this, { x: new Spring(x, 1.2, 0.8), y: new Spring(y, 1.2, 0.8), r: new Spring(0, hz, 0.6), c: rgb(hex), to: rgb(hex) });
    this.r.to = r;
  }
  at() {
    let p = [this.x.v, this.y.v];
    for (let i = drops.indexOf(this) - 1; i >= 0; i--) {
      const d = drops[i],
        [dx, dy] = [p[0] - d.x.v, p[1] - d.y.v],
        k = Math.sqrt(1 + (Math.max(0, d.r.v) ** 2) / Math.max(1, dx * dx + dy * dy));
      p = [d.x.v + dx * k, d.y.v + dy * k];
    }
    return p;
  }
  step(dt) {
    for (const s of [this.x, this.y, this.r]) s.step(dt);
    this.c = mix3(this.c, this.to, 1 - Math.exp(-dt * 9));
    if (!this.el) return;
    const [x, y] = this.at(),
      r = Math.max(0, this.r.v);
    this.el.style.width = this.el.style.height = `${(2 * r).toFixed(1)}px`;
    this.el.style.transform = `translate3d(${(x - r).toFixed(1)}px,${(y - r).toFixed(1)}px,0)`;
    this.el.style.opacity = smooth(this.shows ?? 20, (this.shows ?? 20) + 14, r).toFixed(2);
  }
}
const the = {
  plus: new Drop(0, 0, '#FF6B4A', 0, 1.7),
  bloom: null, // the drop of the next colour, while it grows over everything
};
the.plus.y.hz = the.plus.x.hz = 2;

/* ---------- layers ----------
 * Each has a height and a colour. While the ink is straight, its name and number lie on it. */
const layers = [[], []];
const rows = $('#rows');
function pour(items, k = 0, quick) {
  const old = layers[k];
  const out = items.map((it) => {
    const l = old.find((o) => o.id === it.id) || { id: it.id, h: new Spring(0, 1.25, 0.84) };
    l.h.to = it.h;
    if (quick) l.h.jump(it.h);
    Object.assign(l, { main: rgb(it.hex[0]), mix: rgb(it.hex[1]), hex: it.hex[0], gone: false });
    if (it.row) {
      if (!l.el) rows.append((l.el = make('<div class="row"></div>')));
      if (l.html !== it.row) l.el.innerHTML = l.html = it.row;
      l.el.style.color = words(l.hex);
    }
    return l;
  });
  old.forEach((o, i) => {
    if (out.includes(o)) return;
    o.gone = true;
    o.h.to = 0;
    if (quick) return void o.el?.remove();
    out.splice(i ? out.indexOf(old[i - 1]) + 1 : 0, 0, o);
  });
  layers[k] = out;
}
function empty() {
  for (const l of layers.flat()) l.el?.remove();
  layers[0] = [];
  layers[1] = [];
  drops = [];
  olds = [];
  Object.assign(water, { flip: 0, split: 1e4 });
  sea.level.jump(H + 90);
  sea.curve.jump(0);
  sea.lines.jump(0);
  sea.wild.jump(0);
  sea.marble.jump(1);
  sea.veins.jump(1);
  calm = null;
}
let olds = [], // drops that were there before the comb
  calm = null, // { from, over }: only what lies below is stirred
  pull = null, // the comb of a set: { y, amp }
  straightRows = 1; // rows are seen when the ink is straight

/* ---------- each picture ---------- */
let W0 = 0,
  H0 = 0;
const sharp = new Sharpness([1, 1.5, 2, 2.5, 3].filter((v, i) => !i || v <= devicePixelRatio + 0.01), 0, (px) => water.size(W, H, px));
sharp.i = Math.max(0, sharp.levels.length - (sharp.levels.length > 3 ? 2 : 1));
function measure() {
  W = stage.offsetWidth;
  H = stage.offsetHeight;
  TOP = probe.offsetTop;
  if (W === W0 && H === H0) return;
  W0 = W;
  H0 = H;
  water.size(W, H, sharp.scale);
  the.plus.x.jump(W / 2);
  the.plus.y.jump(H - 80);
  scenes.now?.size?.();
}
let frameDt = 0;
everyFrame((t, dt) => {
  frameDt += dt;
  for (const s of Object.values(sea)) s.step(dt);
  for (const l of layers.flat()) l.h.step(dt);
  layers.forEach((set, k) => {
    layers[k] = set.filter((l) => {
      if (!l.gone || l.h.v > 0.5) return true;
      l.el?.remove();
    });
  });
  for (const d of [the.plus, ...drops]) d.step(dt);
  scenes.now?.tick?.(dt, t);
});
onDraw((t) => {
  const m = clamp(sea.marble.v, 0, 1.3),
    c = hill(),
    name = scenes.now?.look || 'today',
    slide = still.matches ? 0 : t;
  // layers, from the edge on: down from it, or up when the ink hangs from the top
  const foot = H - HILL * clamp(sea.dome.v, 0, 1),
    way = water.flip ? -1 : 1;
  layers.forEach((set, k) => {
    let y = sea.level.v;
    const y0 = before(W / 2, y)[1];
    water.sets[k] = set.map((l) => {
      const at = before(W / 2, clamp(y, -200, foot + 60))[1],
        from = y;
      y += Math.max(0, l.h.v) * way;
      if (l.el) {
        const o = clamp(1 - m * 3, 0, 1) * straightRows * smooth(20, 40, l.h.v);
        l.el.style.opacity = o.toFixed(2);
        l.el.style.visibility = o < 0.02 ? 'hidden' : '';
        l.el.style.pointerEvents = o > 0.6 ? 'auto' : 'none';
        l.el.style.height = `${Math.max(0, l.h.v).toFixed(1)}px`;
        l.el.style.transform = `translate3d(0,${(water.flip ? y : from).toFixed(1)}px,0)`;
      }
      return { y: water.flip ? 2 * y0 - at : at, main: l.main, mix: l.mix };
    });
  });
  water.detail = clamp(sea.veins.v, 0, 1);
  water.lines = 1.6 * clamp(sea.lines.v, 0, 1);
  water.period = sea.lines.v > 0.01 ? 24 : 46;
  water.curve = clamp(sea.curve.v, 0, 1.2);
  water.float = 0.4 + 0.9 * m;
  const combs = STIRRED[name].map(([kind, nx, ny, at, amp, gap, s, both]) => [kind, nx, ny, at + slide * (nx > 0.5 ? 3.2 : 1.6), amp * m, gap, s, both]).reverse();
  if (calm && sea.wild.v > 0.01) {
    water.pull = [before(W / 2, calm.from)[1], -calm.over * (sea.dome.v > 0.5 ? 1.5 : 1)];
    combs.unshift([PULL, 1, 0, slide * 2, 46 * sea.wild.v, 58, 7, 1]);
  }
  if (pull) {
    water.pull = [pull.y, 34];
    combs.unshift([PULL, 1, 0, 0, pull.amp, W / 9, 9, 0]);
  }
  water.combs = combs;
  water.old = olds;
  const flat = (d) => ({ x: d.x.v, y: d.y.v, r: Math.max(0, d.r.v), c: d.c });
  water.drops = [flat(the.plus), ...(the.bloom?.top ? [the.bloom] : []), { x: sea.mark.v, y: H - 45, r: Math.max(0, sea.markR.v), c: rgb(worn.plusHex) }, ...drops.map(flat), { ...c, c: the.bloom ? mix3(water.clear, the.bloom.c, the.bloom.part) : water.clear }, ...(the.bloom && !the.bloom.top ? [the.bloom] : [])];
  scenes.now?.draw?.(t);
  water.draw(t, frameDt);
  frameDt = 0;
});

/* ---------- from one screen to the next ----------
 * A drop of the next colour falls where it was tapped and pushes the old picture off the edges. */
let touched = [195, 700];
addEventListener(
  'pointerdown',
  (e) => {
    const b = rect(stage);
    touched = [e.clientX / shrink - b.left, e.clientY / shrink - b.top];
  },
  true,
);
const APP = ['today', 'meals', 'train', 'progress'];
function turn(was, name, opt, enter) {
  const to = all[name],
    old = was && scenes.el(was),
    begin = () => {
      empty();
      wear(to.look);
      straightRows = 1;
      enter();
      const el = scenes.el(name);
      el.style.opacity = '';
      if (old) old.style.opacity = '';
    };
  // the hill, the words on it, and the +
  const inApp = APP.includes(name);
  sea.dome.to = inApp || name === 'add' ? 1 : 0;
  show(nav, inApp || name === 'add', { y: 30 });
  nav.classList.toggle('only', name === 'add');
  the.plus.r.to = inApp ? 38 : name === 'add' ? 34 : 0;
  the.plus.to = rgb(LOOK[to.look].plusHex);
  if (inApp) {
    const word = $(`#nav [data-go="${name}"]`);
    sea.mark.to = word.offsetLeft + word.offsetWidth / 2 + nav.offsetLeft;
    if (sea.markR.v < 0.5) sea.mark.jump(sea.mark.to);
  }
  sea.markR.to = inApp ? 5 : 0;
  show(back, !!to.back, { y: 0 });
  if (!was || still.matches || opt.jump) {
    the.bloom = null;
    stop('bloom');
    if (opt.jump) sea.dome.v = sea.dome.to;
    return begin();
  }
  const [x, y] = opt.from || touched,
    r0 = opt.r || 0,
    far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 60;
  the.bloom = { x, y, r: r0, c: rgb(LOOK[to.look].clear), part: 0 };
  for (const d of drops) r0 && Math.hypot(d.x.v - x, d.y.v - y) < 4 ? d.r.jump(0) : Object.assign(d.r, { to: 0, hz: 3, damp: 1 });
  tween('words', 0.16, (k) => {
    old.style.opacity = 1 - k;
    straightRows = 1 - k;
  });
  tween(
    'bloom',
    opt.slow || 0.52,
    (k) => {
      if (!the.bloom) return;
      the.bloom.r = lerp(r0, far, k);
      the.bloom.part = smooth(0.2, 0.7, k);
      if (k > 0.45) stage.style.setProperty('--ink', LOOK[to.look].ink);
    },
    {
      curve: (k) => k * k * (3 - 2 * k),
      end: () => {
        the.bloom = null;
        begin();
      },
    },
  );
}

/* ---------- the screens ---------- */
const all = {};
const scenes = new Scenes(all, turn);
/** Words come up one after the other. */
const arrive = (el, sel, delay = 0.1) => {
  const parts = $$(sel, el).filter((p) => !p.hidden);
  for (const p of parts) {
    p.style.opacity = 0;
  }
  parts.forEach((p, i) => {
    if (still.matches) return void (p.style.opacity = '');
    tween(p, 0.6, (k) => {
      p.style.opacity = k === 1 ? '' : k.toFixed(3);
      p.style.translate = k === 1 ? '' : `0 ${((1 - k) * 22).toFixed(1)}px`;
    }, { delay: delay + i * 0.07 });
  });
};
const bands = (hs, name = scenes.now.look) => hs.map((h, i) => ({ id: i, h, hex: LOOK[name].bands[i % 5] }));

/* opening: drops fall into still water, a comb goes through, and a clear drop opens with the name in it */
all.launch = {
  look: 'today',
  enter() {
    const b = LOOK.today.bands,
      fall = [[0.26, 0.3, 0.36, 0], [0.8, 0.2, 0.3, 1], [0.7, 0.6, 0.42, 2], [0.16, 0.7, 0.34, 3], [0.88, 0.9, 0.38, 1], [0.36, 0.94, 0.33, 0], [0.5, 0.45, 0.2, 4], [0.3, 0.12, 0.22, 2], [0.95, 0.4, 0.2, 0]];
    sea.marble.jump(0);
    olds = fall.map(([x, y, r, i]) => ({ x: x * W, y: y * H, r: 0, c: rgb(b[i][0]), R: r * W })).reverse();
    [...olds].reverse().forEach((d, i) => tween(d, 0.62, (k) => (d.r = d.R * k), { delay: 0.12 + i * 0.12 }));
    after('comb', 1.15, () => ((sea.marble.hz = 0.55), (sea.marble.to = 1.15)));
    const name = new Drop(W / 2, H / 2, LOOK.today.clear, 0, 0.95);
    drops = [name];
    const words = $('.name', scenes.el());
    lines(words);
    rise(words._lines, { delay: 2.05, gap: 0.09, dur: 0.75 });
    after('open', 1.75, () => (name.r.to = Math.min(W * 0.46, H * 0.3)));
    after('on', 3.6, () => scenes.go('welcome', { from: [W / 2, H / 2], r: name.r.v, slow: 0.7 }));
    this.name = name;
  },
  leave() {
    for (const k of ['comb', 'open', 'on']) stop(k);
    sea.marble.hz = 0.85;
  },
  tap: () => scenes.go('welcome', { from: [W / 2, H / 2], r: all.launch.name.r.v }),
};

all.welcome = {
  look: 'today',
  enter() {
    this.size();
    arrive(scenes.el(), '.mark,.t1,.t2,.foot', 0.15);
  },
  size() {
    pour(bands([H * 0.11, H * 0.17, H * 0.11, H * 0.4]));
    sea.level.to = H * 0.5;
  },
};

/* you: two drops, then the age in the one that was tapped */
const blotFor = (d, el) => {
  d.el = el;
  el.style.color = words2(d);
  return d;
};
const words2 = (d) => d.word || '#FFFFFF';
all.you = {
  look: 'paper',
  enter() {
    const el = scenes.el();
    this.pick = [
      ['m', '#1E3F9E'],
      ['f', '#EF5A3C'],
    ].map(([sex, hex], i) => {
      const d = new Drop([0.35, 0.65][i] * W, [0.5, 0.77][i] * H, hex, 0, 1.2);
      d.word = words(hex);
      d.sex = sex;
      return blotFor(d, $(`[data-sex="${sex}"]`, el));
    });
    drops = [...this.pick];
    sea.marble.jump(0);
    sea.lines.to = 1;
    this.chosen(null);
    this.pick.forEach((d, i) => after(d, 0.05 + i * 0.12, () => (d.r.to = Math.min(W * 0.32, H * 0.17))));
    arrive(el, '.q', 0.1);
  },
  chosen(sex) {
    const el = scenes.el(),
      on = !!sex,
      q = $('.q', el);
    this.on = on;
    show($('.age', el), on, { delay: on ? 0.25 : 0 });
    show($('.go', el), on, { delay: on ? 0.35 : 0 });
    for (const b of $$('.blot', el)) {
      b.firstChild.nodeValue = b.dataset.sex === 'm' ? 'Male' : 'Female';
      b.style.visibility = on ? 'hidden' : '';
    }
    if (on || this.asked) {
      q.innerHTML = on ? 'How old<br />are you?' : 'Are you male<br />or female?';
      q._lines = null;
      arrive(el, '.q', 0.05);
    }
    this.asked = on;
    if (!on) return;
    me.sex = sex;
    const [a, b] = this.pick[0].sex === sex ? this.pick : [...this.pick].reverse();
    a.x.to = W / 2;
    a.y.to = H * 0.54;
    a.r.to = Math.min(W * 0.43, H * 0.225);
    b.r.to = 0;
    const box = $('.age', el).style;
    box.top = `${H * 0.54 - 120}px`;
    box.height = '240px';
    box.color = a.word;
    age.set(me.age);
  },
  back: () => (all.you.on ? (all.you.pick.forEach((d, i) => ((d.x.to = [0.35, 0.65][i] * W), (d.y.to = [0.5, 0.77][i] * H), (d.r.to = Math.min(W * 0.32, H * 0.17)))), all.you.chosen(null)) : scenes.back()),
  tick: (dt) => age.tick(dt),
};
$('[data-step="you"]').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sex]');
  if (b) (buzz(10), all.you.chosen(b.dataset.sex));
});
const nudge = (d) => {
  d.r.vel += 60;
};
const roll = (sel, opt) => new Digits($(sel), { dur: 0.34, gap: 0.02, ...opt });
const nums = { age: roll('#age'), cm: roll('#cm'), kg: roll('#kg'), to: roll('#to'), pace: roll('#pace') };
const age = new Scrub($('.age'), {
  min: 18, max: 90, step: 1, value: me.age, px: 11, label: 'Age', text: (v) => `${v} years`,
  onInput: (v, first) => {
    me.age = v;
    nums.age.set(v, first);
    if (!first) nudge(all.you.pick[me.sex === 'm' ? 0 : 1]);
  },
});

/* two numbers with a seam of ink between them: more above pushes it down, more below lifts it */
const half = (name, up, down) => ({
  look: name,
  back: true,
  enter() {
    const el = scenes.el();
    this.size();
    sea.veins.jump(0);
    for (const s of [up, down]) s.shown = null;
    this.fresh?.();
    arrive(el, '.q,.half,.when,.foot', 0.12);
  },
  size() {
    const b = LOOK[name].bands;
    pour([{ id: 0, h: 15, hex: b[1] }, { id: 1, h: 13, hex: b[2] }, { id: 2, h: 12, hex: b[4] }, { id: 3, h: H, hex: b[0] }]);
    this.seam();
    const el = scenes.el(),
      [a, z] = $$('.half', el),
      mid = this.mid();
    Object.assign(a.style, { top: `${TOP + 128}px`, height: `${mid - TOP - 160}px` });
    Object.assign(z.style, { top: `${mid + 34}px`, height: `${H - mid - 34 - 92 - (this.foot || 0)}px`, color: words(b[0][0]) });
  },
  mid: () => H * 0.505,
  seam() {
    sea.level.to = this.mid() + 26 * ((down.max - down.value) / (down.max - down.min) - 0.5) + 26 * ((up.value - up.min) / (up.max - up.min) - 0.5);
  },
  tick(dt) {
    up.tick(dt);
    down.tick(dt);
  },
});
const halves = (sel, i) => $$(`[data-step="${sel}"] .half`)[i];
const cm = new Scrub(halves('body', 0), { min: 140, max: 210, step: 1, value: me.heightCm, px: 8, label: 'Height in centimetres', text: (v) => `${v} centimetres`, onInput: (v, first) => ((me.heightCm = v), nums.cm.set(v, first), all.body.seam()) });
const kg = new Scrub(halves('body', 1), { min: 40, max: 180, step: 0.5, value: me.kg, px: 7, label: 'Weight in kilograms', text: (v) => `${kilo(v)} kilograms`, onInput: (v, first) => ((me.kg = v), nums.kg.set(kilo(v), first), all.body.seam()) });
all.body = half('rose', cm, kg);
const aim = new Scrub(halves('goal', 0), { min: 40, max: 100, step: 0.5, value: me.goalKg, px: 9, label: 'Goal weight in kilograms', text: (v) => `${kilo(v)} kilograms`, onInput: (v, first) => ((me.goalKg = v), nums.to.set(kilo(v), first), all.goal.say(), all.goal.seam()) });
const speed = new Scrub(halves('goal', 1), { min: 0.25, max: 1, step: 0.25, value: me.pace, px: 34, label: 'Kilograms a week', text: (v) => `${v} kilograms a week`, onInput: (v, first) => ((me.pace = v), nums.pace.set(v.toFixed(2).replace(/0$/, ''), first), all.goal.say(), all.goal.seam()) });
all.goal = half('sand', aim, speed);
Object.assign(all.goal, {
  foot: 26,
  fresh() {
    const least = Math.min(healthyKg(me.heightCm), me.kg);
    aim.range(least, me.kg);
    if (me.goalKg >= me.kg || me.goalKg < least) aim.set(Math.max(least, Math.round(me.kg * 0.9 * 2) / 2));
  },
  say() {
    const t = arrival(me.kg, me.pace);
    $('#when').textContent = t ? `That’s around ${sayDate(t)}` : 'That keeps your weight';
    $('#when').style.color = words(LOOK.sand.bands[0][0]);
  },
});

/* how you move: four layers, calm at the top and wilder further down */
const MOVE_INKS = [['#5C93E6', '#DCE7F2'], ['#F6A9C4', '#12337F'], ['#FFC36B', '#FF6B4A'], ['#FF6B4A', '#FFC36B']];
all.moves = {
  look: 'today',
  back: true,
  enter() {
    this.at = null;
    show($('.q', scenes.el()), true, { dur: 0 });
    sea.marble.jump(0);
    sea.veins.jump(0);
    this.size();
    sea.wild.to = 0.95;
    arrive(scenes.el(), '.q', 0.1);
  },
  size() {
    const top = TOP + 176,
      h = (H - top) / 4;
    sea.level.to = top;
    calm = { from: top + h * 2.4, over: h * 1.7 };
    pour(ACTIVITY.map((a, i) => ({ id: i, h: h + (i === 3 ? 60 : 0), hex: MOVE_INKS[i], row: `<button type="button" class="line" data-move="${i}"${i === 3 ? ' style="padding-bottom:60px"' : ''}><span>${['Mostly sitting', 'On my feet, or<br />1 or 2 workouts', '3 to 5 workouts', '6 or 7 workouts'][i]}</span></button>` })));
  },
  pick(i) {
    if (this.at !== null) return;
    this.at = i;
    me.activity = ACTIVITY[i].v;
    buzz(10);
    // the chosen layer takes the whole water, as wild as that week is
    layers[0].forEach((l, j) => (l.h.to = j === i ? H * 1.3 : 0));
    sea.level.to = -80;
    sea.veins.to = 1;
    sea.wild.to = 0;
    straightRows = 0;
    show($('.q', scenes.el()), false);
    sea.marble.to = [0.12, 0.4, 0.8, 1.2][i];
    after('picked', 0.85, () => scenes.next());
  },
};
rows.addEventListener('click', (e) => {
  const m = e.target.closest('[data-move]');
  if (m) all.moves.pick(+m.dataset.move);
});

/* what you eat: four drops */
const EATING = [['veg', '#7FCB8A', 0.3, 0.4], ['egg', '#FFC36B', 0.71, 0.5], ['nonveg', '#FF6B4A', 0.31, 0.65], ['jain', '#F6EFE4', 0.7, 0.8]];
{
  const el = $('[data-step="food"]');
  DIETS.forEach((d) => el.append(make(`<button type="button" class="blot" data-diet="${d.v}">${d.label.replace(' + ', ' +<br />')}</button>`)));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-diet]');
    if (b) all.food.pick(b.dataset.diet);
  });
}
all.food = {
  look: 'night',
  back: true,
  enter() {
    const el = scenes.el();
    this.done = false;
    sea.marble.jump(0);
    sea.lines.to = 1;
    drops = EATING.map(([v, hex, x, y], i) => {
      const d = new Drop(x * W, y * H, hex, 0, 1.25);
      d.word = DARK;
      d.v = v;
      after(d, 0.05 + i * 0.09, () => (d.r.to = Math.min(W * 0.225, H * 0.115)));
      return blotFor(d, $(`[data-diet="${v}"]`, el));
    });
    arrive(el, '.q', 0.1);
  },
  pick(v) {
    if (this.done) return;
    this.done = true;
    me.diet = v;
    buzz(10);
    const d = drops.find((x) => x.v === v);
    d.r.to *= 1.35;
    after('picked', 0.3, () => scenes.go('target', { from: d.at(), slow: 0.6 }));
  },
};

/* the target: a number and what it is made of */
const digits = { aim: new Digits($('#aim')), left: new Digits($('#left')), clock: new Digits($('#restclock'), { dur: 0.25 }), p: new Digits($('#pbig')) };
all.target = {
  look: 'today',
  back: true,
  enter() {
    const t = plan();
    digits.aim.text = '';
    digits.aim.set('0,000');
    after('aim', 0.15, () => digits.aim.set(fmt(t.kcal)));
    $('#aimline').textContent = me.pace && t.pace > 0.04 ? `${kilo(me.kg)} to ${kilo(me.goalKg)} kg by ${sayDate(arrival(me.kg), { day: 'numeric', month: 'long' })}` : `Keeps you at ${kilo(me.kg)} kg`;
    sea.veins.jump(0);
    this.size();
    after('straight', 0.35, () => (sea.marble.to = 0));
    arrive(scenes.el(), '.over,.t2,.foot', 0.2);
  },
  size() {
    const t = plan(),
      top = TOP + 150 + Math.min(W * 0.305, H * 0.17),
      room = H - top - 116,
      parts = [['Protein', t.protein, 4, 0], ['Carbs', t.carbs, 4, 2], ['Fat', t.fat, 9, 3]];
    sea.level.to = top;
    pour([...parts.map(([n, g, k, c]) => ({ id: n, h: room * (0.16 + 0.52 * ((g * k) / t.kcal)), hex: LOOK.today.bands[c], row: `<div class="line"><span>${n}</span><span>${g} g</span></div>` })), { id: 'rest', h: H, hex: LOOK.today.bands[4] }]);
  },
};

/* six weeks go by: the edge of the ink becomes the line of the weight */
all.later = {
  look: 'rose',
  enter() {
    pretend();
    live();
    this.size();
    this.day = -1;
    const lens = (this.lens = new Drop(40, H * 0.4, LOOK.rose.clear, 0, 1.6));
    lens.el = $('#lens2');
    lens.shows = 18;
    lens.r.to = 38;
    drops = [lens];
    this.k = 0;
    tween('days', still.matches ? 0.1 : 2.6, (k) => (this.k = k), { delay: 0.25, curve: (x) => x, end: () => after('on', 0.55, () => scenes.go('today', { from: lens.at(), r: lens.r.v })) });
    arrive(scenes.el(), 'span', 0.1);
    $('#leaf').textContent = sayDate(dateOf(0));
  },
  leave() {
    stop('days');
    stop('on');
  },
  size: () => chart.size(),
  tick() {
    const i = this.k * (DAYS - 1);
    chart.grow = this.k;
    const d = Math.round(i);
    if (d !== this.day) {
      this.day = d;
      $('#leaf').textContent = sayDate(dateOf(d));
    }
    const [x, y] = chart.spot(this.k);
    this.lens.x.jump(clamp(x, 50, W - 50));
    this.lens.y.jump(y);
    $('b', this.lens.el).textContent = one(past.trend[d]);
  },
};

/* today: how much ink there is says how much was eaten */
const FOOD_INKS = [...LOOK.today.bands, ['#2F9482', '#BFE3D4'], ['#C3A3EA', '#12337F']];
const inkOf = new Map(); // a food keeps its colour while it is on the page
const inkFor = (item) => {
  if (!inkOf.has(item.key)) inkOf.set(item.key, FOOD_INKS[inkOf.size % FOOD_INKS.length]);
  return inkOf.get(item.key);
};
all.today = {
  look: 'today',
  enter(was, opt) {
    pretend();
    this.open = false;
    this.sort = 'food';
    this.fresh = opt.fresh || [];
    const el = scenes.el();
    $('#date', el).textContent = sayDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' });
    this.bar(false, true);
    digits.left.text = '';
    // what was just added falls in from above, one after the other
    this.waiting = new Set(this.fresh.map((x) => x.key));
    this.fresh = [];
    this.fill();
    [...this.waiting].forEach((key, i) => after(`fall${key}`, 0.55 + i * 0.32, () => this.fall(key)));
    arrive(el, '.head > *', 0.12);
    this.see = blotFor(new Drop(W * 0.5, H - 180, LOOK.today.clear, 0, 1.2), $('#see'));
    this.see.el.style.color = '';
    this.see.shows = 34;
    drops = [this.see];
    after('see', 0.5, () => this.place());
  },
  leave() {
    show($('#undo'), false);
  },
  size() {
    this.fill();
  },
  items() {
    return day.items.filter((x) => !this.waiting?.has(x.key));
  },
  /** The page goes from the hill up to the words: that much is a full day. */
  roof: () => TOP + 150 + Math.min(W * 0.305, H * 0.17) + 44,
  fill() {
    const list = this.items(),
      full = plan().kcal,
      had = sum('kcal', list),
      room = H - HILL - this.roof();
    if (!this.open) {
      const h = room * clamp(had / full, 0, 1.06);
      sea.level.to = H - HILL - h;
      pour(list.map((x) => ({ id: x.key, h: (h * x.kcal) / Math.max(1, had), hex: inkFor(x) })).reverse());
    } else this.list();
    this.words(full - had);
    this.place();
  },
  words(rest) {
    digits.left.set(fmt(Math.abs(rest)));
    $('#leftline').textContent = rest < 0 ? 'calories over today' : 'calories left today';
    const p = Math.max(0, Math.round(plan().protein - sum('p', this.items())));
    $('#proteinline').textContent = p ? `${p} g of protein to go` : 'Enough protein for today';
  },
  /** The clear drop that opens the list lies in the middle of the ink. */
  place() {
    if (!this.see) return;
    const h = H - HILL - sea.level.to;
    this.see.r.to = this.open || !this.items().length ? 0 : clamp(h * 0.3, 44, 58);
    this.see.x.to = W * 0.5;
    this.see.y.to = H - HILL - Math.max(h * 0.52, 62);
  },
  fall(key) {
    const item = day.items.find((x) => x.key === key),
      r = 20 + Math.sqrt(item.kcal) * 1.9,
      d = new Drop(W * (0.3 + 0.4 * ((key * 0.37) % 1)), sea.level.v - 20, inkFor(item)[0], r, 1.5);
    drops.push(d);
    buzz(12);
    after(d, 0.5, () => {
      // it spreads into its layer: as much ink as the drop held
      d.r.damp = 1;
      d.r.to = 0;
      d.y.to = sea.level.v + 30;
      this.waiting.delete(key);
      this.fill();
      after(`${key}gone`, 1.2, () => (drops = drops.filter((x) => x !== d)));
    });
  },
  bar(on, quick) {
    const el = scenes.el();
    for (const p of $$('.head > *', el)) show(p, !on, { y: -14, dur: quick ? 0 : 0.4 });
    show($('#bar'), on, { delay: on ? 0.2 : 0 });
  },
  set(on) {
    if (on === this.open || (on && !this.items().length)) return;
    this.open = on;
    this.at = null;
    buzz(8);
    sea.dome.to = on ? 0 : 1;
    show(nav, !on, { y: 40, delay: on ? 0 : 0.2 });
    the.plus.r.to = on ? 0 : 38;
    sea.markR.to = on ? 0 : 5;
    sea.marble.to = on ? 0 : 1;
    sea.veins.to = on ? 0 : 1;
    this.bar(on);
    $('#bartitle').textContent = 'What you ate';
    this.sort = 'food';
    this.fill();
  },
  list() {
    const top = TOP + 126,
      room = H - top;
    sea.level.to = top;
    for (const b of $$('[data-sort]')) b.setAttribute('aria-selected', b.dataset.sort === this.sort);
    if (this.sort === 'macro') {
      const t = plan(),
        parts = [['Protein', 'p', t.protein, 4, 0], ['Carbs', 'c', t.carbs, 4, 2], ['Fat', 'f', t.fat, 9, 3]],
        had = parts.map(([, k, , e]) => sum(k, this.items()) * e),
        all3 = had.reduce((a, b) => a + b, 0) || 1;
      return pour([...parts.map(([n, k, want, , c], i) => ({ id: n, h: room * (0.17 + 0.42 * (had[i] / all3)), hex: LOOK.today.bands[c], row: `<div class="line"><span>${n}</span><span>${Math.round(sum(k, this.items()))} of ${want} g</span></div>` })), { id: 'under', h: H, hex: LOOK.today.bands[1] }]);
    }
    const list = this.items(),
      more = this.at ? 62 : 0,
      least = Math.min(56, (room - more - 20) / list.length),
      spare = Math.max(0, Math.min(room * 0.86, 96 * list.length) - more - least * list.length),
      had = sum('kcal', list);
    pour([...list.map((x) => ({ id: x.key, h: least + (spare * x.kcal) / had + (x.key === this.at ? more : 0), hex: inkFor(x), row: `<button type="button" class="line" data-row="${x.key}" aria-expanded="${x.key === this.at}"><span>${esc(x.name)}</span><span>${fmt(x.kcal)}</span></button>${x.key === this.at ? `<div class="more"><button type="button" data-amount="-1" aria-label="Less">–</button><output>${x.n === 0.5 ? '½' : x.n}</output><button type="button" data-amount="1" aria-label="More">+</button><button type="button" data-remove>Remove</button></div>` : ''}` })), { id: 'under', h: H, hex: ['#DCE7F2', '#DCE7F2'] }]);
  },
  tap(x, y) {
    if (!this.open && y > sea.level.v - 30 && y < H - HILL) this.set(true);
    else if (this.open && y > sea.level.v) this.set(false);
  },
};
$('#see').onclick = () => all.today.set(true);
$('#shut').onclick = () => all.today.set(false);
$('.sorts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sort]');
  if (!b) return;
  buzz(6);
  all.today.sort = b.dataset.sort;
  all.today.at = null;
  all.today.fill();
});
rows.addEventListener('click', (e) => {
  const T = all.today,
    item = () => day.items.find((x) => x.key === T.at),
    row = e.target.closest('[data-row]'),
    n = e.target.closest('[data-amount]');
  if (row) {
    T.at = T.at === +row.dataset.row ? null : +row.dataset.row;
    buzz(6);
    T.fill();
  } else if (n) {
    const x = item(),
      to = x.n + +n.dataset.amount * (x.n <= 1 && +n.dataset.amount < 0 ? 0.5 : x.n < 1 ? 0.5 : 1);
    if (to > 0 && to <= 12) (change(x, to), buzz(6), T.fill());
  } else if (e.target.closest('[data-remove]')) {
    const x = item();
    remove(x);
    T.at = null;
    buzz(10);
    T.fill();
    undoLine($('#undo'), `${x.name} removed`, () => (putBack(), T.fill()));
    if (!day.items.length) T.set(false);
  }
});

/* meals: one dish at a time, each on a sheet of its own inks */
all.meals = {
  look: 'paper',
  enter() {
    pretend();
    this.meal = nextMeal();
    this.list = dishesFor(this.meal);
    this.i = 0;
    this.open = false;
    this.go = null;
    this.split = new Spring(1e4, 1.15, 1);
    water.flip = 1;
    sea.level.jump(-60);
    this.box = $('#dish');
    this.box.replaceChildren();
    this.card = this.words(0);
    this.box.append(this.card);
    this.size();
    arrive(this.card, ':scope > *', 0.2);
    arrive(scenes.el(), '.acts > *', 0.4);
  },
  size() {
    this.edge = H * (H < 720 ? 0.4 : 0.455);
    sea.level.to = this.edge;
    this.box.style.top = `${this.edge + 44}px`;
    this.sheet(this.i, 0);
  },
  words(i) {
    const [name, [kcal, p]] = this.list[i],
      [a, b] = twoLines(name);
    return make(`<div><p class="when2">${MEALS[this.meal]}${kcal <= left() ? ', fits what’s left' : ', more than what’s left'}</p><h2>${esc(a)}</h2><p class="with">${esc(b || 'on its own')}</p><p class="nums">${kcal} calories, ${p} g protein</p></div>`);
  },
  sheet(i, k) {
    const [, , parts] = this.list[i],
      inks = DISH_INKS[i % DISH_INKS.length],
      g = parts.map(([, v]) => Math.sqrt(v)),
      all3 = g.reduce((a, b) => a + b, 0);
    pour([...parts.map(([n, v], j) => ({ id: `${i}:${j}`, h: (this.edge * 0.98 * g[j]) / all3, hex: inks[j % 3], row: k === 0 ? `<div class="line"><span>${esc(n[0].toUpperCase() + n.slice(1))}</span><span>${v} g</span></div>` : '' })), { id: `${i}:up`, h: 300, hex: inks[parts.length % 3] }], k, true);
  },
  /** Which dish is on the left of the cut and which on the right, while a finger moves it. */
  start(way) {
    const n = this.list.length;
    this.go = { way, to: (this.i + way + n) % n };
    this.next = this.words(this.go.to);
    this.box.append(this.next);
    if (way > 0) {
      this.sheet(this.go.to, 1);
      this.split.jump(W + 110);
    } else {
      this.sheet(this.go.to, 0);
      this.sheet(this.i, 1);
      this.split.jump(-110);
    }
  },
  move(dx, dy, x, y, far) {
    if (this.open) return;
    if (!this.go && far > 8 && Math.abs(dx) > Math.abs(dy)) this.start(dx < 0 ? 1 : -1);
    if (this.go && !this.go.end) this.split.jump(clamp(this.split.v + dx * 1.35, -130, W + 130));
    else if (!this.go) water.stir(x, y, dx, dy);
  },
  up(vx) {
    if (!this.go || this.go.end) return;
    const { way } = this.go,
      far = way > 0 ? 1 - (this.split.v + 110) / (W + 220) : (this.split.v + 110) / (W + 220);
    this.finish(far > 0.22 || (vx * -way > 300 && far > 0.05));
  },
  finish(yes) {
    const { way } = this.go;
    this.go.end = yes ? 1 : -1;
    this.split.to = (way > 0) === yes ? -130 : W + 130;
    if (yes) buzz(8);
  },
  turn(way) {
    if (this.go) return;
    this.shut();
    this.start(way);
    this.finish(true);
  },
  tick(dt) {
    if (!this.go) return;
    const s = this.split,
      { way, end, to } = this.go;
    s.step(dt);
    water.split = s.v;
    const k = clamp((s.v + 110) / (W + 220), 0, 1), // 1: all of it belongs to the left one
      put = (el, x) => {
        el.style.transform = `translate3d(${(x * W).toFixed(1)}px,0,0)`;
        el.style.opacity = clamp(1 - Math.abs(x) * 1.6, 0, 1).toFixed(2);
      };
    put(way > 0 ? this.card : this.next, k - 1);
    put(way > 0 ? this.next : this.card, k);
    if (!end || Math.abs(s.v - s.to) > 3) return;
    if (end > 0) {
      this.card.remove();
      this.card = this.next;
      this.i = to;
    } else this.next.remove();
    this.next = this.go = null;
    this.card.style.cssText = '';
    water.split = 1e4;
    for (const l of layers.flat()) l.el?.remove();
    layers[0] = [];
    layers[1] = [];
    this.sheet(this.i, 0);
  },
  shut() {
    this.open = false;
    sea.marble.to = 1;
    sea.veins.to = 1;
  },
  tap(x, y) {
    if (this.go) return;
    if (this.open) return this.shut();
    if (y > this.edge + 40) return;
    this.open = true;
    buzz(8);
    sea.marble.to = 0;
    sea.veins.to = 0;
  },
};
$('#other').onclick = () => all.meals.turn(1);
$('#eat').onclick = () => {
  const M = all.meals,
    item = fromDish(M.list[M.i], M.meal);
  add([item]);
  buzz(14);
  scenes.go('today', { fresh: [item] });
};

/* add: foods as drops. A coloured one is eaten, and it is as large as its calories. */
const blots = $('#blots'),
  box = $('#type');
all.add = {
  look: 'night',
  enter(was) {
    pretend();
    this.from = APP.includes(was) ? was : 'today';
    this.on = new Map(); // food → how many
    this.seen = [];
    this.last = null;
    box.value = '';
    sea.marble.jump(0);
    sea.lines.to = 1;
    this.less = new Drop(0, 0, '#F8FAFF', 0, 2.2);
    this.less.el = this.lessEl ??= blots.appendChild(make('<button type="button" class="less" aria-label="One less"></button>'));
    this.less.el.style.color = DARK;
    this.less.shows = 4;
    blots.replaceChildren(this.less.el);
    this.offer(usual(this.most()));
    this.count();
    arrive(scenes.el(), '.ask', 0.1);
  },
  leave() {
    plus.classList.remove('yes', 'x');
    box.blur();
  },
  size() {
    this.offer(this.seen.map((d) => d.food));
  },
  most: () => (H < 740 ? 9 : 12),
  /** As many foods as there is room for: those that were chosen stay, the rest gives way to what is being typed. */
  offer(foods) {
    const keep = this.seen.filter((d) => foods.includes(d.food)),
      gone = this.seen.filter((d) => !foods.includes(d.food));
    for (const d of gone) {
      d.r.to = 0;
      d.r.damp = 1;
      d.el.disabled = true;
      after(d, 0.5, () => {
        d.el.remove();
        drops = drops.filter((x) => x !== d);
      });
    }
    // rows that lie like fish scales
    const many = this.most(),
      top = TOP + 146,
      foot = H - 262,
      free = Array.from({ length: many }, (_, i) => {
        const row = Math.floor(i / 3),
          col = i % 3;
        return [W * (0.185 + 0.315 * col), top + ((foot - top) * (row + (col === 1 ? 0.5 : 0))) / (many / 3 - 0.5)];
      }),
      // whoever is there already stays where it is
      taken = new Set();
    for (const d of keep) {
      const i = d.spot ?? 0;
      taken.add(i);
      if (free[i]) ((d.home = free[i][0]), (d.y.to = free[i][1]));
    }
    foods.forEach((f) => {
      if (keep.some((d) => d.food === f)) return;
      let i = 0;
      while (taken.has(i)) i++;
      taken.add(i);
      const [x, y] = free[i] || [W / 2, H / 2],
        d = new Drop(x, y, '#2C55B4', 0, 1.45);
      Object.assign(d, { food: f, spot: i, shows: 12, home: x });
      d.el = make(`<button type="button" class="blot"><b></b><small></small></button>`);
      d.el.onclick = () => this.more(d);
      blots.append(d.el);
      keep.push(d);
      after(`in${f.id}`, 0.04 + i * 0.045, () => this.paint(d));
    });
    this.seen = keep;
    drops = [this.less, ...keep, ...gone.filter((d) => d.r.v > 1)];
    for (const d of keep) if (d.el.textContent) this.paint(d);
  },
  paint(d) {
    const n = this.on.get(d.food) || 0,
      i = [...this.on.keys()].indexOf(d.food),
      hex = n ? LOOK.night.bands[i % 5][0] : '#2C55B4',
      row = (H - 262 - TOP - 146) / (this.most() / 3 - 0.5),
      most = Math.min(W * 0.155, row * 0.54);
    d.to = rgb(hex);
    d.r.to = clamp((25 + Math.sqrt(d.food.kcal) * 1.55) * Math.sqrt(Math.max(1, n)), 36, most * (n > 1 ? 1.3 : n ? 1.1 : 1));
    d.el.style.color = n ? words(hex) : '#F8FAFF';
    $('b', d.el).innerHTML = esc(n > 1 ? count(d.food, n) : d.food.name).replace(' ', '<br />');
    $('small', d.el).textContent = fmt(d.food.kcal * (n || 1));
    d.el.setAttribute('aria-label', n ? `${count(d.food, n)}, ${Math.round(d.food.kcal * n)} calories. Add one more` : `${d.food.name}, ${d.food.kcal} calories`);
  },
  more(d, by = 1) {
    const n = clamp((this.on.get(d.food) || 0) + by, 0, 12);
    n ? this.on.set(d.food, n) : this.on.delete(d.food);
    buzz(8);
    this.last = n ? d : null;
    d.r.vel += 90;
    box.value = [...this.on].map(([f, k]) => (k === 1 ? f.name.toLowerCase() : count(f, k))).join(', ');
    box.scrollLeft = 1e4;
    for (const x of this.seen) this.paint(x);
    this.count();
  },
  typed() {
    const { found, rest } = read(box.value);
    this.on = new Map(found.map((x) => [x.food, x.n]));
    this.last = null;
    const want = [...found.map((x) => x.food), ...like(rest), ...this.seen.map((d) => d.food), ...usual(12)];
    this.offer([...new Set(want)].slice(0, this.most()));
    this.count();
  },
  count() {
    const kcal = [...this.on].reduce((a, [f, n]) => a + f.kcal * n, 0),
      any = this.on.size > 0,
      rest = left() - Math.round(kcal);
    $('#tally').textContent = any ? `${fmt(kcal)} calories, ${rest < 0 ? `${fmt(-rest)} over` : `leaves ${fmt(rest)}`}` : 'Tap what you had, or type it';
    plus.classList.toggle('yes', any);
    plus.classList.toggle('x', !any);
    plus.setAttribute('aria-label', any ? 'Add these' : 'Close');
    $('b', plus).textContent = 'Add';
    the.plus.r.to = any ? 52 : 34;
    the.plus.to = rgb(any ? '#FF6B4A' : '#F8FAFF');
    this.less.r.to = this.last ? 21 : 0;
  },
  tick(dt) {
    // the drops push each other: whoever is pushed over the edge of the screen comes back in
    for (const d of this.seen) {
      const x = d.at()[0],
        r = d.r.v + 7;
      d.off = (d.off || 0) * (1 - dt) - (Math.max(0, x + r - W) - Math.max(0, r - x)) * Math.min(1, dt * 7);
      d.x.to = d.home + d.off;
    }
    if (!this.last) return;
    const d = this.last,
      a = -0.72;
    this.less.x.jump(d.x.v + Math.cos(a) * d.r.v);
    this.less.y.jump(d.y.v + Math.sin(a) * d.r.v);
  },
  done() {
    if (!this.on.size) return scenes.go(this.from);
    const meal = nextMeal(),
      items = [...this.on].map(([f, n]) => portion(f, n, meal));
    add(items);
    buzz(14);
    scenes.go('today', { fresh: items, from: [W / 2, H - 80], r: 52 });
  },
  back: () => scenes.go(all.add.from),
};
box.addEventListener('input', () => all.add.typed());
box.addEventListener('keydown', (e) => e.key === 'Enter' && (box.blur(), all.add.on.size && all.add.done()));
all.add.lessEl = null;
blots.addEventListener('click', (e) => e.target.closest('.less') && all.add.last && all.add.more(all.add.last, -1));

/* train: a stripe for every repetition. Pull the comb through them and the set is done. */
const REST_SPEED = 8; // the pause runs faster here, so that one can see it
const scr = {
  kg: new Scrub($('#wkg'), { min: 0, max: 250, step: 2.5, value: 60, px: 13, label: 'Weight in kilograms', text: (v) => `${v} kilograms`, onInput: (v, first) => ((move().kg = v), num.kg.set(v, first)) }),
  reps: new Scrub($('#wreps'), { min: 1, max: 30, step: 1, value: 8, px: 15, label: 'Repetitions', text: (v) => `${v} repetitions`, onInput: (v, first) => ((move().reps = v), num.reps.set(v, first), first || all.train.stripes()) }),
};
const num = { kg: roll('#wkg'), reps: roll('#wreps') };
const TRAIN_INKS = [0, 3, 2, 4].map((i) => LOOK.sand.bands[i]);
const comb = $('#comb');
all.train = {
  look: 'sand',
  enter() {
    pretend();
    if (gym.over) startWorkout();
    this.state = null;
    this.comb = new Spring(-90, 1.5, 0.95);
    pull = null;
    this.set(gym.done ? 'set' : 'plan', true);
  },
  leave() {
    pull = null;
    stop('rest');
  },
  /** Below the numbers: there the stripes begin, and the comb waits. */
  under: () => TOP + 72 + Math.min(W * 0.096, H * 0.05) + Math.min(W * 0.25, H * 0.13),
  size() {
    this.top = this.under();
    if (this.state) this.set(this.state, true);
  },
  set(state) {
    const el = scenes.el(),
      first = state !== this.state;
    this.state = state;
    this.top ??= this.under();
    const busy = state === 'set' || state === 'rest';
    for (const [k, s] of [['plan', '.plan'], ['set', '.set'], ['rest', '.rest'], ['end', '.end']]) $(s, el).hidden = k !== state;
    if (first) arrive($(`.${state}`, el), ':scope > *', 0.12);
    sea.dome.to = busy ? 0 : 1;
    show(nav, !busy, { y: 40 });
    the.plus.r.to = busy ? 0 : 38;
    sea.markR.to = busy ? 0 : 5;
    show($('#leave'), busy, { y: 0 });
    show($('#begin'), !busy, { delay: 0.2 });
    comb.hidden = !busy;
    sea.veins.to = state === 'end' ? 1 : 0;
    sea.marble.to = state === 'end' ? 1.1 : 0;
    if (state === 'plan') {
      const moves = gym.moves,
        top = TOP + 100 + Math.min(W * 0.2, H * 0.11),
        h = clamp((H - 200 - top) / 4, 52, 92);
      sea.marble.jump(0);
      sea.veins.jump(0);
      sea.level.to = top;
      calm = { from: top + h * 4 + 26, over: 34 };
      sea.wild.to = 1;
      $('#wname').textContent = 'Legs';
      $('#wline').textContent = `${moves.length} exercises, about 40 minutes`;
      $('#begin').textContent = 'Start';
      pour(moves.map((m, i) => ({ id: m.name, h: h + (i === 3 ? 240 : 0), hex: TRAIN_INKS[i], row: `<div class="line"${i === 3 ? ' style="margin-bottom:240px"' : ''}><span>${m.name}</span><span>${m.sets} sets</span></div>` })));
      $('#begin').style.color = '';
    } else if (state === 'set') {
      const m = move();
      calm = null;
      sea.wild.to = 0;
      $('#setline').textContent = `Set ${gym.set + 1} of ${m.sets}`;
      $('#mname').textContent = m.name;
      $('#wkg').dataset.unit = 'kg';
      $('#wreps').dataset.unit = 'reps';
      scr.kg.set(m.kg);
      scr.reps.set(m.reps);
      this.stripes();
      if (this.comb.v < -80) this.comb.jump(-80);
      this.comb.to = this.top;
      $('span', comb).textContent = gym.done ? 'Pull down when done' : 'Pull down when you’re done';
      comb.setAttribute('aria-label', 'Set done');
    } else if (state === 'rest') {
      $('#restline').textContent = this.after === 'move' ? `Rest, then ${move().name.toLowerCase()}` : `Rest, then set ${gym.set + 1} of ${move().sets}`;
      $('span', comb).textContent = 'Skip rest';
      comb.setAttribute('aria-label', 'Skip rest');
      gym.resting = this.rest;
      digits.clock.set(clock(this.rest), true);
    } else {
      calm = null;
      pull = null;
      $('#endline').innerHTML = `${allSets()} sets<br />of legs`;
      const total = gym.moves.reduce((a, m) => a + m.sets * m.reps * m.kg, 0);
      $('#endsum').textContent = `${fmt(total)} kg lifted in all`;
      $('#begin').textContent = 'See your progress';
      sea.level.to = H * 0.46;
      pour(bands([H * 0.12, H * 0.14, H * 0.1, H * 0.4]));
    }
  },
  /** One layer for each repetition. */
  stripes() {
    const n = move().reps,
      h = (H - this.top - 62) / n;
    sea.level.to = this.top + 62;
    pour(Array.from({ length: n }, (_, i) => ({ id: `r${i}`, h: i === n - 1 ? h + 80 : h, hex: LOOK.sand.bands[[0, 1, 2, 3][(i + gym.at) % 4]] })));
  },
  tick(dt) {
    if (this.state === 'set') {
      scr.kg.tick(dt);
      scr.reps.tick(dt);
    }
    if (this.state !== 'set' && this.state !== 'rest') return;
    if (this.state === 'rest') {
      gym.resting = Math.max(0, gym.resting - dt * REST_SPEED);
      digits.clock.set(clock(gym.resting));
      // the comb goes back up, and the ink behind it lies straight again
      if (!this.held) this.comb.to = lerp(this.top, H - 62, gym.resting / this.rest);
      if (!gym.resting) return this.go();
    }
    this.comb.step(dt);
    const y = this.comb.v;
    comb.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`;
    pull = { y: y + 72, amp: 58 * smooth(this.top, this.top + 60, y) };
  },
  go() {
    buzz([20, 60, 20]);
    this.set('set');
  },
  pulled() {
    if (this.state !== 'set') return;
    buzz(16);
    const last = move();
    this.rest = last.rest;
    this.after = setDone();
    this.comb.to = H - 62;
    after('rest', 0.35, () => this.set(this.after === 'end' ? 'end' : 'rest'));
  },
};
{
  let y0 = 0,
    far = 0,
    t0 = 0;
  comb.addEventListener('pointerdown', (e) => {
    comb.setPointerCapture?.(e.pointerId);
    all.train.held = true;
    y0 = e.clientY;
    far = 0;
    t0 = all.train.comb.v;
  });
  comb.addEventListener('pointermove', (e) => {
    const T = all.train;
    if (!T.held) return;
    const k = stage.getBoundingClientRect().height / H;
    far = (e.clientY - y0) / k;
    if (T.state === 'set') T.comb.jump(clamp(t0 + far, T.top, H - 62));
  });
  const end = () => {
    const T = all.train;
    if (!T.held) return;
    T.held = false;
    if (T.state === 'rest') return Math.abs(far) < 10 && (gym.resting = 0);
    if (Math.abs(far) < 8 || T.comb.v > lerp(T.top, H - 62, 0.55)) return T.pulled();
    T.comb.to = T.top;
  };
  comb.addEventListener('pointerup', end);
  comb.addEventListener('pointercancel', end);
  comb.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    all.train.state === 'rest' ? (gym.resting = 0) : all.train.pulled();
  });
}
$('#begin').onclick = () => (all.train.state === 'end' ? scenes.go('progress') : (buzz(10), all.train.set('set')));
$('#leave').onclick = () => {
  startWorkout();
  pull = null;
  all.train.comb.jump(-90);
  all.train.set('plan');
};

/* progress: the edge of the ink is the line */
const chart = {
  v: new Array(97).fill(0.5), // how high the line is at 97 places, 0 to 1
  to: new Array(97).fill(0.5),
  grow: 1,
  roof: 0,
  foot: 0,
  size() {
    this.roof = scenes.name === 'later' ? H * 0.42 : TOP + 176 + Math.min(W * 0.305, H * 0.17);
    this.foot = H - HILL - 74;
    if (scenes.name === 'later') this.foot = H * 0.72;
    sea.level.to = (this.roof + this.foot) / 2;
    sea.level.jump(sea.level.to);
    sea.marble.jump(0);
    sea.veins.jump(0);
    sea.curve.to = 1;
    const b = LOOK.rose.bands;
    pour([{ id: 0, h: 34, hex: b[0] }, { id: 1, h: 26, hex: b[4] }, { id: 2, h: 22, hex: b[1] }, { id: 3, h: 30, hex: b[3] }, { id: 4, h: 26, hex: b[2] }, { id: 5, h: 22, hex: b[0] }, { id: 6, h: H, hex: b[4] }]);
    this.show(past.kg.map((_, i) => past.trend[i] * 0.45 + past.kg[i] * 0.55), true);
  },
  show(values, quick) {
    const lo = Math.min(...values),
      hi = Math.max(...values);
    this.n = values.length;
    this.to = this.v.map((_, i) => {
      const u = (i / 96) * (values.length - 1),
        a = Math.floor(u),
        f = u - a,
        k = f * f * (3 - 2 * f);
      return (lerp(values[a], values[Math.min(values.length - 1, a + 1)], k) - lo) / Math.max(0.01, hi - lo);
    });
    if (quick) this.v = [...this.to];
  },
  /** How high the line is at one place, 0 to 1 along it. While the weeks go by, what is still to come lies flat. */
  high(u) {
    const x = clamp(Math.min(u, this.grow), 0, 1) * 96,
      a = Math.floor(x);
    return lerp(this.v[a], this.v[Math.min(96, a + 1)], x - a);
  },
  y(u) {
    return lerp(this.foot, this.roof, this.high(u));
  },
  /** The place of a day on the screen. */
  spot(u) {
    const y = this.y(u);
    return [lerp(16, W - 16, u), y];
  },
  tick(dt) {
    const k = 1 - Math.exp(-dt * (still.matches ? 99 : 6));
    this.v = this.v.map((v, i) => v + (this.to[i] - v) * k);
  },
  draw() {
    const y0 = before(W / 2, sea.level.v)[1],
      ys = Array.from({ length: 128 }, (_, i) => {
        // find the place on the screen that this place of the water is seen at
        const x0 = (i / 127) * W;
        let x = x0,
          y = this.y(clamp((x - 16) / (W - 32), 0, 1));
        for (let j = 0; j < 4; j++) {
          const p = afterHill(x0, before(x, y)[1]);
          x = p[0];
          y = this.y(clamp((x - 16) / (W - 32), 0, 1));
        }
        return before(x, y)[1] - y0;
      });
    water.setLine(ys, W);
  },
};
all.later.draw = () => chart.draw();
const TABS = {
  kg: { from: () => past.trend, big: () => one(now()), unit: 'kg', line: () => (lostSoFar() > 0 ? `${one(lostSoFar())} kg lighter in six weeks` : 'The same as six weeks ago'), more: () => (arrival() ? `${kilo(me.goalKg)} kg around ${sayDate(arrival())}` : 'You’re at your goal'), at: (v) => one(v), day: (i) => sayDate(dateOf(i), { day: 'numeric', month: 'short' }), last: 'Today' },
  kcal: { from: () => past.kcal.slice(-14), big: () => fmt(Math.round(past.kcal.slice(-8, -1).reduce((a, b) => a + b, 0) / 70) * 10), unit: '', line: () => 'calories a day this week', more: () => `Your target is ${fmt(plan().kcal)}`, at: (v) => fmt(v), day: (i) => sayDate(dateOf(DAYS - 14 + i), { day: 'numeric', month: 'short' }), last: 'Today' },
  lift: { from: () => past.lift, big: () => past.lift.at(-1), unit: 'kg', line: () => 'on the barbell squat', more: () => `${past.lift.at(-1) - past.lift[0]} kg more in six weeks`, at: (v) => v, day: (i) => sayDate(dateOf(Math.round((i / 11) * 42)), { day: 'numeric', month: 'short' }), last: 'Now' },
};
all.progress = {
  look: 'rose',
  enter() {
    pretend();
    past.kcal[DAYS - 1] = eaten();
    chart.grow = 1;
    this.lens = new Drop(W - 60, H * 0.5, LOOK.rose.clear, 0, 1.3);
    this.lens.el = $('#lens');
    this.lens.shows = 22;
    drops = [this.lens];
    this.u = 1;
    chart.size();
    sea.level.jump(H + 200);
    sea.level.to = (chart.roof + chart.foot) / 2;
    this.set('kg', true);
    after('lens', 0.55, () => (this.lens.r.to = 40));
    arrive(scenes.el(), '.head > *', 0.12);
  },
  size() {
    chart.size();
  },
  set(tab, quick) {
    this.tab = TABS[tab];
    this.values = this.tab.from();
    for (const b of $$('[data-show]')) b.setAttribute('aria-selected', b.dataset.show === tab);
    chart.show(this.values, quick);
    digits.p.set(this.tab.big(), quick);
    this.unit ??= $('#pbig').parentNode.insertBefore(make('<span class="unit"></span>'), $('#pbig').nextSibling);
    this.unit.textContent = this.tab.unit;
    $('#pline').textContent = this.tab.line();
    $('#pmore').textContent = this.tab.more();
    this.u = 1;
  },
  down() {
    this.held = true;
  },
  move(dx, dy, x) {
    this.u = clamp((x - 16) / (W - 32), 0, 1);
    const i = this.day();
    if (i !== this.was) buzz(3);
    this.was = i;
  },
  tap(x, y) {
    if (y > chart.roof - 60) this.move(0, 0, x);
  },
  day() {
    return Math.round(this.u * (this.values.length - 1));
  },
  tick(dt) {
    chart.tick(dt);
    const i = this.day(),
      n = this.values.length - 1,
      [x, y] = chart.spot(i / n);
    this.lens.x.to = clamp(x, 52, W - 52);
    this.lens.y.to = y;
    this.lens.x.hz = this.lens.y.hz = 2.6;
    $('b', this.lens.el).textContent = this.tab.at(this.values[i]);
    $('span', this.lens.el).textContent = i === n ? this.tab.last : this.tab.day(i);
  },
  draw() {
    chart.draw();
    const u = this.unit.style,
      b = $('#pbig');
    u.position = 'absolute';
    u.left = `${b.offsetLeft + [...b.children].reduce((a, c) => a + c.offsetWidth, 0) + 10}px`;
    u.top = `${b.offsetTop + b.offsetHeight * 0.62}px`;
    u.margin = 0;
  },
};
$('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-show]');
  if (b) (buzz(6), all.progress.set(b.dataset.show));
});

/* ---------- hands ---------- */
drag(stage, {
  start: (e, x, y) => {
    if (e.target.closest('button,input,label,[role="slider"],[role="button"],#jump')) return false;
    scenes.now.down?.(x, y);
  },
  move: (dx, dy, x, y, far) => (scenes.now.move ? scenes.now.move(dx, dy, x, y, far) : water.stir(x, y, dx, dy)),
  end: (vx, vy, far) => scenes.now.up?.(vx, vy, far),
  tap: (x, y) => scenes.now.tap?.(x, y),
});
stage.addEventListener('click', (e) => {
  if (!e.target.closest('[data-act="next"]') || scenes.moving) return;
  buzz(10);
  if (scenes.name === 'target') pretend();
  scenes.next();
});
back.onclick = () => (typeof scenes.now.back === 'function' ? scenes.now.back() : scenes.back());
nav.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (go) (buzz(8), scenes.go(go));
  else if (e.target.closest('#plus')) (buzz(10), scenes.name === 'add' ? all.add.done() : scenes.go('add', { from: [W / 2, H - 80], r: 38 }));
});
addEventListener('resize', measure);

wear('today');
measure();
startClock();
document.fonts.load('900 60px Besley', 'Cals 0123').finally(() => {
  scenes.go(ORDER_START());
});
function ORDER_START() {
  const at = location.hash.match(/#(?:manual,)?(\w+)$/)?.[1];
  return at && all[at] ? at : 'launch';
}
