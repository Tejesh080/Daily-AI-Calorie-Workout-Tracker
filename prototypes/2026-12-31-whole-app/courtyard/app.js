'use strict';
/* global $, $$, clamp, lerp, smooth, fmt, still, Clock, everyFrame, onDraw, startClock, ease, tween, after, Spring, buzz, Scrub, me, ACTIVITY, DIETS, healthyKg, target, feet, kilo, rgb, mix3, Sharpness, make, drag, show, undoLine, Scenes, M4, V, Shape, House, Paint, LOOKS, lookOf, usual, count, read, like, MEALS, day, portion, fromDish, plan, left, eaten, proteinLeft, add, change, remove, putBack, nextMeal, dishesFor, twoLines, DAYS, past, dateOf, sayDate, now, lostSoFar, arrival, one, gym, startWorkout, move, setDone, clock, pretend */
// Courtyard: one sunny house with four painted walls. Each wall has one job, and one turns to see the next.

const stage = $('#stage'),
  said = $('#said'),
  nav = $('#nav'),
  plus = $('#plus'),
  back = $('#back'),
  undo = $('#undo');
let W = 390,
  H = 844;
const house = new House($('#house'));
stage.classList.toggle('flat', !house.ok);

const A = 2, // half the width of the courtyard
  TALL = 6.4, // its walls
  QUARTER = Math.PI / 2,
  WALLS = ['#D9386A', '#F0A01C', '#2750C8', '#EFDAC0'],
  LIGHT = '#FFF3E2',
  DARK = '#35120C',
  RED = '#D6301D',
  FLOOR = '#C9714B',
  STONE = '#E9C2A0',
  INK = [DARK, DARK, LIGHT, DARK]; // not used for pink, which carries light letters
INK[0] = LIGHT;

/* ---------- where one stands ---------- */
const cam = {};
for (const [k, v] of Object.entries({ yaw: 0, x: 0, E: 4.4, R: 8.2, pitch: 0, c: -0.2, tx: 0.2334, midY: 3.3, midZ: 0 })) cam[k] = new Spring(v, 0.92, 1);
let eye = [0, 0, 0],
  vp = M4.id(),
  ty = 0.5;
/** Straight on, the whole wall in the picture: `floor` pixels of ground at the foot, the open sky on top. */
function wholeWall({ E = 4.4, R = 8.2 } = {}) {
  const floor = clamp(H * 0.265, 176, 236),
    tx = Math.max(0.2334, ((TALL / (R + A)) * W) / (2 * (H - floor - 58))),
    t = (tx * H) / W;
  return { x: 0, E, R, pitch: 0, tx, c: -E / (R + A) + t * (1 - (2 * floor) / H), midY: 3.3, midZ: 0 };
}
/** Close to one place on the wall: `y` stands at the share `u` of the height from the top, `wide` units fill the width. */
function close(x, y, wide, u) {
  const tx = cam.tx.to > 0.2 ? cam.tx.to : 0.2334,
    R = wide / (2 * tx) - A,
    E = y + 0.34 * (R + A),
    t = (tx * H) / W;
  return { x, E, R, pitch: 0, tx, c: (y - E) / (R + A) - (1 - 2 * u) * t, midY: 3.3, midZ: 0 };
}
const over = () => {
  const tx = 0.128,
    z = clamp((844 / 390 / (H / W)) * 0.4 + 0.6, 0.6, 1.4);
  return { x: 0, E: 9.2, R: 5.6 * z + 0.9 * (1 - z), pitch: -1.13, tx, c: 0, midY: 0, midZ: 1.6 };
};
function stand(pose, quick) {
  for (const k in pose) {
    cam[k].to = pose[k];
    if (quick) cam[k].jump(pose[k]);
  }
}
function look() {
  ty = (cam.tx.v * H) / W;
  const B = M4.turnY(cam.yaw.v),
    p = cam.pitch.v;
  eye = M4.at(B, [cam.x.v, cam.E.v, cam.R.v]).slice(0, 3);
  const d = M4.at(B, [0, Math.sin(p), -Math.cos(p)]);
  vp = M4.mul(M4.lens(cam.tx.v, ty, 0.6, 70, 0, cam.c.v / ty), M4.look(eye, [eye[0] + d[0], eye[1] + d[1], eye[2] + d[2]]));
}
/** A place in the house as a place on the screen, with the number of pixels one unit has there. */
function onScreen(p) {
  const q = M4.at(vp, p);
  return [((q[0] / q[3]) * 0.5 + 0.5) * W, (0.5 - (q[1] / q[3]) * 0.5) * H, H / (2 * ty * q[3])];
}
/** The place at the height `y` that one sees at a place on the screen, in the frame of somebody standing here. */
function ground(px, py, y = 0, c = null) {
  const g = (k) => (c ? c[k] : cam[k].v),
    t = (g('tx') * H) / W,
    a = ((2 * px) / W - 1) * g('tx'),
    b = (1 - (2 * py) / H) * t + g('c'),
    p = g('pitch'),
    d = [a, b * Math.cos(p) + Math.sin(p), b * Math.sin(p) - Math.cos(p)],
    s = (y - g('E')) / d[1];
  return [g('x') + s * d[0], y, g('R') + s * d[2], s];
}

/* ---------- light ---------- */
const DAY = { az: -0.62, alt: 0.72, flank: 0, leaf: 0.5, sun: [2.5, 2.16, 1.7], sky: [0.44, 0.52, 0.72], low: rgb('#D8EAF3').map((v) => v * 1.1), high: rgb('#6FB2E8'), glow: 0 };
const HOURS = {
  day: DAY,
  dawn: { ...DAY, az: -0.5, alt: 0.2, leaf: 0, sun: [2.3, 0.9, 0.36], sky: [0.2, 0.15, 0.32], low: rgb('#F0A07C'), high: rgb('#4B3B7A') },
  slant: { ...DAY, az: -0.78, alt: 0.76, flank: 4.3 },
  low: { ...DAY, az: -0.7, alt: 0.52, flank: 2.6 },
  corner: { ...DAY, az: -0.74, alt: 0.62, flank: 1.5 },
  clear: { ...DAY, az: -0.74, alt: 0.62, flank: 0 },
  morning: { ...DAY, az: -0.9, alt: 0.56, flank: 0, sun: [2.6, 1.95, 1.3], sky: [0.46, 0.5, 0.68], low: rgb('#FBE3CB'), high: rgb('#8CC3EA') },
  noon: { ...DAY, az: 0.28, alt: 1.02, flank: 0, sun: [2.9, 2.6, 2.1] },
  late: { ...DAY, az: 0.95, alt: 0.62, flank: 0, sun: [2.7, 1.9, 1.15], sky: [0.44, 0.46, 0.64], low: rgb('#FCE0BD'), high: rgb('#7FB4DF') },
  dusk: { ...DAY, az: 1.05, alt: 0.3, flank: 0, leaf: 0.25, sun: [1.5, 0.62, 0.3], sky: [0.3, 0.26, 0.5], low: rgb('#F6B08A'), high: rgb('#5B5AA8'), glow: 0.95 },
  night: { ...DAY, az: 1.4, alt: 0.05, sun: [0, 0, 0], sky: [0.12, 0.12, 0.3], low: rgb('#3E4A8F'), high: rgb('#161C4A') },
};
let hour = structuredClone(HOURS.dawn);
const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, Array.isArray(a[k]) ? mix3(a[k], b[k], t) : lerp(a[k], b[k], t)]));
function shine(name, dur = 1.4, delay = 0) {
  const from = structuredClone(hour),
    to = HOURS[name];
  if (still.matches) dur = 0;
  tween('hour', dur, (x) => (hour = blend(from, to, x)), { curve: ease.inOut, delay });
}
// the sun reaches the wall from `from` up to `level`: a roof above and the wall behind one's back keep the rest in shade
const level = new Spring(12, 0.7, 0.86),
  from = new Spring(9, 0.6, 1);
const roof = house.add(new Shape().quad([-14, 0, 0], [14, 0, 0], [14, 40, 0], [-14, 40, 0], [0, 0, 0]), { seen: false, sky: false }),
  behind = house.add(new Shape().quad([-14, -40, 0], [14, -40, 0], [14, 0, 0], [-14, 0, 0], [0, 0, 0]), { seen: false, sky: false }),
  flank = house.add(new Shape().quad([-A, 0, -A], [-A, 0, 7], [-A, 1, 7], [-A, 1, -A], [0, 0, 0]), { seen: false, sky: false });
