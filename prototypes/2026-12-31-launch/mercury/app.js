'use strict';
/* global $, $$, ACTIVITY, after, buzz, clamp, Clock, DIETS, ease, everyFrame, feet, fmt, healthyKg, kilo, leave, lerp, lines, me, PACES, rect, rise, running, Scene, Scrub, shrink, smooth, Spring, startClock, Steps, still, target, tween, WALLS */
/* eslint-disable @typescript-eslint/no-unused-expressions -- plain scripts on one page: the next one uses these names */
// Mercury: you are a drop of metal, and every answer changes it.

const stage = $('#stage'),
  scene = new Scene(stage),
  bar = $('.bar'),
  marks = $$('.mark b'),
  QUESTIONS = ['sex', 'age', 'height', 'weight', 'goal', 'week', 'food'],
  NAMES = ['launch', 'welcome', ...QUESTIONS, 'target'];
const num = (name) => $(`.num[data-type="${name}"]`);
const put = (el, x, y) => (el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`);
/** World units to pixels of the stage. */
const px = (x, y) => [scene.w / 2 + x * scene.unit, scene.h / 2 - y * scene.unit];
/** How big a drop of this many kilos looks. */
const size = (kg) => 1 - 0.5 * Math.exp(-(kg - 30) / 48);
/** The room between the words of a step and its buttons, in world units. */
const area = { hi: 0, lo: 0 };
function layout() {
  if (!scene.ok) return;
  const el = $(`[data-step="${steps.name}"]`),
    low = $('.fine,.rows,.split', el) || $('.head', el),
    n = num(steps.name) && $('.n', num(steps.name));
  const box = rect(stage),
    y = (v) => scene.world(0, v - box.top)[1];
  if (!low) return;
  area.lo = y(steps.name === 'welcome' ? rect($('.head', el)).top : rect(low).top);
  if (steps.name === 'sex') area.lo = y(rect($('.pair span', el)).top);
  if (n && steps.name !== 'height') {
    const b = rect(n);
    area.hi = y(b.top + b.height * 0.84);
  } else area.hi = y(rect($('.head', el)).bottom);
  // the biggest drop that stays clear of the number above it and of the buttons below it
  area.r = clamp((area.hi - area.lo - 0.2) / 2, 0.2, 0.72);
}

/* ---------- type that gives way ---------- */
// A number always fills its line: with more digits, or wider ones, the letters themselves get narrower.
const TRACK = -0.045,
  cuts = [75, 100, 125],
  flex = {};
let glyph = null;
function measure() {
  const s = document.createElement('span');
  s.style.cssText = 'position:absolute;visibility:hidden;font:640 200px "Mona Sans";letter-spacing:0;white-space:pre';
  stage.append(s);
  glyph = cuts.map((w) => {
    s.style.fontStretch = `${w}%`;
    return Object.fromEntries([...'0123456789,'].map((c) => ((s.textContent = c), [c, rect(s).width / 200])));
  });
  s.remove();
}
const wide = (txt, w) => {
  const i = w < 100 ? 0 : 1,
    f = (w - cuts[i]) / 25;
  let sum = txt.length * TRACK;
  for (const c of txt) sum += lerp(glyph[i][c], glyph[i + 1][c], f);
  return sum;
};
function fit(name, now) {
  const box = num(name),
    n = $('.n', box),
    f = (flex[name] ??= { w: new Spring(100, 3.2, 0.72), size: parseFloat(getComputedStyle(n).fontSize) }),
    side = $('.side', box),
    room = box.clientWidth - (side ? side.offsetWidth : 0) - 2,
    txt = n.textContent,
    em = room / f.size;
  let a = 75,
    b = 124;
  if (wide(txt, b) <= em) a = b;
  else if (wide(txt, a) < em) for (let i = 0; i < 12; i++) wide(txt, (a + b) / 2) < em ? (a = (a + b) / 2) : (b = (a + b) / 2);
  const small = Math.min(1, em / wide(txt, a));
  f.w.to = a;
  if (now) f.w.jump(a);
  if (f.small !== small) n.style.fontSize = small === 1 ? '' : `${(f.size * small).toFixed(1)}px`;
  f.small = small;
}
everyFrame((t, dt) => {
  for (const k in flex) {
    const f = flex[k];
    f.w.step(dt);
    if (Math.abs((f.shown ?? 0) - f.w.v) < 0.08) continue;
    f.shown = f.w.v;
    $('.n', num(k)).style.fontStretch = `${clamp(f.w.v, 75, 125).toFixed(1)}%`;
    scene.typeDirty = true;
  }
});
addEventListener('resize', () => {
  for (const k in flex) {
    $('.n', num(k)).style.fontSize = '';
    delete flex[k];
    fit(k, true);
  }
  layout();
});

/* ---------- moving metal ---------- */
const M = scene.ok ? scene.main : null,
  B = scene.ok ? scene.balls : null;
const main = (x, y, r, l = 0) => {
  M.x.to = x;
  M.y.to = y;
  M.r.to = r;
  M.l.to = l;
};
const ball = (i, x, y, r, z = 0) => {
  const b = B[i];
  b.x.to = x;
  b.y.to = y;
  b.z.to = z;
  b.r.to = r;
};
const jumpBall = (i, x, y, r) => {
  const b = B[i];
  b.x.jump(x);
  b.y.jump(y);
  b.z.jump(0);
  b.r.jump(r);
};
/** Beads that are not needed wait inside the drop. */
const tuck = (i) => ball(i, M.x.v, M.y.v, 0);

/** Beads on their way into the drop or out of it. */
const beads = [];
let nextBead = 0;
function send(from, to, r = 0.075) {
  if (!scene.ok || still.matches) return;
  const i = 1 + (nextBead++ % 4);
  jumpBall(i, from[0], from[1], r);
  beads[i] = { to, r, t: Clock.t };
}
const middle = () => [M.x.v, M.y.v];

/* ---------- the finger ---------- */
const finger = { on: false, x: 0, y: 0 };
stage.addEventListener('pointerdown', (e) => {
  finger.on = !e.target.closest('.go,.bar,.fine,.rows,.pace');
  followFinger(e);
  if (finger.on && scene.ok) {
    const b = B[6];
    b.x.jump(finger.x);
    b.y.jump(finger.y);
  }
});
addEventListener('pointermove', (e) => finger.on && followFinger(e));
for (const k of ['pointerup', 'pointercancel', 'blur'])
  addEventListener(k, () => {
    if (finger.on && scene.ok) scene.jolt(0.8);
    finger.on = false;
  });
stage.addEventListener('click', () => {
  // a tap does not have to wait for the end of the opening
  if (steps.name !== 'launch' || !running.has('launch') || scene.flood > -3.2) return;
  stop('name');
  stop('launch');
  tween('name', 0.8, (x) => mark(big(), little(), x), { curve: (x) => x });
  steps.go('welcome');
});
function followFinger(e) {
  if (!scene.ok) return;
  const a = rect(stage);
  [finger.x, finger.y] = scene.world(e.clientX / shrink - a.left, e.clientY / shrink - a.top);
}

/* ---------- the numbers set by dragging ---------- */
const scrubs = {};
function scrub(name, opt, show) {
  const s = $(`[data-step="${name}"]`),
    area = $('.drag', s),
    hint = $('.hint', s);
  const c = new Scrub(area, {
    ...opt,
    onInput(v, first) {
      show(v);
      if (scene.ok) scene.typeDirty = true;
      if (first) return;
      hint.classList.add('done');
      const up = v > (c.was ?? v);
      c.was = v;
      // metal goes in at the finger, or comes back out to it
      if (name !== 'age' && name !== 'height' && Clock.t - (c.fed || 0) > 0.07) {
        c.fed = Clock.t;
        const at = finger.on ? [finger.x, finger.y] : c.side || [0, -1];
        up ? send(at, middle) : send(middle(), () => at);
      }
    },
  });
  c.was = opt.value;
  $$('.fine button', s).forEach((b) =>
    b.addEventListener('click', () => {
      const n = +b.dataset.n;
      c.side = scene.ok ? scene.at(b) : [0, 0];
      c.nudge(n);
      if (scene.ok) {
        n > 0 ? send(c.side, middle, 0.09) : send(middle(), () => c.side, 0.09);
        scene.jolt(0.5);
      }
    }),
  );
  scrubs[name] = c;
  return c;
}
scrub('age', { min: 18, max: 100, step: 1, value: me.age, px: 13, label: 'Age', text: (v) => `${v} years` }, (v) => {
  me.age = v;
  $('.n', num('age')).textContent = v;
  if (glyph) fit('age');
});
scrub('height', { min: 120, max: 230, step: 1, value: me.heightCm, px: 4.4, label: 'Height', text: (v) => `${v} cm, ${feet(v)[0]} feet ${feet(v)[1]} inches` }, (v) => {
  me.heightCm = v;
  $('.n', num('height')).textContent = v;
  if (glyph) fit('height');
  $('.alt', num('height')).textContent = `${feet(v)[0]} ft ${feet(v)[1]} in`;
});
const kiloType = (name, v) => {
  const [a, b = '0'] = kilo(v).split('.');
  $('.n', num(name)).textContent = a;
  $('.d', num(name)).textContent = `.${b}`;
  if (glyph) fit(name);
};
scrub('weight', { min: 30, max: 300, step: 0.5, value: me.kg, px: 5, label: 'Weight now', text: (v) => `${kilo(v)} kilos` }, (v) => {
  me.kg = v;
  kiloType('weight', v);
});
scrub('goal', { min: 30, max: 299.5, step: 0.5, value: me.goalKg, px: 7, label: 'Goal weight', text: (v) => `${kilo(v)} kilos, ${kilo(me.kg - v)} to lose` }, (v) => {
  me.goalKg = v;
  kiloType('goal', v);
  const low = scrubs.goal && v <= scrubs.goal.min;
  $('.lose b').textContent = `${kilo(me.kg - v)} kg`;
  $('.lose span').textContent = low ? 'lowest healthy goal' : 'to lose';
  $('.lose').wide = $('.lose').offsetWidth;
});
everyFrame((t, dt) => scrubs[steps.name]?.tick(dt));

/* ---------- the choices ---------- */
const rows = (el, list, key) => {
  el.innerHTML = list.map((x, i) => `<button data-i="${i}" aria-pressed="false">${x.br || x.label}<i></i></button>`).join('');
  $$('button', el).forEach((b) =>
    b.addEventListener('click', () => {
      choose($$('button', el), b);
      me[key] = list[+b.dataset.i].v;
      pick[key] = b;
      if (scene.ok) scene.jolt(0.9);
    }),
  );
};
const pick = {};
function choose(all, b) {
  buzz(8);
  all.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  $('.go', b.closest('section')).disabled = false;
}
rows($('[data-step="week"] .rows'), ACTIVITY, 'activity');
rows($('[data-step="food"] .rows'), DIETS, 'diet');
$$('.pair button').forEach((b) =>
  b.addEventListener('click', () => {
    const was = me.sex;
    if (was === b.dataset.v) return;
    choose($$('.pair button'), b);
    me.sex = b.dataset.v;
    if (!scene.ok) return;
    const [x, y] = [M.x.v, M.y.v];
    if (was) {
      // the drop crosses over and leaves a bead behind
      jumpBall(1, B[0].x.v, B[0].y.v, B[0].r.v);
      B[1].r.to = 0;
      jumpBall(0, x, y, 0.1);
    } else {
      // the other drop pours into this one
      const other = me.sex === 'm' ? B[0] : { x: M.x, y: M.y, r: M.r };
      if (me.sex === 'f') {
        const o = B[0];
        const keep = [o.x.v, o.y.v];
        jumpBall(0, x, y, 0.12);
        jumpBall(1, x, y, 0.34);
        M.x.jump(keep[0]);
        M.y.jump(keep[1]);
      } else {
        jumpBall(1, other.x.v, other.y.v, 0.34);
        B[0].r.jump(0.12);
      }
      beads[1] = { to: middle, r: 0.34, t: Clock.t, slow: true };
    }
    scene.jolt(1.6);
  }),
);
const paceBox = $('.pace');
paceBox.innerHTML = PACES.map((p) => `<button data-p="${p}" aria-pressed="${p === me.pace}" aria-label="${p} kilos a week"><span>${p} kg</span><i></i></button>`).join('');
$$('button', paceBox).forEach((b) =>
  b.addEventListener('click', () => {
    buzz(8);
    me.pace = +b.dataset.p;
    $$('button', paceBox).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    showTarget(0.7);
    if (scene.ok) scene.jolt(0.7);
  }),
);

/* ---------- welcome: put dal, roti and chai into the drop ---------- */
const FOODS = [
  { kcal: 126, r: 0.185, at: [-0.6, 0.9] },
  { kcal: 73, r: 0.15, at: [-0.66, 0.41] },
  { kcal: 55, r: 0.135, at: [-0.62, 0] },
];
const foodBtns = $$('.foods button'),
  total = $('.n', num('welcome'));
foodBtns.forEach((b, i) => {
  b.setAttribute('aria-label', `${b.firstChild.textContent}, ${FOODS[i].kcal} calories`);
  b.addEventListener('click', () => {
    eat(i);
    play(2.6);
  });
});
let eaten = 0;
function eat(i) {
  const f = FOODS[i];
  if (f.gone) return;
  f.gone = true;
  buzz(10);
  const from = eaten;
  eaten += f.kcal;
  tween(`food${i}`, 0.25, (x) => (foodBtns[i].style.opacity = 1 - x));
  foodBtns[i].style.pointerEvents = 'none';
  const show = (v) => {
    total.textContent = Math.round(v);
    fit('welcome');
    scene.typeDirty = true;
  };
  if (!from) {
    show(f.kcal);
    fit('welcome', true);
    typeIn(num('welcome'), 0.2);
    tween('unit', 0.5, (x) => ($('#unit').style.opacity = x), { delay: 0.4 });
  } else tween('sum', 0.8, (x) => show(lerp(from, eaten, x)), { delay: 0.2 });
  $('#say').textContent = `${eaten} calories`;
  after('jolt', 0.3, () => scene.ok && scene.jolt(1.8));
}
/** Left alone, the three go in one after the other, stay a while and come out again. */
function play(wait) {
  if (still.matches) return;
  after('play', wait, () => {
    if (steps.name !== 'welcome') return;
    const next = FOODS.findIndex((f) => !f.gone);
    next < 0 ? spill() : eat(next);
    play(next < 0 ? 2.6 : FOODS.every((f) => f.gone) ? 3.4 : 1.15);
  });
}
/** The three come back out. */
function spill() {
  eaten = 0;
  typeOut(num('welcome'));
  tween('unit', 0.2, (x) => ($('#unit').style.opacity = 1 - x));
  FOODS.forEach((f, i) => {
    f.gone = false;
    if (scene.ok) jumpBall(i, M.x.v, M.y.v, 0.05);
    foodBtns[i].style.pointerEvents = '';
    tween(`food${i}`, 0.5, (x) => (foodBtns[i].style.opacity = x), { delay: 0.5 + i * 0.1 });
  });
  if (scene.ok) scene.jolt(1.6);
}

/* ---------- where the metal wants to be, step by step ---------- */
const bob = (t, a = 0.022, f = 0.95, p = 0) => (still.matches ? 0 : a * Math.sin(t * f + p));
const pose = {
  launch(t) {
    main(lock.x, lock.y + bob(t, 0.012), lock.r);
    for (let i = 0; i < 6; i++) tuck(i);
  },
  welcome(t) {
    // everything keeps its place between the name and the headline, whatever the height of the screen
    const s = clamp((1.72 - area.lo) / 2.2, 0.55, 1),
      place = (x, y) => [x, area.lo + (y + 0.48) * s];
    const r = s * Math.sqrt(0.41 ** 2 + FOODS.reduce((a, f) => a + (f.gone ? f.r ** 2 * 1.5 : 0), 0));
    const [mx, my] = place(0.4, 0.42);
    main(mx - (r - 0.41 * s) * 0.9 + bob(t, 0.02, 0.7), Math.min(my - (r - 0.41 * s) * 0.6, eaten ? area.hi - r - 0.12 : 9) + bob(t), r);
    FOODS.forEach((f, i) => {
      const [x, y] = place(f.at[0] + bob(t, 0.014, 0.8, i * 2), f.at[1] + bob(t, 0.028, 1.05, i * 1.7));
      if (f.gone) ball(i, M.x.v, M.y.v, Math.hypot(B[i].x.v - M.x.v, B[i].y.v - M.y.v) > 0.22 ? f.r * s * 0.95 : 0);
      else ball(i, x, y, f.r * s);
      const [cx, cy] = px(B[i].x.v, B[i].y.v),
        b = foodBtns[i],
        rad = f.r * s * scene.unit;
      if (b.rad !== rad) {
        b.rad = rad;
        b.style.paddingLeft = `${rad * 2 + 14}px`;
        b.style.height = `${Math.max(48, rad * 2 + 6)}px`;
      }
      put(b, cx - rad, cy - Math.max(48, rad * 2 + 6) / 2);
    });
    for (let i = 3; i < 6; i++) tuck(i);
    scene.k.to = 0.26;
  },
  sex(t) {
    const s = me.sex,
      y = lerp(area.lo, area.hi, 0.52);
    if (!s) {
      main(-0.45 + bob(t, 0.012, 0.8), y + bob(t), 0.35);
      ball(0, 0.45 + bob(t, 0.012, 0.7, 2), y + bob(t, 0.022, 0.95, 1.6), 0.35);
    } else {
      const d = s === 'm' ? -1 : 1;
      main(d * 0.3 + bob(t, 0.012, 0.8), y + 0.05 + bob(t), 0.53);
      ball(0, -d * 0.56, y - 0.16 + bob(t, 0.02, 1.2, 1), 0.1);
    }
    for (let i = 2; i < 6; i++) tuck(i);
    if (!beads[1]) tuck(1);
  },
  age(t) {
    const c = scrubs.age,
      pull = c.held ? clamp(finger.x, -0.6, 0.6) : clamp((c.goal - c.x) * -0.05, -0.5, 0.5),
      r = Math.min(0.52, area.r - 0.04);
    main(pull, lerp(area.lo, area.hi, 0.51) + bob(t), r);
    // a trail that lags behind and is taken in again
    [0.17, 0.12, 0.08].forEach((k, i) => ball(i, M.x.v, M.y.v - 0.12 + i * 0.1, k));
    for (let i = 3; i < 6; i++) tuck(i);
  },
  height(t) {
    const foot = area.lo + 0.14,
      tall = Math.min(2.3, area.hi - area.lo + 0.02),
      total = tall * lerp(0.44, 1, (scrubs.height.x - 120) / 110),
      r = 0.215,
      l = total / 2 - r;
    main(-0.52, foot + r + l + bob(t, 0.008), r, l);
    num('height').style.top = `${(px(0, M.y.v + M.l.v + M.r.v)[1] - 4).toFixed(1)}px`;
    for (let i = 0; i < 6; i++) tuck(i);
  },
  weight(t) {
    const r = size(scrubs.weight.x) * area.r;
    main(0, area.lo + 0.1 + r * 0.97 + bob(t, 0.01), r);
    scene.sag = -0.03 - 0.07 * smooth(60, 200, scrubs.weight.x);
    tuck(0);
    free();
  },
  goal(t) {
    const lose = Math.max(0, me.kg - scrubs.goal.x),
      a = size(scrubs.goal.x) * 0.76 * area.r,
      b = 0.62 * area.r * Math.sqrt(lose / 80),
      apart = smooth(0.4, 5, lose),
      // a few kilos have come off as a drop of their own, many still hang on by a thick neck
      d = lerp(a * 0.8, a + b + lerp(0.26, -0.03, smooth(15, 24, lose)) * area.r, apart),
      x = -0.17 * apart,
      y = area.hi - 0.13 - a;
    main(x, y + bob(t, 0.012), a);
    ball(0, x + d * 0.66, y - d * 0.75 + bob(t, 0.02, 1.2, 1), b);
    const [cx, cy] = px(B[0].x.v, B[0].y.v),
      tag = $('.lose');
    // beside the small drop, under the big one
    put(tag, Math.max(24, cx - B[0].r.v * scene.unit - 16 - tag.wide), Math.max(cy - 26, px(0, M.y.v - M.r.v)[1] + 12));
    tag.style.opacity = smooth(0.2, 2, lose);
    scene.k.to = 0.3;
    free();
  },
  week(t) {
    const level = me.activity ? ACTIVITY.findIndex((a) => a.v === me.activity) : 0,
      r = Math.min(0.5, (area.hi - area.lo) * 0.42) * (1 - 0.045 * level);
    main(0.42 + bob(t, 0.015, 0.7), lerp(area.lo, area.hi, 0.5) + bob(t, 0.02 + level * 0.012, 1 + level * 0.9), r);
    scene.wave.to = [0.012, 0.022, 0.045, 0.075][level];
    scene.pace.to = [0.7, 1.4, 2.8, 5][level];
    fullStop(pick.activity, 0.05);
    tuck(0);
    // hard weeks throw off drops
    for (let i = 1; i < 4; i++) {
      if (level < 2) {
        tuck(i);
        continue;
      }
      const a = t * (0.9 + i * 0.35) * (1 + level * 0.25) + i * 2.1,
        far = r * (level === 2 ? 1.24 : 1.42),
        up = Math.min(far * 0.92, (area.hi - area.lo) / 2 - 0.22); // never over the question
      ball(i, M.x.v + Math.cos(a) * far, M.y.v + Math.sin(a) * up, 0.05 + 0.02 * i, Math.sin(a * 1.3) * 0.2);
    }
    tuck(4);
    scene.k.to = 0.32;
  },
  food(t) {
    main(0.5 + bob(t, 0.015, 0.7), area.foot + (pick.diet ? 0.54 : 0.64) + bob(t, 0.02), pick.diet ? 0.4 : 0.5);
    fullStop(pick.diet, 0.085);
    for (let i = 0; i < 5; i++) tuck(i);
  },
  target(t) {
    // as wide as the page together, each as big as its grams, its name underneath
    const g = target(),
      root = [g.protein, g.carbs, g.fat].map(Math.sqrt),
      sum = root[0] + root[1] + root[2],
      full = (stage.clientWidth - 48) / scene.unit,
      k = Math.min((full - 0.16) / 2 / sum, (area.hi - area.lo - 0.5) / 2 / root[1]);
    let x = -full / 2;
    root.forEach((v, i) => {
      const wide = (full * v) / sum,
        r = k * v,
        y = area.lo + 0.1 + r + bob(t, 0.01, 1, i);
      if (i === 1) main(x + wide / 2, y, r);
      else ball(i === 0 ? 0 : 1, x + wide / 2, y, r);
      x += wide;
    });
    const cols = root.map((v) => `${v.toFixed(2)}fr`).join(' ');
    if (area.cols !== cols) $('.split').style.gridTemplateColumns = area.cols = cols;
    fullStop($('.pace [aria-pressed="true"]'), 0.072);
    for (const i of [2, 3, 4]) tuck(i);
    scene.k.to = 0.05;
  },
};
/** Balls 1 to 5 that carry no bead right now. */
function free() {
  for (let i = 1; i < 6; i++) if (!beads[i]) tuck(i);
}
/** The chosen line ends in a drop of metal. */
function fullStop(b, r) {
  if (!b) return void ball(5, M.x.v, M.y.v, 0);
  const [x, y] = scene.at($('i', b), 0, 1);
  steps.name === 'target' ? ball(5, x + 4 / scene.unit, y + 4 / scene.unit, r) : ball(5, x + r * 1.45, y + r * 0.98, r);
}

everyFrame((t) => {
  if (!scene.ok) return;
  scene.sag = 0;
  scene.wave.to = 0.014;
  scene.pace.to = 1;
  scene.flow.to = 0.14;
  scene.k.to = 0.5;
  (pose[steps.name] || pose.launch)(t);
  // beads under way
  for (let i = 1; i < 5; i++) {
    const b = beads[i];
    if (!b) continue;
    const [x, y] = b.to(),
      d = Math.hypot(B[i].x.v - x, B[i].y.v - y),
      old = t - b.t;
    ball(i, x, y, old > (b.slow ? 0.5 : 0.34) || d < 0.12 ? 0 : b.r);
    if (old > 0.75) beads[i] = null;
  }
  // the finger pulls a tongue out of the metal
  const f = B[6],
    near = finger.on && Math.hypot(finger.x - M.x.v, clampY(finger.y)) < M.r.v + 0.75;
  f.x.to = finger.on ? finger.x : M.x.v;
  f.y.to = finger.on ? finger.y : M.y.v;
  f.r.to = near ? Math.min(0.15, M.r.v * 0.36) : 0;
  if (near && steps.name !== 'height' && steps.name !== 'age') {
    M.x.to += clamp((finger.x - M.x.to) * 0.16, -0.12, 0.12);
    M.y.to += clamp((finger.y - M.y.to) * 0.12, -0.1, 0.1);
  }
});
const clampY = (y) => Math.max(0, Math.abs(y - M.y.v) - M.l.v);

/* ---------- the big words behind ---------- */
function typeIn(el, delay = 0) {
  el.style.visibility = 'visible';
  if (still.matches) return void (scene.typeDirty = true);
  const kids = [...el.children];
  kids.forEach((k, i) => {
    k.style.opacity = 0;
    tween(k, 0.9, (x) => {
      k.style.opacity = Math.min(1, x * 1.6);
      k.style.transform = x === 1 ? '' : `translate3d(0,${((1 - x) * 46).toFixed(1)}px,0) scale(${lerp(0.94, 1, x).toFixed(4)})`;
      scene.typeDirty = true;
    }, { delay: delay + i * 0.08 });
  });
}
function typeOut(el) {
  tween(el, still.matches ? 0 : 0.26, (x) => {
    el.style.opacity = 1 - x;
    scene.typeDirty = true;
  }, { curve: ease.in, end: () => ((el.style.visibility = 'hidden'), (el.style.opacity = '')) });
}

/** The name: three lines at launch, one small line at the top of the welcome. */
const lock = { x: 0.4, y: 0, r: 0.3 };
const big = () => {
  const f = 0.33 * scene.w,
    line = f * 0.9,
    y = scene.h * 0.47 - line * 1.5,
    r = f * 0.368;
  // as tall as a capital, on the line, and its edge is the right margin
  lock.r = r / scene.unit;
  [lock.x, lock.y] = scene.world(scene.w - 22 - r, y + line + f * 0.836 - r);
  return marks.map((_, i) => [22 - f * 0.05, y + i * line, 1]);
};
const little = () => {
  const s = 23 / (0.33 * scene.w);
  let x = 24;
  return marks.map((m) => {
    const at = [x, 27, s];
    x += (m.offsetWidth + 0.24 * 0.33 * scene.w) * s;
    return at;
  });
};
function mark(a, b, x) {
  marks.forEach((m, i) => {
    const k = clamp(x * 1.24 - i * 0.12, 0, 1),
      e = ease.inOut(k);
    m.style.transform = `translate3d(${lerp(a[i][0], b[i][0], e).toFixed(2)}px,${lerp(a[i][1], b[i][1], e).toFixed(2)}px,0) scale(${lerp(a[i][2], b[i][2], e).toFixed(4)})`;
  });
  scene.typeDirty = true;
}
const showMark = (on) => tween('mark', still.matches ? 0 : 0.3, (x) => {
  $('.mark').style.opacity = on ? x : 1 - x;
  scene.typeDirty = true;
}, { end: () => ($('.mark').style.visibility = on ? '' : 'hidden') });

/* ---------- coming and going ---------- */
function showTarget(dur = 1.5, delay = 0) {
  const g = target(),
    n = $('.n', num('target')),
    now = (el) => parseFloat(el.textContent.replace(/,/g, '')) || 0;
  const list = [
    [n, now(n) < 900 || delay ? 0 : now(n), g.kcal],
    [$('#gP'), delay ? 0 : now($('#gP')), g.protein],
    [$('#gC'), delay ? 0 : now($('#gC')), g.carbs],
    [$('#gF'), delay ? 0 : now($('#gF')), g.fat],
  ];
  tween('count', still.matches ? 0 : dur, (x) => {
    for (const [el, a, b] of list) el.textContent = fmt(lerp(a, b, x));
    if (glyph) fit('target');
    scene.typeDirty = true;
  }, { delay });
  const same = me.goalKg >= me.kg,
    slow = g.pace < me.pace - 0.05;
  $('.when').textContent = same
    ? 'This keeps your weight where it is.'
    : g.weeks
      ? `${slow ? `${fmt(g.kcal)} is as low as we go, so it’s about ${(Math.round(g.pace * 20) / 20).toString()}\u00a0kg a week` : `Losing ${me.pace}\u00a0kg a week`}. You’d reach ${kilo(me.goalKg)}\u00a0kg in about ${g.weeks}\u00a0${g.weeks === 1 ? 'week' : 'weeks'}.`
      : 'We never go lower than this. Moving more is what will bring your weight down.';
}

const steps = new Steps(NAMES, enter, exit);
function enter(name, el, dir) {
  stage.dataset.on = name;
  if (scene.ok) scene.paint(name);
  document.documentElement.style.setProperty('--wall', WALLS[name][1]);
  document.documentElement.style.setProperty('--deep', name === 'target' ? '#aeb3bf' : WALLS[name][2]);
  const q = QUESTIONS.indexOf(name);
  bar.classList.toggle('on', q >= 0 || name === 'target');
  $('#count').textContent = q >= 0 ? `${q + 1} of ${QUESTIONS.length}` : '';
  if (name === 'launch') return launch();
  if (num(name) && glyph) fit(name, true);
  layout();
  if (scene.ok) area.foot = scene.at($('.go', el), 0, 0)[1];
  const h = $('.head', el),
    rest = [...el.children].filter((c) => !c.matches('.head,.foods,.drag,.pair,.lose'));
  rise(lines(h), { delay: 0.06, from: 105 * dir });
  rest.forEach((c, i) => {
    c.style.opacity = 0;
    tween(c, still.matches ? 0 : 0.7, (x) => {
      c.style.opacity = x;
      c.style.transform = x === 1 ? '' : `translate3d(0,${((1 - x) * 26).toFixed(1)}px,0)`;
    }, { delay: 0.22 + i * 0.07 });
  });
  if (name !== 'welcome' && num(name)) typeIn(num(name), 0.12);
  if (name === 'welcome') {
    showMark(true);
    mark(little(), little(), 1);
    foodBtns.forEach((b, i) => {
      b.style.opacity = 0;
      if (!FOODS[i].gone) tween(`food${i}`, 0.5, (x) => (b.style.opacity = x), { delay: 0.5 + i * 0.12 });
    });
    if (eaten) typeIn(num('welcome'), 0.3), tween('unit', 0.5, (x) => ($('#unit').style.opacity = x), { delay: 0.4 });
    play(1.9);
  }
  if (name === 'sex') {
    const s = $$('.pair button', el);
    s.forEach((b, i) => {
      b.style.opacity = 0;
      tween(b, 0.6, (x) => (b.style.opacity = x), { delay: 0.3 + i * 0.1 });
    });
  }
  if (name === 'goal') {
    // a goal is under the weight of now, and never under a healthy weight for the height
    const lo = Math.min(healthyKg(me.heightCm), me.kg),
      hi = Math.max(lo, me.kg - 0.5),
      c = scrubs.goal;
    c.range(lo, hi);
    if (!c.touched) c.set(clamp(Math.round(me.kg * 0.9 * 2) / 2, lo, hi));
    c.touched = true;
    $('.lose').wide = $('.lose').offsetWidth;
    $('.lose').style.opacity = 0;
  }
  if (name === 'target') showTarget(1.6, 0.35);
  if (scene.ok) scene.jolt(0.8);
}
function leaveAll(el, big, dir = 1) {
  const h = $('.head', el);
  if (h) leave(lines(h), { to: -105 * dir });
  [...el.children].filter((c) => !c.matches('.head')).forEach((c) => {
    const from = parseFloat(c.style.opacity || 1);
    if (!still.matches) tween(c, 0.22, (x) => (c.style.opacity = from * (1 - x)));
  });
  if (big?.style.visibility === 'visible') typeOut(big);
}
function exit(name, el, dir) {
  leaveAll(el, num(name), dir);
  if (name === 'welcome') {
    showMark(false);
    tween('unit', 0.2, (x) => ($('#unit').style.opacity = Math.min($('#unit').style.opacity, 1 - x)));
  }
  if (name === 'welcome') foodBtns.forEach((b, i) => tween(`food${i}`, 0.2, (x) => (b.style.opacity = Math.min(+b.style.opacity || 0, 1 - x))));
}

/* ---------- launch: one mirror drains into one drop ---------- */
function launch() {
  $('.mark').style.visibility = '';
  $('.mark').style.opacity = 1;
  mark(big(), big(), 1);
  const on = () => steps.name === 'launch' && steps.go('welcome');
  if (!scene.ok || still.matches) return void after('launch', 1.2, on);
  M.x.jump(lock.x);
  M.y.jump(lock.y);
  M.r.jump(lock.r);
  B.forEach((_, i) => jumpBall(i, lock.x, lock.y, 0));
  scene.flood = 2.7;
  scene.flow.jump(0.36);
  scene.wave.jump(0.055);
  scene.pace.jump(3.4);
  const hold = (x) => {
    scene.flow.v = lerp(0.36, 0.14, x);
    scene.wave.v = lerp(0.055, 0.016, x);
    scene.pace.v = lerp(3.4, 1, x);
  };
  tween('drain', 1.75, (x) => {
    scene.flood = x === 1 ? -9 : lerp(2.7, -3.3, x);
    hold(x);
  }, { delay: 0.45, curve: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2) });
  after('pinch', 1.62, () => scene.jolt(2.4));
  // then the name goes up to its place while the welcome comes in
  tween('name', 0.95, (x) => mark(big(), little(), x), { delay: 2.75, curve: (x) => x });
  after('launch', 2.95, on);
}
/** From the target back to the start: the mirror rises over everything. */
function flood() {
  if (!scene.ok || still.matches) return restart();
  bar.classList.remove('on');
  leaveAll(steps.el(), num('target'));
  scene.pace.v = 3;
  tween('drain', 0.95, (x) => {
    scene.flood = lerp(-3.3, 2.7, x);
    scene.flow.v = lerp(0.14, 0.36, x);
    scene.wave.v = lerp(0.016, 0.055, x);
  }, { curve: ease.inOut, end: restart });
}
function restart() {
  me.sex = me.activity = me.diet = null;
  me.pace = 0.5;
  pick.activity = pick.diet = null;
  scrubs.goal.touched = false;
  $$('[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === '0.5')));
  $$('[data-step="sex"] .go,[data-step="week"] .go,[data-step="food"] .go').forEach((b) => (b.disabled = true));
  if (num('target').style.visibility) num('target').style.visibility = 'hidden';
  steps.go('launch', true);
}

/* ---------- buttons ---------- */
$$('[data-next]').forEach((b) =>
  b.addEventListener('click', () => {
    buzz(10);
    steps.next();
  }),
);
$('#back').addEventListener('click', () => steps.back());
$('#start').addEventListener('click', flood);
addEventListener('resize', () => {
  if (steps.name === 'welcome') mark(little(), little(), 1);
  if (steps.name === 'launch' && !running.has('name')) mark(big(), big(), 1);
});
const LABEL = { launch: 'Launch', welcome: 'Welcome', sex: 'Male or female', age: 'Age', height: 'Height', weight: 'Weight', goal: 'Goal', week: 'Normal week', food: 'Food', target: 'Target' };
$('#jump').innerHTML = NAMES.map((n) => `<button data-to="${n}">${LABEL[n]}</button>`).join('');
$('#jump').addEventListener('click', (e) => {
  const to = e.target.dataset?.to;
  if (!to) return;
  for (const k of ['drain', 'name', 'launch', 'pinch']) stop(k);
  scene.flood = -9;
  me.sex ??= 'm';
  if (to === 'target') me.activity ??= 1.375;
  to === 'launch' ? restart() : steps.go(to);
});
addEventListener('step', (e) => $$('#jump button').forEach((b) => (b.dataset.to === e.detail ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'))));

const begin = (saved = {}) => {
  measure();
  Object.assign(me, saved.me);
  steps.go(saved.step && saved.step !== 'launch' ? saved.step : 'launch', true);
  startClock();
};
window.claude?.hot?.snapshot?.(() => ({ me, step: steps.name }));
document.fonts.load('640 80px "Mona Sans"').finally(() => (window.claude?.hot?.ready ? window.claude.hot.ready(begin) : begin(window.claude?.hot?.data)));