// for the soft light from above the courtyard is always closed
{
  const s = new Shape();
  for (let k = 0; k < 4; k++) s.with(new Shape().box([-A - 0.5, 0, -A - 0.5], [A + 0.5, TALL, -A], [0, 0, 0]), M4.turnY(k * QUARTER));
  house.add(s, { seen: false, sun: false });
}
house.add(new Shape().quad([-9, 0, 9], [9, 0, 9], [9, 0, -9], [-9, 0, -9], rgb(FLOOR)), { kind: 5, sun: false, sky: false });
const palms = [
  [0.4, 0.5, 0.55, 1],
  [0.7, 0.6, -0.35, 0.92],
  [0.2, 0.9, 1.25, 0.8],
].map(([x, y, a, s]) => {
  const t = house.add(new Shape().palm(3.4, [0, 0, 0]));
  house.take(t);
  house.leaves?.push(t);
  return { t, x, y, a, s };
});
let sunAt = [0, 1, 0]; // seen from where one stands
function light() {
  const { az, alt } = hour,
    B = M4.turnY(cam.yaw.v);
  sunAt = [Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
  const rises = sunAt[1] / Math.max(0.08, sunAt[2]);
  roof.m = M4.mul(B, M4.move(0, level.v + rises * (3 + A), 3));
  behind.on = from.v > -2.5;
  behind.m = M4.mul(B, M4.move(0, from.v + rises * (3 + A), 3));
  flank.on = hour.flank > 0.05;
  flank.m = M4.mul(B, M4.size(1, Math.max(0.01, hour.flank), 1));
  // the palm hangs between the sun and the upper right of the wall, and moves a little in the wind
  const wind = still.matches ? 0 : Clock.t,
    p = [0.9, 4.9, -A].map((v, i) => v + sunAt[i] * 5);
  for (const { t, x, y, a, s } of palms) t.m = M4.mul(B, M4.mul(M4.move(p[0] + x, p[1] + y, p[2]), M4.mul(M4.turnY(az), M4.mul(M4.turnX(-alt), M4.mul(M4.turnZ(a + 2.6 + 0.035 * Math.sin(wind * 0.9 + a * 3) + 0.02 * Math.sin(wind * 2.1 + a)), M4.size(s))))));
  // the slabs on the screen throw their shade where the sun does
  stage.classList.toggle('dim', sunAt[1] * hour.sun[1] + hour.sky[1] < 0.75);
  stage.style.setProperty('--sx', clamp(-sunAt[0] * 1.3, -1, 1).toFixed(2));
  stage.style.setProperty('--sy', clamp(sunAt[1] * 1.25, 0.2, 1).toFixed(2));
  return V.unit(M4.at(B, sunAt).slice(0, 3));
}

/* ---------- walls ----------
 * A side is a wall with everything that hangs on it, counted from its foot in the middle. `k` says which of the four
 * walls it is right now. */
class Side {
  constructor(k, holes = [], deep = 0.62) {
    Object.assign(this, { things: [], words: [], bites: [], k: null, base: M4.id(), hidden: true, face: 1, colour: WALLS[k] });
    const c = rgb(this.colour);
    this.wall = this.add(new Shape().wall(-A, A, 0, TALL, holes, deep, c, null), { inside: true, sky: false, frame: true });
    // the ground in front of an open wall goes on behind it
  }
  add(shape, opt = {}, l = M4.id()) {
    const t = house.add(shape, opt);
    t.l = l;
    t.on = false;
    this.things.push(t);
    return t;
  }
  drop(t) {
    this.things.splice(this.things.indexOf(t), 1);
    house.take(t);
  }
  box(a, b, hex, opt) {
    return this.add(new Shape().box(a, b, rgb(hex)), opt);
  }
  put(k) {
    if (this.k === k) return;
    this.k = k;
    this.base = M4.mul(M4.turnY(-k * QUARTER), M4.move(0, 0, -A));
  }
  /** How much one looks at this wall, from 0 to 1. What stands out from a wall slides back into it while one looks at
   * another one. */
  look() {
    const a = cam.yaw.v + this.k * QUARTER;
    this.face = this.k === null ? 0 : 1 - smooth(0.62, 1.42, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))));
  }
  /** Every thing at its place, or away while one stands behind this wall. */
  settle(front) {
    const f = Math.max(0.001, this.face),
      into = { out: M4.size(1, 1, f), up: M4.size(1, f, 1) };
    for (const b of this.bites) b.settle();
    for (const t of this.things) {
      t.on = !this.hidden && !t.off;
      if (t.slide && this.face < 0.01) t.on = false;
      if (!t.on) continue;
      if (t.frame) t.sun = front;
      t.m = M4.mul(this.base, t.slide ? M4.mul(into[t.slide], t.l) : t.l);
    }
    for (const w of this.words) w.place();
  }
}
/** One line painted on a wall: its letters are `h` tall and fill the width `w` as far as they can. */
class Words {
  constructor(side, { x, y, w, h, hex, fit, wide, px = 220, rows = 1, z = 0.004 }) {
    const pad = 0.08,
      low = 0.34 * (h / rows),
      high = 0.14 * h;
    Object.assign(this, { side, x, y, w, h, fit, wide, rows, pad, low, text: '', seen: 1, p: make('<p></p>') });
    said.append(this.p);
    this.paint = new Paint(house, w + 2 * pad, h + low + high, px);
    const s = new Shape(),
      P = [
        [x - pad, y - low, 0],
        [x + w + pad, y - low, 0],
        [x + w + pad, y + h + high, 0],
        [x - pad, y + h + high, 0],
      ],
      U = [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ];
    for (const i of [0, 1, 2, 0, 2, 3]) s.d.push(...P[i], 0, 0, 1, ...U[i]);
    this.thing = side.add(s, { kind: 1, paint: this.paint, tint: rgb(hex || INK[WALLS.indexOf(side.colour)]), sun: false, sky: false, inside: true, glow: 0.16 }, M4.move(0, 0, z));
    side.words.push(this);
  }
  set(text, { quick, delay = 0, dur = 0.75 } = {}) {
    text = String(text);
    if (text === this.text) return;
    this.text = this.p.textContent = text;
    this.said = null;
    const lines = text.split('\n'),
      n = this.rows,
      gap = n > 1 ? 0.38 : 0,
      h = this.h / (n + (n - 1) * gap),
      top = this.low + this.h - h - ((n - lines.length) / 2) * h * (1 + gap);
    this.paint.set(
      lines.map((t, i) => (/^[<>^v]$/.test(t) ? { tri: { '<': 'l', '>': 'r', '^': 'u', v: 'd' }[t], x: this.pad, y: this.low, w: this.w, h: this.h } : { t, x: this.pad, y: top - i * h * (1 + gap), w: this.w, h, side: this.fit, calm: h < 0.4 && (this.wide || 87.5) })),
      { quick: quick || still.matches || !house.ok },
    );
    if (quick || still.matches) this.paint.wipe = 1;
    else tween(this.paint, dur, (x) => (this.paint.wipe = x), { delay, curve: (x) => x });
  }
  /** Once more, now that the letters are there. */
  again() {
    const t = this.text;
    this.text = '';
    this.paint.key = null;
    this.set(t, { quick: true });
  }
  /** Without a graphics chip the words stand on the page itself, at the same place. */
  place() {
    if (house.ok) return;
    const s = this.side.hidden || Math.cos(-this.side.k * QUARTER - cam.yaw.v) < 0.9 || this.thing.off;
    this.p.hidden = !!s || /^[<>^v]$/.test(this.text);
    if (s) return;
    const [x, y, px] = onScreen(M4.at(this.side.base, [this.x + this.w / 2, this.y + this.h, 0]).slice(0, 3)),
      size = ((this.h / (this.rows + (this.rows - 1) * 0.38)) * px) / 0.72;
    this.p.style.cssText = `font-size:${size.toFixed(1)}px;color:${INK[WALLS.indexOf(this.side.colour)]};width:auto;height:auto;transform:translate(${x.toFixed(1)}px,${(y - size * 0.17).toFixed(1)}px) translateX(-50%) scaleX(${this.said || 1})`;
    if (this.said === null) {
      const long = this.p.offsetWidth;
      this.said = long ? Math.min(1.6, (this.w * px) / long) : null;
    }
  }
}
/** What stands inside an opening is its own piece, so that a lamp can shine in it. */
const lining = (side, [x, y, w, h], deep, inner, inside) => side.add(new Shape().niche(w, h, deep, rgb(inner), rgb(inside)), { inside: false }, M4.move(x, y, 0));

/* ---------- things to eat ---------- */
const meshes = new Map();
function mesh(look, n = 1) {
  const key = `${look}${clamp(Math.ceil(n), 1, 6)}`;
  if (!meshes.has(key))
    meshes.set(
      key,
      (LOOKS[look] || LOOKS.green)(n).map(([shape, kind, alpha = 1]) => {
        const t = house.add(shape, { kind, alpha, sky: false });
        house.take(t);
        return t;
      }),
    );
  return meshes.get(key);
}
const SPREAD = [[[0, 0, 0, 1]], [[-0.21, 0, 0.09, 0.96], [0.36, 0, -0.1, 0.8]], [[-0.22, 0, 0.16, 0.92], [0.38, 0, 0.16, 0.7], [0.18, 0, -0.32, 0.78]]];
/** One thing on a ledge, in a niche or on the thali. `looks` is a list of [what it looks like, how many]. */
class Bite {
  constructor(side, looks) {
    Object.assign(this, { side, off: false, spin: 0, a: 0 });
    for (const [k, v, hz, damp] of [['x', 0, 1.7, 0.86], ['y', 0, 1.7, 0.86], ['z', 0, 1.7, 0.86], ['s', 0, 2.2, 0.62], ['drop', 0, 1.4, 0.62]]) this[k] = new Spring(v, hz, damp);
    this.parts = [];
    this.wear(looks);
    side.bites.push(this);
  }
  wear(looks) {
    const key = looks.flat().join();
    if (key === this.key) return;
    this.key = key;
    this.strip();
    // what does not pile up stands there as often as it was eaten
    if (looks.length === 1 && !LOOKS[looks[0][0]]?.length && looks[0][1] > 1) looks = Array.from({ length: clamp(Math.ceil(looks[0][1]), 2, 3) }, () => [looks[0][0], 1]);
    const list = looks.slice(0, 3),
      places = SPREAD[list.length - 1] || [];
    list.forEach(([l, n], i) => {
      for (const m of mesh(l, n)) {
        const t = house.again(m, { own: M4.mul(M4.move(...places[i].slice(0, 3)), M4.size(places[i][3])), l: M4.id() });
        this.side.things.push(t);
        this.parts.push(t);
      }
    });
  }
  strip() {
    for (const t of this.parts) this.side.drop(t);
    this.parts = [];
  }
  /** Where it stands, and how large it is there. */
  stand(x, y, z, s, quick) {
    for (const [k, v] of Object.entries({ x, y, z, s })) {
      if (quick) this[k].jump(v);
      else this[k].to = v;
    }
  }
  tick(dt) {
    for (const k of ['x', 'y', 'z', 's', 'drop']) this[k].step(dt);
    if (this.spin && !still.matches) this.a += this.spin * dt;
    else this.a += (Math.round(this.a / (2 * Math.PI)) * 2 * Math.PI - this.a) * Math.min(1, dt * 5);
  }
  settle() {
    const s = Math.max(0, this.s.v) * this.side.face,
      d = Math.max(0, this.drop.v),
      flat = 1 + clamp(this.drop.v < 0 ? this.drop.v * 1.4 : 0, -0.25, 0),
      m = M4.mul(M4.move(this.x.v, this.y.v + d, this.z.v), M4.mul(M4.turnY(this.a), M4.size(s * (2 - flat), s * flat, s * (2 - flat))));
    for (const t of this.parts) {
      t.off = s < 0.02;
      t.l = M4.mul(m, t.own);
    }
  }
  free() {
    this.strip();
    this.side.bites.splice(this.side.bites.indexOf(this), 1);
  }
  /** Falls onto its place. */
  fall(high = 2.4, delay = 0) {
    this.drop.jump(still.matches ? 0 : high);
    this.drop.hz = 0;
    this.s.jump(0);
    after(this, still.matches ? 0 : delay, () => {
      this.s.to = this.full;
      this.drop.hz = 1.5;
      this.drop.to = 0;
      after(this.drop, 0.17, () => buzz(8));
    });
  }
  /** The place on the screen of its middle, for a finger. */
  spot(up = 0.2) {
    return onScreen(M4.at(this.side.base, [this.x.v, this.y.v + up * this.s.v, this.z.v]).slice(0, 3));
  }
}
const looksOf = (item) => (item.food.dish ? item.food.parts.map(([n]) => [lookOf(n), 1]).filter(([l], i, all) => all.findIndex(([m]) => m === l) === i) : [[item.food.id in LOOKS ? item.food.id : lookOf(item.food.name), item.n]]);

/* ---------- the ball ---------- */
const ball = {
  p: [0, 9, 1.4], // seen from the middle of the courtyard, looking at the wall `k`; with `mine` it stays with whoever looks
  k: 0,
  mine: false,
  vy: 0,
  floor: 0,
  keep: 0, // how high it goes on bouncing
  hop: null,
  r: new Spring(0.28, 1.6, 0.6),
  squash: new Spring(1, 3.2, 0.42),
  body: house.add(new Shape().ball(1, rgb(RED), 28), { kind: 2, on: false }),
  sign: house.add(new Shape().onBall(-0.46, 0.46, -0.105, 0.105, rgb(LIGHT)).onBall(-0.105, 0.105, -0.46, 0.46, rgb(LIGHT)), { on: false, sun: false, sky: false, glow: 1.6 }),
  plus: new Spring(0, 2, 0.8),
  lean: 0,
  base() {
    return M4.turnY(this.mine ? cam.yaw.v : -this.k * QUARTER);
  },
  world() {
    return M4.at(this.base(), this.p).slice(0, 3);
  },
  /** Counts its place from another wall from now on, without moving. */
  join(k, mine = false) {
    const w = this.world();
    this.k = k;
    this.mine = mine;
    this.p = M4.at(M4.turnY(mine ? -cam.yaw.v : k * QUARTER), w).slice(0, 3);
  },
  /** Jumps to a place and settles there. `floor` is the height of what it stands on. */
  go([x, floor, z], { high = 1, dur = 0.7, keep = 0, end } = {}) {
    const from = [...this.p],
      r = this.r.to;
    this.keep = keep;
    if (still.matches) {
      this.p = [x, floor + r, z];
      this.floor = floor;
      this.vy = 0;
      return end?.();
    }
    this.hop = true;
    tween('ball', dur, (t) => {
      this.p = [lerp(from[0], x, t), lerp(from[1], floor + r, t) + 4 * high * t * (1 - t), lerp(from[2], z, t)];
    }, {
      curve: (t) => t,
      end: () => {
        this.hop = false;
        this.floor = floor;
        this.vy = keep ? Math.sqrt(2 * 16 * keep) : Math.min(2.4, (high * 5.2) / Math.max(0.5, dur * 2));
        this.squash.vel = -5;
        buzz(6);
        end?.();
      },
    });
  },
  tick(dt) {
    this.r.step(dt);
    this.squash.step(dt);
    this.plus.step(dt);
    if (this.hop) return;
    const r = this.r.v;
    if (still.matches) return void ((this.p[1] = this.floor + r), (this.vy = 0));
    this.vy -= 16 * dt;
    this.p[1] += this.vy * dt;
    if (this.p[1] < this.floor + r) {
      this.p[1] = this.floor + r;
      if (this.vy < -0.7) {
        this.squash.vel = Math.max(-7, this.vy * 1.1);
        if (this.vy < -3 && !this.keep) buzz(6);
        this.vy = this.keep ? Math.sqrt(2 * 16 * this.keep) : -this.vy * 0.52;
      } else this.vy = this.keep ? Math.sqrt(2 * 16 * this.keep) : 0;
    }
  },
  settle() {
    const [x, y, z] = this.p,
      r = this.r.v,
      s = clamp(this.squash.v, 0.6, 1.3) * (this.mine ? 0.86 : 1),
      wide = this.mine ? 1 : 1 / Math.sqrt(s),
      spin = this.mine ? (cam.yaw.to - cam.yaw.v) * 4 : 0,
      m = M4.mul(this.base(), M4.mul(M4.move(x, y - r * (1 - s), z), M4.size(r * wide, r * s, r * wide)));
    this.body.on = r > 0.02;
    this.body.sun = !(this.mine && this.plus.to);
    this.body.m = m;
    this.sign.on = this.plus.v > 0.02;
    const slope = Math.atan2(cam.E.v - y, cam.R.v - z);
    this.sign.m = M4.mul(m, M4.mul(M4.turnX(-slope), M4.mul(M4.turnZ(spin), M4.size(lerp(0.96, 1, this.plus.v)))));
    this.sign.alpha = clamp(this.plus.v, 0, 1) >= 0.99 ? 1 : clamp(this.plus.v, 0, 1);
  },
};

/* ---------- the way around ----------
 * One walks along the walls to the right: the questions first, then the same four walls again with the app on them. */
const AT = { launch: 0, welcome: 0, you: 1, body: 2, goal: 3, moves: 4, food: 5, target: 6, later: 7, today: 8, add: 8, meals: 9, train: 10, progress: 11 };
const ROUND = ['welcome', 'you', 'body', 'goal', 'moves', 'food', 'target', 'progress', 'today', 'meals', 'train', 'progress'];
const sides = {}; // name → Side
const setAt = (i) => sides[i < 8 ? ROUND[Math.max(0, i)] : ROUND[8 + (i % 4)]];
let spot = 0, // which wall one looks at, counted on and on
  going = 0; // the same place in AT
const shown = [null, null, null, null];
const seen = (k) => cam.R.v * Math.cos(cam.yaw.v + k * QUARTER) + A > 0; // does one stand on the inner side of this wall?
/** Gives every wall that nobody can see what belongs there. */
function dress() {
  for (let j = -1; j <= 2; j++) {
    const k = (((spot + j) % 4) + 4) % 4,
      want = setAt(going + j < 0 ? 11 : going + j);
    if (shown[k] === want || (shown[k] && seen(k) && !dress.now)) continue;
    for (let i = 0; i < 4; i++) if (shown[i] === want) shown[i] = null; // it was somewhere else
    if (shown[k]) shown[k].k = null;
    shown[k] = want;
    want?.put(k);
  }
  dress.now = false;
}
/** Turns until one stands in front of the wall of a screen. */
function turnTo(name) {
  const want = AT[name],
    side = sides[name === 'launch' ? 'welcome' : name === 'later' ? 'progress' : name === 'add' ? 'today' : name];
  let d = (((want - spot) % 4) + 4) % 4;
  const k = ((want % 4) + 4) % 4;
  if (d === 3) d = -1;
  if (d === 2 && Math.sin(cam.yaw.v + spot * QUARTER) > 0.02) d = -2;
  if (shown[k] !== side && shown[k] && seen(k)) d = d === 0 ? 4 : d > 0 ? d - 4 : d + 4; // go around the other way, so that the wall can be dressed behind one's back
  spot += d;
  going = want;
  cam.yaw.to = -spot * QUARTER;
  return d;
}

/* ---------- fingers ----------
 * What can be touched on the walls is a button on the page, kept over its place in the picture. */
const pins = [];
/** `box` gives [left, bottom, right, top, z] on the wall, or null while there is nothing to touch. */
const pin = (el, side, box) => (pins.push({ el, side, box }), el);
function lay(el, l, t, w, h) {
  const key = `${Math.round(l)},${Math.round(t)},${Math.round(w)},${Math.round(h)}`;
  if (el._at === key) return;
  el._at = key;
  el.style.cssText += `;transform:translate(${Math.round(l)}px,${Math.round(t)}px);width:${Math.round(w)}px;height:${Math.round(h)}px`;
}
function pinAll() {
  for (const { el, side, box } of pins) {
    if (!el.offsetParent) continue;
    const b = box();
    if (!b) continue;
    const [x0, y0, x1, y1, z = 0] = b,
      p = onScreen(M4.at(side.base, [x0, y1, z]).slice(0, 3)),
      q = onScreen(M4.at(side.base, [x1, y0, z]).slice(0, 3));
    lay(el, p[0], p[1], q[0] - p[0], q[1] - p[1]);
  }
}

/* ---------- the walls and what is built on them ---------- */
const STEP = { low: 0.95, top: 1.35, mid: 0.44, out: 0.94, wide: 1.74 };
const ledge = (side) =>
  side.add(new Shape().box([-STEP.wide, 0, 0], [STEP.wide, STEP.top, STEP.mid], rgb(STONE), 'bu').box([-STEP.wide, 0, STEP.mid], [STEP.wide, STEP.low, STEP.out], rgb(STONE), 'bu'), { slide: 'out' });
const unit = (side, hex, opt) => side.add(new Shape().box([0, 0, 0], [1, 1, 1], rgb(hex), 'bu'), opt);
const NICHES = [
  [-1.7, 3.3, 1.4, 0.71],
  [0.3, 3.3, 1.4, 0.71],
  [-1.7, 0.98, 1.4, 0.71],
  [0.3, 0.98, 1.4, 0.71],
];
const niches = (side) =>
  NICHES.map((h) => {
    const t = lining(side, h, 0.7, '#E88A2A', '#F2B04A');
    t.glow = 0.12;
    return t;
  });
const doorway = (side, hole, inside = '#A9D9F2') => {
  const t = lining(side, hole, 0.75, '#F6DDBE', inside);
  t.glow = 0.5;
  return t;
};
/** A door in an opening. `way` −1 hangs it on its left side, 1 on its right. It opens towards whoever looks. */
class Door {
  constructor(side, [x, , w, h], hex, way) {
    this.open = new Spring(0, 0.8, 0.72);
    this.x = way < 0 ? x : x + w;
    this.way = way;
    const s = new Shape().board(w, h, 0.07, rgb(hex)),
      dark = rgb(hex).map((v) => v * 0.55);
    for (const u of [0.25, 0.5, 0.75]) s.quad([w * u - 0.008, 0.02, 0.072], [w * u + 0.008, 0.02, 0.072], [w * u + 0.008, h + w * 0.42, 0.072], [w * u - 0.008, h + w * 0.42, 0.072], dark);
    s.with(new Shape().ball(0.045, rgb('#E9B84F'), 8), M4.move(way < 0 ? w - 0.12 : 0.12, h * 0.62, 0.11));
    this.side = side;
    this.t = side.add(new Shape().with(s, M4.move(way < 0 ? 0 : -w, 0, 0)), { kind: 2, frame: true });
  }
  tick(dt) {
    this.open.step(dt);
    this.t.l = M4.mul(M4.move(this.x, 0, -0.06), M4.turnY(this.way * this.open.v * this.side.face));
  }
}

/* ---------- screens ---------- */
const all = {};
const press = (sel, f) => $$(sel).forEach((b) => b.addEventListener('click', () => (buzz(8), f(b))));
const marks = (side, a, b, x0, x1, y, h = 0.36, hex) => [
  [a, x0],
  [b, x1],
].map(([t, x]) => {
  const w = new Words(side, { x: x - h / 2, y, w: h, h, hex, px: 160 });
  w.set(t, { quick: true });
  return w;
});
const vis = (list, on) => list.forEach((w) => ((w.thing.off = !on), (w.side.dirty = true)));

/* the name, painted on the first wall; the morning sun comes down and finds it */
{
  const side = (sides.welcome = new Side(0));
  ledge(side);
  const name = [
    new Words(side, { x: -1.76, y: 4.42, w: 3.52, h: 1.5, px: 300 }),
    new Words(side, { x: -1.76, y: 3.66, w: 3.52, h: 0.46, px: 300 }),
    new Words(side, { x: -1.76, y: 1.86, w: 3.52, h: 1.5, px: 300 }),
  ];
  ['Cals', 'and', 'Reps'].forEach((t, i) => name[i].set(t, { quick: true }));
  // on the front of the ledge
  sides.welcome.note = new Words(side, { x: -1.5, y: 0.13, w: 3, h: 0.72, rows: 3, hex: DARK, px: 300, z: STEP.out + 0.004 });
  sides.welcome.note.thing.slide = 'out';
}
all.launch = {
  enter() {
    hour = structuredClone(HOURS.dawn);
    level.jump(12);
    from.jump(TALL + 0.6);
    Object.assign(ball, { k: 0, mine: false, p: [1.12, 10, 0.69 - A], floor: STEP.low, vy: 0, keep: 0 });
    ball.r.jump(0.3);
    ball.plus.jump(0);
    this.wait = true;
    tween('rise', still.matches ? 0 : 2.5, (x) => from.jump(lerp(TALL + 0.6, -4, x)), { delay: 0.35, curve: ease.inOut });
    shine('day', 2.4, 0.7);
    after('launch', 1.7, () => (this.wait = false));
    after('go', still.matches ? 0.3 : 3.5, () => scenes.name === 'launch' && scenes.go('welcome'));
  },
  tick() {
    if (!this.wait) return;
    ball.p[1] = 10;
    ball.vy = 0;
  },
  tap() {
    scenes.go('welcome');
  },
};
all.welcome = {
  hour: 'day',
  enter() {
    if (ball.k || ball.mine) ball.join(0);
    ball.go([1.12, STEP.low, 0.69 - A], { high: 0.5, dur: 0.5 });
    sides.welcome.note.set('The sun on the wall\nis what you have left today.\nIt sinks as you eat.', { delay: 0.15, dur: 1 });
    show($('.foot', scenes.el()), true, { delay: 0.25 });
  },
};

/* two doors: who one is, and then how old */
{
  const side = (sides.you = new Side(1, [[-1.64, 0, 1.3, 1.5], [0.34, 0, 1.3, 1.5]], 0.75)),
    holes = [[-1.64, 0, 1.3, 1.5], [0.34, 0, 1.3, 1.5]];
  holes.forEach((h) => doorway(side, h));
  const doors = { m: new Door(side, holes[0], '#2B56C9', -1), f: new Door(side, holes[1], '#D13A63', 1) };
  new Words(side, { x: -1.2, y: 5.36, w: 2.4, h: 0.5 }).set('You are', { quick: true });
  new Words(side, { x: -1.64, y: 2.36, w: 1.3, h: 0.3 }).set('Male', { quick: true });
  new Words(side, { x: 0.34, y: 2.36, w: 1.3, h: 0.3 }).set('Female', { quick: true });
  const big = new Words(side, { x: -1.25, y: 3.56, w: 2.5, h: 1.5 }),
    unitLine = new Words(side, { x: -1.25, y: 3.02, w: 2.5, h: 0.28 }),
    arrows = marks(side, '<', '>', -1.62, 1.62, 4.12);
  vis(arrows, false);
  const age = new Scrub($('#age'), { min: 18, max: 80, step: 1, value: me.age, px: 11, axis: 'x', label: 'Age', text: (v) => `${v} years old`, onInput: (v) => ((me.age = v), all.you.painted && big.set(v, { quick: true })) });
  pin($('#age'), side, () => [-A, 2.8, A, 5.25]);
  for (const b of $$('[data-sex]')) pin(b, side, () => (b.dataset.sex === 'm' ? [-1.72, 0, -0.26, 2.75] : [0.26, 0, 1.72, 2.75]));
  const pick = (sex, quick) => {
    me.sex = sex;
    for (const b of $$('[data-sex]')) b.setAttribute('aria-pressed', b.dataset.sex === sex);
    for (const k in doors) doors[k].open.to = k === sex ? 1.75 : 0;
    ball.join(1);
    ball.go([sex === 'm' ? -0.95 : 0.95, 0, 0.55 - A], { high: quick ? 0.2 : 0.7, dur: 0.62 });
    vis(arrows, true);
    all.you.painted = true;
    big.set(age.value, { delay: 0.15 });
    unitLine.set('years old', { delay: 0.4 });
    $('#age').hidden = false;
    show($('.slab', scenes.el('you')), true, { delay: 0.35 });
  };
  all.you = {
    hour: 'slant',
    enter() {
      show($('.slab', scenes.el('you')), !!me.sex);
      if (me.sex) return pick(me.sex, true);
      ball.join(1);
      ball.go([0, 0, 1.0 - A], { high: 0.9, dur: 0.8 });
    },
    tick(dt) {
      age.tick(dt);
    },
    always(dt) {
      if (!side.hidden) for (const k in doors) doors[k].tick(dt);
    },
  };
  press('[data-sex]', (b) => pick(b.dataset.sex));
}

/* a pillar as tall as one is, and a ball as heavy */
{
  const side = (sides.body = new Side(2)),
    pillar = side.add(new Shape().box([-0.3, 0, -0.3], [0.3, 1, 0.3], rgb('#F6D9B8'), 'u'), { slide: 'up' }),
    Z = 0.95,
    tall = (cm) => lerp(1.25, 3.3, (cm - 130) / 80),
    wide = (kg) => lerp(0.26, 0.62, (kg - 35) / 125);
  side.add(new Shape().box([-0.46, 0, -0.46], [0.46, 0.14, 0.46], rgb('#F6D9B8'), 'u'), { slide: 'up' }, M4.move(0, 0, Z));
  const cm = new Words(side, { x: -1.86, y: 4.6, w: 1.5, h: 1.2 }),
    kg = new Words(side, { x: 0.36, y: 4.6, w: 1.5, h: 1.2 }),
    ft = new Words(side, { x: -1.86, y: 3.72, w: 1.5, h: 0.24 });
  new Words(side, { x: -1.86, y: 4.14, w: 1.5, h: 0.26 }).set('cm tall', { quick: true });
  new Words(side, { x: 0.36, y: 4.14, w: 1.5, h: 0.26 }).set('kg', { quick: true });
  const grow = new Spring(0.02, 1.3, 0.62);
  marks(side, '^', 'v', -1.32, -0.9, 3.12, 0.3);
  marks(side, '^', 'v', 0.9, 1.32, 3.12, 0.3);
  const sayFeet = (v) => ((f) => `${f[0]} ft ${f[1]} in`)(feet(v));
  const a = new Scrub($('#cm'), { min: 130, max: 210, step: 1, value: me.heightCm, px: 6, axis: 'y', label: 'Height', text: (v) => `${v} centimetres, ${sayFeet(v)}`, onInput: (v) => ((me.heightCm = v), cm.set(v, { quick: true }), ft.set(sayFeet(v), { quick: true }), all.body.here && (grow.to = tall(v))) });
  const b = new Scrub($('#kg'), { min: 35, max: 160, step: 0.5, value: me.kg, px: 4, axis: 'y', label: 'Weight', text: (v) => `${kilo(v)} kilograms`, onInput: (v) => ((me.kg = v), kg.set(kilo(v), { quick: true }), all.body.here && (ball.r.to = wide(v))) });
  pin($('#cm'), side, () => [-A, 0.4, -0.02, 6.2]);
  pin($('#kg'), side, () => [0.02, 0.4, A, 6.2]);
  all.body = {
    hour: 'slant',
    enter() {
      this.here = true;
      grow.to = tall(me.heightCm);
      ball.join(2);
      ball.r.to = wide(me.kg);
      this.on = false;
      ball.go([0, grow.to, Z - A], { high: 1.6, dur: 0.95, end: () => (this.on = true) });
      show($('.foot', scenes.el()), true, { delay: 0.5 });
    },
    leave() {
      this.here = this.on = false;
    },
    tick(dt) {
      a.tick(dt);
      b.tick(dt);
    },
    always(dt) {
      if (side.hidden) return;
      grow.step(dt);
      pillar.l = M4.mul(M4.move(0, 0, Z), M4.size(1, Math.max(0.02, grow.v), 1));
      if (this.on) ball.floor = grow.v;
      if (this.on && !ball.hop && ball.vy <= 0 && ball.p[1] - ball.r.v < grow.v + 0.25) ball.p[1] = grow.v + ball.r.v;
    },
  };
}

/* the stairs down to the red door */
{
  const HOLE = [0.98, 0, 0.84, 1.02],
    side = (sides.goal = new Side(3, [HOLE], 0.75)),
    N = 7,
    X = -1.92,
    WIDE = 0.4,
    DEEP = 0.8;
  doorway(side, HOLE);
  const door = new Door(side, HOLE, RED, 1),
    steps = Array.from({ length: N }, (_, i) => ({ t: unit(side, '#E8B689', { slide: 'out' }), h: new Spring(0.02, 1.2, 0.7), i })),
    high = (pace, i) => lerp(0.3, 1.0 + pace * 2.35, (N - 1 - i) / (N - 1));
  new Words(side, { x: -1.2, y: 5.56, w: 2.4, h: 0.4 }).set('You want', { quick: true });
  const big = new Words(side, { x: -1.35, y: 4.26, w: 2.7, h: 1.08 }),
    when = new Words(side, { x: -1.8, y: 3.44, w: 3.6, h: 0.3 }),
    speed = new Words(side, { x: -0.62, y: 2.5, w: 2.0, h: 0.28, fit: 'right' });
  marks(side, '<', '>', -1.68, 1.68, 4.58);
  const upDown = [new Words(side, { x: 1.5, y: 2.72, w: 0.24, h: 0.24, px: 160 }), new Words(side, { x: 1.5, y: 2.42, w: 0.24, h: 0.24, px: 160 })];
  upDown[0].set('^', { quick: true });
  upDown[1].set('v', { quick: true });
  const SAY = { 0.25: '¼ kg a week', 0.5: '½ kg a week', 0.75: '¾ kg a week', 1: '1 kg a week' };
  const fresh = (quick) => {
    const t = target(),
      d = arrival(me.kg, t.pace);
    when.set(me.goalKg >= me.kg ? 'Stay as you are' : d ? `by ${sayDate(d, d - Date.now() > 330 * 864e5 ? { month: 'long', year: 'numeric' } : undefined)}` : 'in your own time', { quick });
  };
  const to = new Scrub($('#to'), { min: 40, max: 80, step: 0.5, value: me.goalKg, px: 9, axis: 'x', label: 'Goal weight', text: (v) => `${kilo(v)} kilograms`, onInput: (v) => ((me.goalKg = v), big.set(`${kilo(v)} kg`, { quick: true }), fresh(true)) }),
    pace = new Scrub($('#pace'), { min: 0.25, max: 1, step: 0.25, value: me.pace, px: 46, axis: 'y', label: 'Pace', text: (v) => SAY[v], onInput: (v, first) => {
      me.pace = v;
      speed.set(SAY[v], { quick: true });
      fresh(true);
      if (!first) all.goal.again(0.5);
    } });
  pin($('#to'), side, () => [-A, 3.4, A, 6.2]);
  pin($('#pace'), side, () => [-A, 0, A, 3.3]);
  let at = 0;
  const top = (i) => [X + WIDE * (i + 0.5), high(me.pace, i), DEEP * 0.5 - A];
  all.goal = {
    hour: 'corner',
    enter() {
      this.here = true;
      to.range(Math.min(healthyKg(me.heightCm), me.kg), me.kg);
      to.set(clamp(me.goalKg, to.min, to.max));
      ball.join(3);
      ball.r.to = 0.2;
      fresh();
      this.again(1.0);
      show($('.foot', scenes.el()), true, { delay: 0.5 });
    },
    leave() {
      this.here = false;
      stop('down');
      ball.r.to = 0.3;
    },
    /** The ball goes down the stairs as fast as one wants to get there. */
    again(wait) {
      at = 0;
      door.open.to = 0;
      const step = () => {
        if (!this.here) return;
        if (at < N) {
          const i = at++;
          ball.go(top(i), { high: i ? 0.22 : 0.8, dur: i ? lerp(0.52, 0.24, me.pace) : 0.6, end: () => after('down', lerp(0.3, 0.05, me.pace), step) });
          if (i === N - 2) door.open.to = 1.5;
        } else if (at++ === N) ball.go([1.4, 0, -A - 0.35], { high: 0.4, dur: 0.5, end: () => ((ball.r.to = 0), after('down', 0.6, step)) });
        else {
          door.open.to = 0;
          ball.p = [top(0)[0], 5.2, top(0)[2]];
          ball.r.to = 0.2;
          at = 0;
          after('down', 0.35, step);
        }
      };
      ball.r.to = 0.2;
      after('down', wait, step);
    },
    tick(dt) {
      to.tick(dt);
      pace.tick(dt);
    },
    always(dt) {
      if (side.hidden) return;
      door.tick(dt);
      for (const { t, h, i } of steps) {
        h.to = high(me.pace, i);
        h.step(dt);
        t.off = h.v < 0.03;
        t.l = M4.mul(M4.move(X + WIDE * i, 0, 0), M4.size(WIDE, Math.max(0.02, h.v), DEEP));
      }
    },
  };
}

/* four shelves: the busier the week, the higher the ball bounces */
{
  const side = (sides.moves = new Side(0)),
    Y = [0.72, 1.92, 3.12, 4.32],
    UP = [0, 0.1, 0.3, 0.6],
    R = 0.18,
    shape = house.add(new Shape().ball(R, rgb('#FFF3E2'), 18), { kind: 2 });
  house.take(shape);
  new Words(side, { x: -1.2, y: 5.6, w: 2.4, h: 0.44 }).set('You move', { quick: true });
  const rows = ACTIVITY.map((x, i) => {
    side.add(new Shape().box([-1.74, Y[i], 0], [1.74, Y[i] + 0.11, 0.4], rgb(STONE), 'b'), { slide: 'out' });
    new Words(side, { x: -1.66, y: Y[i] + 0.27, w: 2.7, h: x.br.includes('<br>') ? 0.6 : 0.26, rows: x.br.includes('<br>') ? 2 : 1, fit: 'left' }).set(x.br.replace('<br>', '\n'), { quick: true });
    const t = house.again(shape, { l: M4.id() });
    side.things.push(t);
    const b = make(`<button type="button" class="hit" aria-label="${x.label}"></button>`);
    $('[data-step="moves"]').append(b);
    pin(b, side, () => [-1.8, Y[i] - 0.04, 1.8, Y[i] + 1.12]);
    b.onclick = () => (buzz(8), pick(i));
    return { t, b, i };
  });
  const pick = (i) => {
    if (all.moves.done) return;
    all.moves.done = true;
    me.activity = ACTIVITY[i].v;
    for (const r of rows) r.b.setAttribute('aria-pressed', r.i === i);
    all.moves.i = i;
    ball.r.to = 0.24;
    ball.go([1.36, Y[i] + 0.11, 0.24 - A], { high: 1.0, dur: 0.6, keep: UP[i] * 1.25 });
    after('moves', still.matches ? 0.5 : 1.5, () => scenes.name === 'moves' && scenes.next());
  };
  all.moves = {
    hour: 'low',
    i: -1,
    enter() {
      this.done = false;
      this.i = -1;
      ball.join(4);
      ball.r.to = 0.3;
      ball.go([0.2, 0, 1.3 - A], { high: 0.8, dur: 0.7 });
    },
    always(_, t) {
      if (side.hidden) return;
      for (const { t: o, i } of rows) {
        const h = UP[i],
          len = h ? 2 * Math.sqrt((2 * h) / 11) : 1,
          u = still.matches ? 0.5 : (t / len) % 1;
        o.off = i === this.i;
        o.l = M4.mul(M4.move(1.36, Y[i] + 0.11 + R + 4 * h * u * (1 - u), 0.2), M4.size(Math.max(0.001, side.face)));
      }
    },
  };
}

/* four openings with what one eats */
{
  const side = (sides.food = new Side(1, NICHES)),
    inside = niches(side),
    THINGS = { veg: [['rajma', 1], ['rice', 1]], egg: [['egg', 3]], nonveg: [['chicken', 1], ['roti', 2]], jain: [['curd', 1], ['banana', 1]] };
  new Words(side, { x: -1.2, y: 5.3, w: 2.4, h: 0.5 }).set('You eat', { quick: true });
  const bites = DIETS.map((d, i) => {
    const [x, y, w] = NICHES[i];
    new Words(side, { x, y: y - 0.52, w, h: 0.3 }).set(d.label, { quick: true });
    const b = new Bite(side, THINGS[d.v]);
    b.stand(x + w / 2, y, -0.24, 1.3, true);
    const btn = make(`<button type="button" class="hit" aria-label="${d.label}"></button>`);
    $('[data-step="food"]').append(btn);
    pin(btn, side, () => [x - 0.1, y - 0.6, x + w + 0.1, y + 1.45]);
    btn.onclick = () => (buzz(8), pick(i));
    return b;
  });
  const pick = (i) => {
    if (all.food.done) return;
    all.food.done = true;
    me.diet = DIETS[i].v;
    day.items.length = 0; // the example day follows from what one eats
    past.kg.length = 0;
    const [x, y, w] = NICHES[i];
    inside.forEach((t, k) => tween(t, 0.6, (u) => (t.glow = 0.12 + (k === i ? u * 0.5 : 0))));
    ball.r.to = 0.17;
    ball.go([x + w - 0.24, y, 0.02 - A], { high: 0.7, dur: 0.6 });
    bites[i].spin = 2.4;
    after('food', still.matches ? 0.5 : 1.35, () => scenes.name === 'food' && scenes.next());
  };
  all.food = {
    hour: 'low',
    enter() {
      this.done = false;
      ball.join(5);
      ball.r.to = 0.3;
      ball.go([0, 0, 1.3 - A], { high: 0.8, dur: 0.7 });
    },
    leave() {
      for (const b of bites) b.spin = 0;
      for (const t of inside) t.glow = 0.12;
    },
    always(dt) {
      if (!side.hidden) for (const b of bites) b.tick(dt);
    },
  };
}

/* what comes out */
{
  const side = (sides.target = new Side(2)),
    title = new Words(side, { x: -1.3, y: 5.2, w: 2.6, h: 0.48 }),
    big = new Words(side, { x: -1.78, y: 2.92, w: 3.56, h: 1.86, px: 280 }),
    line = new Words(side, { x: -1.3, y: 2.16, w: 2.6, h: 0.42 }),
    more = new Words(side, { x: -1.3, y: 1.5, w: 2.6, h: 0.27 });
  all.target = {
    hour: 'slant',
    enter() {
      const t = plan();
      title.set('Every day', { delay: 0.35 });
      big.set(fmt(t.kcal), { delay: 0.6, dur: 1.1 });
      line.set('calories', { delay: 1.2 });
      more.set(`and ${t.protein} g protein`, { delay: 1.5 });
      ball.join(6);
      ball.r.to = 0.3;
      ball.go([1.28, 0, 0.9 - A], { high: 1, dur: 0.8 });
      show($('.foot', scenes.el()), true, { delay: 1.4 });
    },
    back() {
      for (const w of [title, big, line, more]) w.set('');
      scenes.go('food');
    },
  };
}

/* ---------- the app ---------- */
/** In the four sections the ball waits at the foot of the screen: it is the button that adds food. */
function ballHome(quick) {
  const pose = wholeWall(),
    y = H - 56,
    g = ground(W / 2, y, 0.3, { ...pose }),
    p = [g[0], 0, g[2]];
  ball.join(0, true);
  ball.r.to = (34 * g[3] * 2 * pose.tx) / W;
  ball.plus.to = 1;
  if (quick) {
    ball.r.jump(ball.r.to);
    ball.p = [p[0], ball.r.to, p[2]];
    ball.floor = 0;
  } else if (Math.hypot(ball.p[0] - p[0], ball.p[2] - p[2]) > 0.05 || ball.floor) ball.go(p, { high: 0.9, dur: 0.75 });
}

/* today: the light on the wall is what is left */
{
  const side = (sides.today = new Side(0));
  ledge(side);
  const big = new Words(side, { x: -1.78, y: 3.72, w: 3.56, h: 1.78, px: 280 }),
    line = new Words(side, { x: -1.5, y: 2.82, w: 3, h: 0.36 }),
    more = new Words(side, { x: -1.5, y: 2.34, w: 3, h: 0.25 }),
    shelf = new Map(), // key of what was eaten → { bite, btn }
    lit = () => {
      const share = left() / plan().kcal;
      return share > 0.995 ? 9 : lerp(STEP.top - 0.02, TALL, clamp(share, 0, 1)) - (share < 0 ? 0.7 : 0);
    };
  let picked = null;
  const say = (quick) => {
    if (picked) {
      big.set(fmt(picked.kcal), { quick });
      line.set(picked.name.length > 24 ? twoLines(picked.name)[0] : picked.name, { quick });
      more.set(`${Math.round(picked.p)} g protein`, { quick });
      return;
    }
    const l = left();
    big.set(fmt(Math.abs(l)), { quick });
    line.set(l < 0 ? 'over today' : 'left today', { quick });
    more.set(proteinLeft() ? `${proteinLeft()} g protein to go` : 'Protein is done', { quick });
  };
  /** Everything eaten today side by side, breakfast on the left. */
  const arrange = (drop = []) => {
    for (const [key, s] of shelf)
      if (!day.items.some((x) => x.key === key)) {
        s.bite.s.to = 0;
        s.btn.remove();
        shelf.delete(key);
        after(s, 0.4, () => s.bite.free());
      }
    const n = day.items.length,
      front = n <= 3 ? n : Math.ceil(n / 2),
      size = clamp(1.5 - (front - 2) * 0.17, 0.62, 1.4);
    day.items.forEach((item, i) => {
      let s = shelf.get(item.key);
      const isNew = !s;
      if (!s) {
        const btn = make('<button type="button" class="hit"></button>');
        $('#shelf').append(btn);
        s = { bite: new Bite(side, looksOf(item)), btn };
        shelf.set(item.key, s);
        const mine = s;
        pin(btn, side, () => (picked ? null : mine.box));
        btn.onclick = () => (buzz(8), all.today.pick(day.items.find((x) => x.key === item.key)));
      }
      s.btn.setAttribute('aria-label', `${item.name}, ${item.kcal} calories`);
      s.bite.wear(looksOf(item));
      const row = i < front ? 0 : 1,
        inRow = row ? n - front : front,
        j = row ? i - front : i,
        gap = Math.min(1.24, 3.4 / inRow),
        x = (j - (inRow - 1) / 2) * gap,
        [y, z] = row ? [STEP.top, 0.18] : [STEP.low, 0.68];
      s.box = [x - gap / 2, y - (row ? 0 : 0.14), x + gap / 2, y + 0.62, z];
      s.home = [x, y, z, row ? size * 0.92 : size];
      s.bite.full = s.home[3];
      if (picked?.key === item.key) return;
      s.bite.stand(...s.home, isNew);
      if (isNew && drop.includes(item.key)) s.bite.fall(3.4, 0.15 + drop.indexOf(item.key) * 0.16);
    });
  };
  all.today = {
    hour: 'day',
    enter(_, { drop = [] } = {}) {
      pretend();
      this.done(true);
      arrange(drop);
      say();
      ballHome();
    },
    leave() {
      if (picked) this.done(true);
      show(undo, false);
    },
    level: lit,
    pick(item) {
      if (picked || !item) return;
      picked = item;
      const { bite } = shelf.get(item.key);
      bite.stand(0, 1.2, 1.6, 2.1);
      bite.spin = 0.9;
      say();
      $('#many').textContent = this.amount(item);
      show($('#one'), true, { delay: 0.1 });
      show(nav, false);
      plus.hidden = true;
      show(undo, false);
      ball.plus.to = 0;
      ball.go([3.2, 0, 2.0], { high: 0.4, dur: 0.6 });
      stand({ E: 3.9, R: 7.0 });
    },
    amount: (item) => (item.n % 1 ? (item.n > 1 ? `${Math.floor(item.n)}½` : '½') : item.n),
    step(d) {
      const n = clamp(picked.n + d * (picked.n + d < 1 || picked.n < 1 ? 0.5 : 1), 0.5, 12);
      if (n === picked.n) return;
      picked = change(picked, n);
      shelf.get(picked.key).bite.wear(looksOf(picked));
      shelf.get(picked.key).bite.s.vel = 3;
      $('#many').textContent = this.amount(picked);
      arrange();
      say(true);
    },
    throwOut() {
      const item = picked;
      remove(item);
      this.done();
      undoLine(undo, `${item.name} removed`, () => {
        putBack();
        arrange([item.key]);
        say();
      });
    },
    done(quick) {
      if (picked) {
        const s = shelf.get(picked.key);
        if (s) {
          s.bite.spin = 0;
          s.bite.stand(...s.home);
        }
      }
      picked = null;
      arrange();
      if (!quick) say();
      show($('#one'), false);
      if (quick) return;
      show(nav, true);
      plus.hidden = false;
      ballHome();
      stand(wholeWall());
    },
    back: null,
    /** A tap on the wall puts things back. */
    tap() {
      if (picked) this.done();
    },
    always(dt) {
      if (!side.hidden || shelf.size) for (const { bite } of shelf.values()) bite.tick(dt);
    },
    get busy() {
      return !!picked;
    },
  };
  press('[data-amount]', (b) => all.today.step(+b.dataset.amount));
  press('[data-remove]', () => all.today.throwOut());
  press('#ok', () => all.today.done());
}

/* meals: what fits into the rest of the day, each dish in its own opening, in the light of its hour */
{
  const side = (sides.meals = new Side(1, NICHES)),
    inside = niches(side),
    title = new Words(side, { x: -1.3, y: 5.32, w: 2.6, h: 0.66 }),
    arrows = marks(side, '<', '>', -1.66, 1.66, 5.47),
    LIGHTS = ['morning', 'noon', 'late', 'dusk'],
    slots = NICHES.map(([x, y, w], i) => {
      const s = { name: new Words(side, { x: x - 0.06, y: y - 0.42, w: w + 0.12, h: 0.235 }), kcal: new Words(side, { x, y: y - 0.74, w, h: 0.2 }), info: new Words(side, { x: x - 0.02, y: y - 0.8, w: w + 0.04, h: 0.26, rows: 2, px: 420 }), btn: make('<button type="button" class="hit"></button>') };
      $('#niches').append(s.btn);
      pin(s.btn, side, () => (all.meals.near < 0 ? [x - 0.12, y - 0.8, x + w + 0.12, y + 1.5] : null));
      s.btn.onclick = () => (buzz(8), all.meals.look(i));
      return s;
    }),
    turns = ['Earlier meal', 'Later meal'].map((label, i) => {
      const b = make(`<button type="button" class="hit" aria-label="${label}"></button>`);
      $('#niches').append(b);
      pin(b, side, () => (all.meals.near < 0 ? (i ? [0.5, 5.0, 2, 6.3] : [-2, 5.0, -0.5, 6.3]) : null));
      b.onclick = () => (buzz(8), all.meals.meal((all.meals.m + (i ? 1 : 3)) % 4));
      return b;
    });
  vis(arrows, true);
  void turns;
  all.meals = {
    near: -1,
    m: 3,
    get hour() {
      return LIGHTS[this.m];
    },
    enter() {
      pretend();
      this.near = -1;
      this.meal(nextMeal(), true);
      ballHome();
      show($('#near'), false);
    },
    leave() {
      if (this.near >= 0) this.far(true);
    },
    meal(m, first) {
      const was = this.m;
      this.m = m;
      title.set(MEALS[m]);
      shine(LIGHTS[m], 1.1);
      this.list = dishesFor(m).slice(0, 4);
      slots.forEach((s, i) => {
        const dish = this.list[i];
        s.btn.hidden = !dish;
        if (first && was === m && s.dish === dish && s.bite) return;
        s.dish = dish;
        const old = s.bite;
        if (old) {
          old.s.to = 0;
          after(old, 0.35, () => old.free());
        }
        s.name.set(dish ? twoLines(dish[0])[0] : '', { delay: i * 0.05 });
        s.kcal.set(dish ? `${fmt(dish[1][0])} calories` : '', { delay: 0.1 + i * 0.05 });
        if (!dish) return void (s.bite = null);
        const [x, y, w] = NICHES[i];
        s.btn.setAttribute('aria-label', `${dish[0]}, ${dish[1][0]} calories`);
        s.bite = new Bite(side, looksOf({ food: { dish: true, parts: dish[2] } }));
        s.bite.full = 1.38;
        s.bite.stand(x + w / 2 - 0.04, y, -0.2, 1.38, true);
        s.bite.fall(0.7, 0.12 + i * 0.07);
      });
    },
    look(i) {
      const was = this.near,
        dish = this.list[i];
      if (!dish) return;
      if (was >= 0) {
        slots[was].bite.spin = 0;
        slots[was].info.set('');
      }
      this.near = i;
      const [x, y, w] = NICHES[i];
      stand(close(x + w / 2, y + 0.42, 1.74, 0.4));
      const more = twoLines(dish[0])[1];
      slots.forEach((s, k) => vis([s.kcal], k !== i));
      slots[i].info.set(`${more ? `${more}\n` : ''}${fmt(dish[1][0])} calories, ${Math.round(dish[1][1])} g protein`, { delay: 0.2 });
      slots[i].bite.spin = 0.8;
      inside.forEach((t, k) => tween(t, 0.6, ((a) => (u) => (t.lamp = lerp(a, k === i ? 0.35 : 0, u)))(t.lamp || 0)));
      $('#dname').textContent = dish[0];
      $('#dnums').textContent = `${fmt(dish[1][0])} calories, ${Math.round(dish[1][1])} g protein`;
      show($('#near'), true, { delay: was < 0 ? 0.35 : 0 });
      show(back, true, { delay: 0.3 });
      show(nav, false);
      plus.hidden = true;
      ball.plus.to = 0;
      ball.r.to = 0;
    },
    far(quick) {
      if (this.near >= 0) {
        slots[this.near].bite.spin = 0;
        slots[this.near].info.set('');
      }
      vis(slots.map((s) => s.kcal), true);
      this.near = -1;
      for (const t of inside) tween(t, 0.4, ((a) => (u) => (t.lamp = a * (1 - u)))(t.lamp || 0));
      show($('#near'), false);
      show(back, false);
      if (quick) return;
      stand(wholeWall());
      show(nav, true, { delay: 0.2 });
      plus.hidden = false;
      ballHome();
    },
    back() {
      this.far();
    },
    get busy() {
      return this.near >= 0;
    },
    swipe(d) {
      const n = this.list.length;
      this.look((this.near + d + n) % n);
    },
    eat() {
      const item = fromDish(this.list[this.near], this.m);
      slots[this.near].bite.s.to = 0;
      this.m = -1; // these dishes were chosen for what was left before
      add([item]);
      day.items.sort((a, b) => a.meal - b.meal);
      scenes.go('today', { drop: [item.key] });
    },
    always(dt) {
      if (side.hidden) return;
      for (const s of slots) s.bite?.tick(dt);
      for (const t of inside) t.glow = 0.12 + hour.glow + (t.lamp || 0);
    },
  };
  $('#eat').onclick = () => (buzz(12), all.meals.eat());
}

/* add: one looks down at the thali */
{
  const field = $('#type'),
    spread = $('#spread'),
    put = $('#put'),
    side = sides.today,
    thali = side.add(new Shape().turn([[0, 0], [1.12, 0], [1.2, 0.03], [1.24, 0.13], [1.27, 0.14], [1.27, 0.155], [1.21, 0.155], [1.16, 0.05], [1.06, 0.035], [0, 0.035]], rgb('#E3A03A'), 72), { kind: 3 }),
    grid = [],
    plate = new Map(); // id → Bite
  let list = [],
    tray = [0, 0, 1],
    tall = 0;
  const cells = () => {
    const pose = over(),
      rows = H < 720 ? 3 : 4,
      top = 128,
      foot = H - 300,
      high = Math.min(112, (foot - top) / rows);
    list = usual(rows * 3);
    if (grid.length !== list.length || grid.some((g, i) => g.f !== list[i])) {
      for (const g of grid) {
        g.bite.free();
        g.btn.remove();
      }
      grid.length = 0;
      for (const f of list) {
        const btn = make(`<button type="button" class="hit">${f.name.replace(' sabzi', '').replace(' curry', '')}</button>`),
          g = { f, btn, bite: new Bite(side, [[f.id, 1]]) };
        btn.setAttribute('aria-label', f.name);
        spread.append(btn);
        btn.onclick = () => (buzz(8), more(f));
        grid.push(g);
      }
    }
    grid.forEach((g, i) => {
      const x = (((i % 3) + 0.5) * (W - 16)) / 3 + 8,
        y = top + (Math.floor(i / 3) + 0.5) * high,
        p = ground(x, y - 6, 0, pose);
      Object.assign(g, { x, y });
      g.bite.full = ((high * 0.7) / 0.74 / W) * 2 * pose.tx * p[3];
      g.bite.stand(p[0], 0, p[2] + A, g.bite.full, true);
      lay(g.btn, x - (W - 16) / 6, y - high / 2, (W - 16) / 3, high);
    });
    const p = ground(W / 2, H - 196, 0, pose);
    tall = ((172 * 2) / W) * pose.tx * p[3] * 0.5;
    tray = [p[0], p[2] + A, Math.min(tall, (((W - 40) / W) * pose.tx * p[3]) / 1.27) / 1.0];
    thali.l = M4.mul(M4.move(tray[0], 0, tray[1]), M4.size(tray[2] * 0.94));
  };
  /** What stands on the thali follows from the text. */
  const serve = () => {
    const { found, rest } = read(field.value);
    for (const [id, b] of plate)
      if (!found.some((x) => x.food.id === id)) {
        b.s.to = 0;
        plate.delete(id);
        after(b, 0.35, () => b.free());
      }
    const n = found.length;
    found.forEach(({ food: f, n: m }, i) => {
      let b = plate.get(f.id);
      const turn = (i / Math.max(1, n)) * 2 * Math.PI - Math.PI / 2 + (n === 2 ? Math.PI / 2 : 0),
        far = n === 1 ? 0 : (n < 4 ? 0.52 : 0.68) * tray[2],
        s = tray[2] * (n === 1 ? 1.25 : n < 4 ? 0.92 : n < 6 ? 0.74 : 0.58),
        p = [tray[0] + Math.cos(turn) * far, 0.04 * tray[2], tray[1] + Math.sin(turn) * far];
      const looks = [[f.id, m]];
      if (!b) {
        b = new Bite(side, looks);
        plate.set(f.id, b);
        const g = grid.find((x) => x.f === f);
        if (g) b.stand(g.bite.x.v, 0.02, g.bite.z.v, g.bite.full, true);
        else b.stand(p[0], 0.02, p[2] - 3, s, true);
        b.y.vel = 9;
        after(b.y, 0.32, () => buzz(7));
      } else if (b.n !== m) b.s.vel = 4;
      b.n = m;
      b.wear(looks);
      b.stand(...p, s);
    });
    for (const g of grid) {
      const m = found.find((x) => x.food === g.f);
      g.btn.setAttribute('aria-pressed', !!m);
    }
    const kcal = found.reduce((a, x) => a + Math.round(x.food.kcal * x.n), 0);
    put.textContent = `Add ${fmt(kcal)} calories`;
    show(put, n > 0);
    all.add.found = found;
    const hints = like(rest).filter((f) => !found.some((x) => x.food === f));
    all.add.hint = hints[0];
  };
  const more = (f) => {
    const { found, rest } = read(field.value),
      same = found.find((x) => x.food === f);
    if (same) same.n = same.n < 1 ? 1 : same.n + 1;
    else found.push({ food: f, n: 1 });
    void rest;
    write(found);
  };
  const write = (found) => {
    field.value = found.map((x) => (x.n === 1 ? x.food.name.toLowerCase() : count(x.food, x.n))).join(', ');
    serve();
  };
  field.addEventListener('input', serve);
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (all.add.hint) more(all.add.hint);
    field.blur();
  });
  put.onclick = () => (buzz(12), all.add.done());
  all.add = {
    hour: 'day',
    found: [],
    level: () => 12,
    enter() {
      pretend();
      field.value = '';
      cells();
      for (const g of grid) {
        g.bite.s.jump(0);
        after(g.bite, 0.25 + Math.random() * 0.25, () => (g.bite.s.to = g.bite.full));
      }
      serve();
      this.off(false);
      ball.r.to = 0;
      show(back, true, { delay: 0.4 });
    },
    size() {
      cells();
      serve();
    },
    off(on) {
      thali.off = on;
      for (const g of grid) if (on) g.bite.s.jump(0);
    },
    leave() {
      field.blur();
      for (const [, b] of plate) b.free();
      plate.clear();
      after('spread', 0.5, () => this.off(scenes.name !== 'add'));
    },
    done() {
      const items = this.found.map((x) => portion(x.food, x.n, nextMeal()));
      add(items);
      scenes.go('today', { drop: items.map((x) => x.key) });
    },
    back() {
      scenes.go(scenes.before && ['today', 'meals', 'train', 'progress'].includes(scenes.before) ? scenes.before : 'today');
    },
    get busy() {
      return true;
    },
    always(dt) {
      if (thali.off) return;
      for (const g of grid) g.bite.tick(dt);
      for (const b of plate.values()) b.tick(dt);
    },
  };
  all.add.off(true);
}

/* train: every set is one step up the wall */
{
  const side = (sides.train = new Side(2)),
    N = 5,
    title = new Words(side, { x: -1.78, y: 5.42, w: 3.56, h: 0.46 }),
    big = new Words(side, { x: -1.36, y: 3.98, w: 2.72, h: 1.16, px: 260 }),
    under = new Words(side, { x: -1.2, y: 3.02, w: 2.4, h: 0.38 }),
    legs = new Words(side, { x: -1.72, y: 4.42, w: 3.44, h: 1.5, px: 280 }),
    rows = [0, 1, 2, 3].map((i) => [new Words(side, { x: -1.72, y: 3.36 - i * 0.52, w: 2.5, h: 0.27, fit: 'left', wide: 50 }), new Words(side, { x: 0.72, y: 3.36 - i * 0.52, w: 1.0, h: 0.27, fit: 'right', wide: 50 })]),
    arrows = marks(side, '<', '>', -1.66, 1.66, 4.4),
    arrows2 = marks(side, '<', '>', -1.3, 1.3, 3.06, 0.3),
    HIGH = 0.4,
    steps = Array.from({ length: N }, (_, i) => {
      const nr = new Words(side, { x: -0.3, y: 0.09, w: 0.6, h: 0.22, hex: DARK, px: 300 });
      nr.set(i + 1, { quick: true });
      nr.thing.slide = 'out';
      return { nr, t: side.add(new Shape().box([-0.5, 0, -0.9], [0.5, 1, 0], rgb('#F0B53F'), 'b'), { slide: 'out' }), out: new Spring(0, 1.5, 0.8), x: 0, y: 0, w: 0.6 };
    }),
    begin = $('#begin'),
    stopIt = $('#leave');
  let mode = 'list',
    goesOn = 0;
  const kgs = new Scrub($('#wkg'), { min: 2.5, max: 250, step: 2.5, value: 60, px: 16, axis: 'x', label: 'Weight', text: (v) => `${v} kilograms`, onInput: (v, first) => {
      if (mode !== 'set') return;
      move().kg = v;
      if (!first) big.set(`${v} kg`, { quick: true });
    } }),
    reps = new Scrub($('#wreps'), { min: 1, max: 30, step: 1, value: 8, px: 16, axis: 'x', label: 'Reps', text: (v) => `${v} reps`, onInput: (v, first) => {
      if (mode !== 'set') return;
      move().reps = v;
      if (!first) under.set(`${v} reps`, { quick: true });
    } });
  vis([...arrows, ...arrows2], false);
  pin($('#wkg'), side, () => [-A, 3.76, A, 5.3]);
  pin($('#wreps'), side, () => [-A, 3.0, A, 3.72]);
  /** The stairs of one exercise: as many steps as it has sets. */
  const stairs = () => {
    const n = move().sets;
    steps.forEach((s, i) => {
      s.x = -1.38 + (i * 2.76) / Math.max(1, n - 1);
      s.y = 0.16 + i * (1.6 / Math.max(1, n - 1));
      s.w = n < 4 ? 0.92 : 0.8;
      s.off = i >= n;
    });
  };
  const onto = (i, opt) => ball.go([steps[i].x, steps[i].y + HIGH, 0.44 - A], opt);
  const text = (o) => {
    title.set(o.title || '');
    big.set(o.big || '', { quick: o.quick });
    under.set(o.under || '');
    legs.set(o.legs || '');
    rows.forEach(([a, b], i) => {
      a.set(o.rows?.[i]?.[0] || '', { delay: i * 0.08 });
      b.set(o.rows?.[i]?.[1] || '', { delay: 0.05 + i * 0.08 });
    });
    vis([...arrows, ...arrows2], mode === 'set');
    $('#wkg').hidden = $('#wreps').hidden = mode !== 'set';
  };
  all.train = {
    hour: 'late',
    enter() {
      pretend();
      if (mode === 'set' || mode === 'rest') return this.show();
      startWorkout();
      mode = 'list';
      this.show();
    },
    leave() {
      stop('rest');
    },
    show() {
      const on = mode === 'set' || mode === 'rest';
      show(nav, !on);
      plus.hidden = on;
      show(stopIt, on);
      $('#trainfoot').classList.toggle('high', !on);
      if (mode === 'list') {
        for (const s of steps) s.out.to = 0;
        text({ legs: 'Legs', rows: gym.moves.map((m) => [m.name, `${m.sets} × ${m.reps}`]) });
        begin.textContent = 'Start';
        ballHome();
      } else if (mode === 'set') {
        stairs();
        steps.forEach((s, i) => (s.out.to = !s.off && i <= gym.set ? 1 : 0));
        text({ title: move().name, big: `${move().kg} kg`, under: `${move().reps} reps` });
        kgs.set(move().kg);
        reps.set(move().reps);
        begin.textContent = gym.set + 1 === move().sets ? 'Last set done' : `Set ${gym.set + 1} done`;
        ball.plus.to = 0;
        ball.r.to = 0.25;
        ball.join(2);
        after('climb', 0.3, () => onto(gym.set, { high: 0.7, dur: 0.6 }));
      } else if (mode === 'over') {
        for (const s of steps) s.out.to = 0;
        const kg = gym.moves.reduce((a, m) => a + m.sets * m.reps * m.kg, 0);
        text({ title: 'Legs are done', big: fmt(kg), under: 'kg lifted' });
        begin.textContent = 'Close';
        ballHome();
      }
      show($('#trainfoot'), true);
    },
    press() {
      if (mode === 'list') {
        mode = 'set';
        return this.show();
      }
      if (mode === 'over') {
        mode = 'list';
        startWorkout();
        return this.show();
      }
      if (mode === 'rest') return this.go();
      // a set is done
      const was = gym.set,
        rest = move().rest,
        next = setDone();
      buzz(14);
      onto(was, { high: 0.8, dur: 0.55 });
      if (next === 'end') {
        mode = 'over';
        return void after('climb', 0.7, () => this.show());
      }
      mode = 'rest';
      goesOn = rest;
      if (next === 'move') for (const s of steps) s.out.to = 0;
      if (next === 'move') {
        ball.go([0, 0, 1.0 - A], { high: 0.6, dur: 0.6 });
        after('climb', 0.5, stairs);
      }
      text({ title: next === 'move' ? `Next: ${move().name}` : move().name, big: clock(goesOn), under: 'rest' });
      begin.textContent = 'Skip rest';
    },
    /** The rest is over. */
    go() {
      mode = 'set';
      this.show();
    },
    out() {
      mode = 'list';
      startWorkout();
      this.show();
    },
    get busy() {
      return mode === 'set' || mode === 'rest';
    },
    tick(dt) {
      kgs.tick(dt);
      reps.tick(dt);
      if (mode !== 'rest') return;
      const total = goesOn_total();
      goesOn = Math.max(0, goesOn - dt * REST_SPEED);
      big.set(clock(goesOn), { quick: true });
      // the next step comes out of the wall while one rests
      steps[gym.set].out.to = 1 - goesOn / total;
      if (goesOn > 0) return;
      buzz(30);
      this.go();
    },
    always(dt) {
      if (side.hidden) return;
      for (const s of steps) {
        s.out.step(dt);
        s.t.off = s.off || s.out.v < 0.01;
        s.t.l = M4.mul(M4.move(s.x, s.y, 0.86 * s.out.v), M4.size(s.w, HIGH, 1));
        s.nr.thing.off = s.t.off || s.out.v < 0.05;
        s.nr.thing.l = M4.move(s.x, s.y, 0.86 * s.out.v + 0.004);
      }
    },
  };
  const goesOn_total = () => (gym.set ? move().rest : gym.moves[gym.at - 1]?.rest || 90);
  begin.onclick = () => (buzz(10), all.train.press());
  stopIt.onclick = () => (buzz(8), all.train.out());
}
const REST_SPEED = 8; // a rest goes by eight times as fast here

/* progress: the weeks as stairs down to the red door */
{
  const HOLE = [1.06, 0, 0.7, 0.86],
    side = (sides.progress = new Side(3, [HOLE], 0.7)),
    N = 14, // six weeks, three days to a step; or two weeks of food
    X = -1.86,
    WIDE = 2.74 / N,
    DEEP = 0.55,
    TAG = $('#tag');
  doorway(side, HOLE);
  const door = new Door(side, HOLE, RED, 1),
    bars = Array.from({ length: N }, () => ({ t: unit(side, '#E3A877', { slide: 'out' }), h: new Spring(0.02, 1.5, 0.8) })),
    big = new Words(side, { x: -1.78, y: 4.62, w: 3.56, h: 1.24, px: 280 }),
    line = new Words(side, { x: -1.78, y: 3.72, w: 3.56, h: 0.28, wide: 75 }),
    more = new Words(side, { x: -1.78, y: 3.28, w: 3.56, h: 0.24, wide: 75 }),
    goal = new Words(side, { x: HOLE[0] + 0.1, y: 0.62, w: HOLE[2] - 0.2, h: 0.24, hex: LIGHT, px: 400, z: 0.02 }),
    run = house.add(new Shape().ball(1, rgb(RED), 22), { kind: 2, l: M4.id() });
  house.take(run);
  const runner = house.again(run, { l: M4.id() });
  side.things.push(runner);
  door.tick(0.001);
  const TABS = {
    kg: { from: () => Array.from({ length: N }, (_, i) => past.trend[DAYS - 1 - 3 * (N - 1 - i)]), big: () => `${one(now())} kg`, line: () => (lostSoFar() > 0 ? `${one(lostSoFar())} kg lighter in six weeks` : 'the same as six weeks ago'), more: () => (arrival() ? `${kilo(me.goalKg)} kg around ${sayDate(arrival())}` : 'You’re at your goal'), low: () => Math.min(me.goalKg, now() - 1) - 0.6, top: () => past.trend[0] + 0.2, at: (v) => `${one(v)} kg`, day: (i) => sayDate(dateOf(DAYS - 1 - 3 * (N - 1 - i)), { day: 'numeric', month: 'short' }), last: 'Today' },
    kcal: { from: () => past.kcal.slice(-14), big: () => fmt(Math.round(past.kcal.slice(-8, -1).reduce((a, b) => a + b, 0) / 70) * 10), line: () => 'calories a day this week', more: () => `Your target is ${fmt(plan().kcal)}`, low: () => 0, top: () => plan().kcal * 1.3, at: (v) => fmt(v), day: (i) => sayDate(dateOf(DAYS - 14 + i), { day: 'numeric', month: 'short' }), last: 'Today' },
    lift: { from: () => Array.from({ length: N }, (_, i) => past.lift[Math.round((i * 11) / (N - 1))]), big: () => `${past.lift.at(-1)} kg`, line: () => 'on the barbell squat', more: () => `${past.lift.at(-1) - past.lift[0]} kg more in six weeks`, low: () => past.lift[0] - 14, top: () => past.lift.at(-1) + 2, at: (v) => `${v} kg`, day: (i) => sayDate(dateOf(Math.round((i / (N - 1)) * (DAYS - 1))), { day: 'numeric', month: 'short' }), last: 'Now' },
  };
  const P = { tab: TABS.kg, values: [], u: 1, grown: 1, x: new Spring(0.9, 2.4, 0.9), y: new Spring(1, 2.6, 0.75), r: new Spring(0, 2, 0.7) };
  const index = (i) => Math.min(P.values.length - 1, Math.floor((i / N) * P.values.length)),
    high = (v) => lerp(0.32, 2.3, clamp((v - P.tab.low()) / (P.tab.top() - P.tab.low()), 0, 1)),
    set = (tab, quick) => {
      P.tab = TABS[tab];
      P.values = P.tab.from();
      for (const b of $$('[data-show]')) b.setAttribute('aria-selected', b.dataset.show === tab);
      big.set(P.tab.big(), { quick });
      line.set(P.tab.line(), { quick, delay: 0.1 });
      more.set(P.tab.more(), { quick, delay: 0.2 });
      goal.set(tab === 'kg' ? kilo(me.goalKg) : '', { quick });
      P.u = 1;
    },
    column = () => Math.min(N - 1, Math.floor(P.u * N));
  const always = (dt) => {
    if (side.hidden) return;
    door.tick(dt);
    bars.forEach(({ t, h }, i) => {
      h.to = P.values.length && i / N <= P.grown ? high(P.values[index(i)]) : 0.02;
      h.step(dt);
      t.off = h.v < 0.03;
      t.l = M4.mul(M4.move(X + WIDE * i, 0, 0), M4.size(WIDE, Math.max(0.02, h.v), DEEP));
    });
    P.r.step(dt);
    const c = Math.min(column(), Math.max(0, Math.floor(P.grown * N) - 1));
    P.x.to = X + WIDE * (c + 0.5);
    P.x.step(dt);
    const on = clamp(Math.floor((P.x.v - X) / WIDE), 0, N - 1);
    P.y.to = Math.max(bars[on].h.v, bars[Math.max(0, on - 1)].h.v * 0.5 + bars[on].h.v * 0.5);
    P.y.step(dt);
    runner.off = P.r.v < 0.01;
    const r = Math.max(0.001, P.r.v * side.face);
    runner.l = M4.mul(M4.move(P.x.v, Math.max(P.y.v, bars[on].h.v) + r, DEEP * 0.6), M4.size(r));
  };
  const tabs = $('.tabs'),
    drawTag = () => {
      const i = index(column()),
        n = P.values.length - 1,
        under = bars.filter((_, k) => Math.abs(X + WIDE * (k + 0.5) - P.x.v) < 0.62).map((b) => b.h.v + 0.06), // it may not lie on the stairs beside it
        [x, y] = onScreen(M4.at(side.base, [P.x.v, Math.max(P.y.v + 2 * P.r.v + 0.1, ...under), DEEP * 0.6]).slice(0, 3));
      TAG.textContent = i === n ? `${P.tab.last}, ${P.tab.at(P.values[i])}` : `${P.tab.day(i)}, ${P.tab.at(P.values[i])}`;
      const w = TAG.offsetWidth;
      TAG.style.transform = `translate(${clamp(x - w / 2, 20, W - w - 20).toFixed(1)}px,${(y - 30).toFixed(1)}px)`;
    };
  all.progress = {
    hour: 'clear',
    enter() {
      pretend();
      past.kcal[DAYS - 1] = eaten();
      P.grown = 1;
      P.r.to = 0.15;
      set('kg');
      ballHome();
      show(tabs, true, { delay: 0.2 });
      show(TAG, true, { delay: 0.5 });
    },
    always(dt) {
      if (scenes.name !== 'later') always(dt);
    },
    show: set,
    down(x, y) {
      const [, top] = onScreen(M4.at(side.base, [0, 3.5, DEEP]).slice(0, 3)),
        [, foot] = onScreen(M4.at(side.base, [0, -0.3, DEEP]).slice(0, 3));
      this.held = y > top && y < foot;
      if (this.held) this.move(0, 0, x);
      return this.held;
    },
    move(_dx, _dy, x) {
      const [x0] = onScreen(M4.at(side.base, [X, 1, DEEP]).slice(0, 3)),
        [x1] = onScreen(M4.at(side.base, [X + WIDE * N, 1, DEEP]).slice(0, 3)),
        was = index(column());
      P.u = clamp((x - x0) / (x1 - x0), 0, 1);
      if (index(column()) !== was) buzz(3);
    },
    tick() {
      drawTag();
    },
  };
  $('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-show]');
    if (!b) return;
    buzz(6);
    set(b.dataset.show);
  });

  /* six weeks go by: the sun runs over the courtyard, one time a week */
  all.later = {
    hour: 'morning',
    enter() {
      pretend();
      P.tab = TABS.kg;
      P.values = P.tab.from();
      P.u = 1;
      P.grown = 0;
      P.r.to = 0.15;
      line.set('Six weeks later', { quick: false });
      more.set('');
      goal.set(kilo(me.goalKg));
      show(tabs, false);
      TAG.hidden = true;
      TAG._on = false;
      ball.join(7);
      ball.r.to = 0;
      const days = structuredClone(HOURS.clear);
      let week = -1;
      tween('weeks', still.matches ? 0.01 : 3.3, (x) => {
        P.grown = x;
        const i = Math.min(DAYS - 1, Math.floor(x * DAYS));
        big.set(`${one(past.trend[i])} kg`, { quick: true });
        if (still.matches) return;
        const u = (x * 6) % 1,
          w = Math.floor(x * 6),
          up = Math.sin(u * Math.PI);
        if (w !== week) buzz(5);
        week = w;
        const dayLight = blend(blend(HOURS.night, HOURS.dusk, smooth(0, 0.25, up)), days, smooth(0.2, 0.7, up));
        hour = x > 0.985 ? dayLight : { ...dayLight, az: lerp(-1.3, 1.3, u), alt: 0.1 + 0.75 * up, flank: TALL * 0.9, leaf: 0.4 * up, glow: 0 };
      }, { delay: still.matches ? 0 : 0.7, curve: (x) => x, end: () => after('go', still.matches ? 1.2 : 0.5, () => scenes.name === 'later' && scenes.go('today')) });
    },
    leave() {
      stop('weeks');
      P.grown = 1;
    },
    always,
  };
}

/* ---------- from one screen to the next ---------- */
const MAIN = ['today', 'meals', 'train', 'progress'];
function walk(was, name, opt, enter) {
  const main = MAIN.includes(name),
    s = all[name],
    d = turnTo(name),
    first = !was;
  dress.now = first;
  dress();
  if (first || (opt.jump && still.matches)) {
    cam.yaw.jump(cam.yaw.to);
    dress.now = true; // no turning, so nobody sees the walls change
    dress();
  }
  stand(name === 'add' ? over() : wholeWall(), first);
  if (s.hour && name !== 'later') shine(s.hour, first ? 0 : 1.2);
  show(nav, main && !(name === 'train' && all.train.busy), { delay: 0.3 });
  plus.hidden = !main;
  if (!main) ball.plus.to = 0;
  show(back, (['you', 'body', 'goal', 'moves', 'food', 'target'].includes(name) || name === 'add') && !first, { delay: 0.35 });
  if (name !== 'today') show($('#one'), false);
  show(undo, false);
  if (name !== 'launch') {
    stop('rise');
    from.to = -6;
    if (was === 'launch' || !was) from.jump(-6);
  }
  if (was && was !== 'launch' && Math.abs(d) && !still.matches) after('enter', opt.swipe ? 0.05 : 0.16, enter);
  else enter();
}
const scenes = new Scenes(all, walk);

/* ---------- hands ---------- */
let pull = 0;
const hits = 'input,label,[role="slider"],#nav,#plus,#back,.foot,.one,.undo,.tabs,.near,.leave';
drag(stage, {
  start: (e, x, y) => {
    if (e.target.closest(hits)) return false;
    pull = 0;
    scenes.now?.down?.(x, y);
  },
  move: (dx, dy, x, y, far) => {
    const s = scenes.now;
    if (s.held) return s.move(dx, dy, x, y, far);
    pull += dx;
    if (scenes.moving || far < 8) return;
    if (MAIN.includes(scenes.name) && !s.busy) cam.yaw.jump(-spot * QUARTER + clamp(pull / W, -1, 1) * 0.95);
  },
  end: (vx) => {
    const s = scenes.now;
    if (s?.held) return void (s.held = false);
    const go = Math.abs(pull) > W * 0.22 || Math.abs(vx) > 420 ? -Math.sign(Math.abs(vx) > 420 ? vx : pull) : 0;
    if (Math.abs(pull) < 12) return;
    if (scenes.name === 'meals' && s.busy) {
      if (go) s.swipe(go);
      return;
    }
    if (!MAIN.includes(scenes.name) || s.busy) return;
    cam.yaw.to = -spot * QUARTER;
    if (!go) return;
    buzz(6);
    scenes.go(MAIN[(MAIN.indexOf(scenes.name) + go + 4) % 4], { swipe: true });
  },
  tap: (x, y, e) => !e.target.closest('button') && scenes.now?.tap?.(x, y),
});
stage.addEventListener('click', (e) => {
  if (!e.target.closest('[data-act="next"]') || scenes.moving) return;
  buzz(10);
  if (scenes.name === 'target') pretend();
  scenes.next();
});
back.onclick = () => (buzz(6), typeof scenes.now.back === 'function' ? scenes.now.back() : scenes.back());
nav.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (!go) return;
  buzz(8);
  scenes.go(go);
});
plus.onclick = () => (buzz(10), (ball.squash.vel = -7), scenes.go('add'));

/* ---------- every picture ---------- */
const sharp = new Sharpness([0.75, 1, 1.25, 1.5, 2], 3, () => measure());
function measure() {
  W = stage.clientWidth || 390;
  H = stage.clientHeight || 844;
  const c = house.gl.canvas,
    s = Clock.manual ? devicePixelRatio : Math.min(devicePixelRatio || 1, 2, sharp.scale);
  c.width = Math.round(W * s);
  c.height = Math.round(H * s);
  if (!scenes.name) return;
  stand(scenes.name === 'add' ? over() : scenes.name === 'meals' && all.meals.near >= 0 ? cam.close || {} : wholeWall(), true);
  all[scenes.name].size?.();
  if (MAIN.includes(scenes.name) && !scenes.now?.busy) ballHome(true);
}
everyFrame((t, dt) => {
  for (const k in cam) cam[k].step?.(dt);
  look();
  const s = scenes.now;
  level.to = s?.level ? s.level() : 12;
  level.step(dt);
  from.step(dt);
  ball.tick(dt);
  s?.tick?.(dt, t);
  dress();
  for (const n in sides) {
    sides[n].hidden = true;
    sides[n].look();
  }
  shown.forEach((w, k) => w && (w.hidden = !seen(k)));
  for (const n in all) all[n].always?.(dt, t);
});
let rest = 0;
onDraw(() => {
  if (rest++ % 2 && !Clock.manual && still.matches) return; // nothing moves by itself
  look();
  const front = ((spot % 4) + 4) % 4;
  const near = shown.reduce((a, s, k) => (Math.cos(cam.yaw.v + k * QUARTER) > Math.cos(cam.yaw.v + a * QUARTER) ? k : a), front);
  for (const n in sides) sides[n].settle(sides[n] === shown[near]);
  ball.settle();
  const toSun = light();
  pinAll();
  if (!plus.hidden) {
    const [x, y, px] = onScreen(ball.world()),
      r = Math.max(30, ball.r.v * px);
    lay(plus, x - r, y - r, 2 * r, 2 * r);
  }
  if (!house.ok) return;
  const walls = WALLS.map((c, k) => {
    const n = [
      [0, 0, 1],
      [-1, 0, 0],
      [0, 0, -1],
      [1, 0, 0],
    ][k];
    return rgb(c).map((v, i) => v * (0.16 * hour.sky[i] * 2 + 0.2 * Math.max(0, V.dot(n, toSun)) * hour.sun[i]));
  });
  house.draw({
    vp,
    eye,
    toSun,
    sunCol: hour.sun,
    skyCol: hour.sky,
    skyLow: hour.low,
    skyHigh: hour.high,
    walls,
    floor: rgb(FLOOR).map((v, i) => v * (0.4 * hour.sky[i] + 0.16 * sunAt[1] * hour.sun[i])),
    leaf: hour.leaf,
    soft: 1.6,
    mid: M4.at(M4.turnY(cam.yaw.v), [0, cam.midY.v, cam.midZ.v]).slice(0, 3),
  });
});
addEventListener('resize', measure);

document.fonts.load('900 60px Anybody', 'Cals 0123').finally(() => {
  // some words were painted before the letters were there
  for (const n in sides) for (const w of sides[n].words) if (w.text) w.again();
  measure();
  const at = location.hash.match(/#(?:manual,)?(\w+)$/)?.[1];
  scenes.go(at && all[at] ? at : 'launch');
  startClock();
});
