'use strict';
/* global $, $$, ACTIVITY, ATHLETE, DAYS, DIETS, DISHES, FOODS, MEALS, PACES, Choice, Clock, Dial, Digits, Flow, Glass, Lens, Room, Scrub, Spring, Tube, Tumbler, Wheel, Words, add, after, arrival, bend, boxOf, bring, brushed, buzz, calm, change, clamp, clock, dateOf, day, dishesFor, ease, eaten, esc, everyFrame, feet, fmt, fromDish, gym, healthyKg, hold, kilo, left, lerp, lifts, live, look, lostSoFar, make, me, middleOf, move, nextMeal, one, past, plan, portion, pretend, putBack, read, rect, remove, rgb, running, sayDate, send, setDone, show, spot, startClock, startWorkout, still, sum, tween, twoLines, usual */
// The screens. One room in the sun behind all of them, glass on what is chosen, and things that can be touched instead of words about them.

const stage = $('#stage');
brushed();
const room = new Room(stage),
  WIDE = 'semi-expanded',
  FACE = '680 $ "Mona Sans"',
  QS = ['sex', 'age', 'height', 'weight', 'goal', 'week', 'food'],
  APP = ['today', 'meals', 'train', 'progress'];

/* ---------- pictures ---------- */
/** The app's own photographs, cut out: a food by its name here, a dish by the first part of its name. */
const FOOD_PIC = { dal: 'khatti-dal', egg: 'boiled-egg', paneer: 'paneer-sabzi', chicken: 'chicken-curry', dosa: 'masala-dosa', rajma: 'rajma-curry', aloo: 'jeera-aloo', khichdi: 'dalia-khichdi', fish: 'fish-curry', biryani: 'chicken-biryani', omelette: 'plain-omelette', lassi: 'sweet-lassi', chaas: 'buttermilk', shake: 'protein-shake-in-water' },
  foodPic = (f) => `img/food.${FOOD_PIC[f.id] || f.id}.webp`,
  dishKey = (name) => name.split(/ with |, /)[0].toLowerCase().replace(/[^a-z]+/g, '-'),
  dishPic = (name) => `img/dish.${dishKey(name)}.webp`,
  picOf = (x) => (x.food.dish ? dishPic(x.food.name) : foodPic(x.food));
/** The dishes that have been photographed. */
const PHOTOS = new Set('basa-fish boiled-chickpeas boiled-egg boiled-eggs boiled-soybeans butter-chicken chana-dal dalia-khichdi egg-bhurji egg-curry fish-curry handvo idli keema-matar khakhra khaman-dhokla khatti-dal low-fat-hung-curd matar-paneer methi-thepla palak-paneer paneer-bhurji paneer-chilla paneer-tikka plain-dal protein-shake-in-toned-milk quinoa-khichdi rava-idli roast-chicken soya-chunk-bhurji soya-chunk-curry soya-chunk-masala sweet-dalia tandoori-chicken tawa-paneer tofu-bhurji tofu-curry tofu-masala tofu-tikka vegetable-upma'.split(' '));
/** Something is put down: it comes from above, its shadow comes to meet it, and it settles with one small bounce. */
function land(el, { up = 90, dur = 0.62, delay = 0, end } = {}) {
  const put = (x) => {
    const u = x < 0.68 ? 1 - (x / 0.68) ** 2 : (4 * 0.05 * (x - 0.68) * (1 - x)) / 0.32 ** 2;
    el._up = up * u;
    el.style.translate = x === 1 ? '' : `0 ${(-el._up).toFixed(1)}px`;
    el.style.opacity = x === 1 ? '' : clamp(x * 5, 0, 1).toFixed(3);
  };
  if (still.matches) return void (put(1), end?.());
  put(0);
  tween(el, dur, put, { delay, curve: (x) => x, end });
}

/* ---------- the light on every screen ---------- */
/** Where the athlete stands: an empty place in the layout of that screen says so. */
function placeOf(name, { tall = 18.6, wide = 7 } = {}) {
  const page = flow.el(name),
    hid = page.hidden;
  page.hidden = false;
  const [x, y, a, b] = boxOf($('.stand', page));
  page.hidden = hid;
  return [x, y + b, Math.min((b * 2) / tall, (a * 2) / wide)];
}
/** A wall with the sun on it. Lengths are for the size the athlete has here. */
const wall = (colour, at, more = {}) => {
  const f = 27 / at[2],
    { aim = [0.5, 0, 10], win = [6, 8.6, 0.3], ...rest } = more;
  return look({ wall: colour, at, aim: aim.map((v) => v * f), win: [win[0] * f, win[1] * f, win[2] * f, 0.013], ...rest });
};
/** A table, seen as one sits at it. The light comes over the far edge, as in the photographs. */
const table = (colour, more = {}) => look({ wall: colour, at: [room.w * 0.5, room.h * 0.5, room.w * 0.155], pitch: 45, away: 80, sun: [-130, 36], aim: [0.2, -0.2, 0], win: [2.7, 3.9, 0.1, 0.006], cove: [22, 6], far: 20, ...more });
/** The floor, seen by somebody who looks down at the scale. */
const floor = (colour, more = {}) => look({ wall: colour, at: [room.w * 0.5, room.h * 0.47, room.w * 0.088], pitch: 60, away: 60, sun: [-118, 34], aim: [0, 0, 0], win: [3.9, 5.6, 0.16, 0.008], cove: [30, 6], far: 24, ...more });
/** Where the sun stands today depends on the clock of the phone. */
const hour = new Date().getHours() + new Date().getMinutes() / 60;
const TIMES = {
  morning: () => table('#157079', { sun: [-112, 24], aim: [-0.2, -0.6, 0], win: [2.4, 4.4, 0.1, 0.006], beam: '#ffe9c4' }),
  day: () => table('#1B6285', { sun: [-150, 46], win: [2.6, 3.9, 0.1, 0.006], beam: '#fff4e2' }),
  evening: () => table('#6a4a8c', { sun: [112, 20], aim: [0.2, -0.6, 0], win: [2.3, 4.2, 0.1, 0.006], beam: '#ffc78e', much: 3 }),
  night: () => table('#3b3a78', { sun: [-140, 40], beam: '#b9c8ff', much: 1.7, air: 0.6 }),
};
const nowIs = hour < 5 ? 'night' : hour < 11 ? 'morning' : hour < 16.5 ? 'day' : hour < 19.5 ? 'evening' : 'night';
const MEAL_LIGHT = [
  () => table('#157079', { sun: [-114, 24], beam: '#ffe9c4', aim: [0, 0.4, 0] }),
  () => table('#1B6285', { sun: [-150, 48], beam: '#fff4e2', aim: [0, 0.4, 0] }),
  () => table('#815B26', { sun: [-128, 34], aim: [0, 0.4, 0] }),
  () => table('#803A5B', { sun: [118, 24], beam: '#ffcf9c', aim: [0, 0.4, 0] }),
];
const LOOKS = {
  launch: () => LOOKS.welcome(),
  welcome: () => table('#B64C1B', { at: [room.w * 0.5, room.h * 0.45, room.w * 0.155], aim: [0.3, 0.1, 0], win: [2.5, 2.9, 0.1, 0.006] }),
  sex: () => wall('#803A5B', pairAt(), { sun: [-30, 20], aim: [0, 0, 9], win: [6.4, 8, 0.3] }),
  age: () => wall('#534891', [room.w * 0.5, room.h * 1.02, 27], { sun: [-30, 24], aim: [0.4, 0, 16.4], win: [6, 6.4, 0.3] }),
  height: () => wall('#1B6285', placeOf('height', { tall: 23.8 }), { sun: [34, 22], aim: [-1.6, 0, 10], win: [6, 9, 0.3] }),
  weight: () => floor('#157079', { aim: [0.2, 0.4, 0] }),
  goal: () => floor('#376B43', { sun: [-138, 44], aim: [0.4, 0, 0] }),
  week: () => wall('#815B26', placeOf('week', { wide: 9.2 }), { sun: [-34, 22], aim: [-1, 0, 9], win: [6.4, 8.4, 0.3] }),
  food: () => table('#B64C1B', { at: [room.w * 0.5, room.h * 0.58, room.w * 0.155] }),
  target: () => table('#E9DFCB', { at: [room.w * 0.5, room.h * 0.42, room.w * 0.155], aim: [0.4, -0.1, 0], win: [2.6, 3.7, 0.1, 0.006], beam: '#ffe9c6', sky: '#fff8f0', much: 2.3, air: 0.62, thrown: 0.3, top: 0.95 }),
  today: () => TIMES[nowIs](),
  meals: () => MEAL_LIGHT[Math.max(0, groups.meal.i)](),
  add: () => table('#376B43', { at: [room.w * 0.5, room.h * 0.3, room.w * 0.155], aim: [0.2, -0.5, 0], win: [2.7, 3.4, 0.1, 0.006] }),
  train: () => wall('#803A5B', placeOf('train', { wide: 12 }), { sun: [-34, 22], aim: [0.4, 0, 9.4], win: [6.6, 8.6, 0.3] }),
  gym: () => wall('#803A5B', placeOf('gym', { wide: 12 }), { sun: [-30, 18], aim: [0.8, 0, 9.4], win: [6.6, 9, 0.3] }),
  rest: () => wall('#1B6285', [room.w * 0.7, room.h - 183, (room.h - 319 - Math.min(room.w * 0.35, room.h * 0.18)) / 18.6], { sun: [30, 20], aim: [-2, 0, 9], win: [7, 9, 0.3] }),
  done: () => wall('#534891', [room.w * 0.7, room.h * 0.8, (room.h * 0.44) / 18.6], { sun: [-26, 16], aim: [1, 0, 11], win: [5, 8, 0.3] }),
  progress: () => [
    () => wall('#534891', [room.w * 0.5, room.h * 1.02, 27], { sun: [-30, 26], aim: [0.6, 0, 13], win: [6.2, 8.4, 0.3] }),
    () => wall('#157079', [room.w * 0.5, room.h * 1.02, 27], { sun: [-12, 34], aim: [0, 0, 13], win: [6.2, 8.4, 0.3] }),
    () => wall('#803A5B', [room.w * 0.5, room.h * 1.02, 27], { sun: [28, 26], aim: [-0.6, 0, 13], win: [6.2, 8.4, 0.3] }),
  ][tabAt](),
};

/* ---------- the pieces of glass ---------- */
const main = new Lens({ order: 1, mag: 1.02, slim: 0.24, tint: 0.085 }), // on an answer, a number, a dish
  side = new Lens({ order: 2, tall: 15, bevel: 11, mag: 1.03, tint: 0.085 }), // on one of a few, side by side
  tab = new Lens({ order: 5, tall: 10, bevel: 8, dome: 0.06, mag: 1, shade: 0.25, tint: 0.075 }), // in the bar at the bottom
  bead = new Lens({ order: 3, tall: 15, bevel: 15, dome: 0.4, mag: 1.2 }), // on a line
  many = Array.from({ length: 9 }, () => new Lens({ order: 1, tall: 13, bevel: 9, mag: 1, tint: 0.085 })); // on every food that is added
tab.clip = [-60, 1e4];

/* ---------- the large button ---------- */
const go = $('#go');
function button(text, { on = true, f, sign = '' } = {}) {
  go.hidden = !text;
  go.onclick = f || null;
  go.disabled = !on;
  go.classList.toggle('on', on);
  const s = $('span', go),
    html = sign + esc(text || '');
  if (s.dataset.t === html) return;
  s.dataset.t = html;
  s.innerHTML = html;
  if (text && !still.matches) tween('word', 0.35, (x) => (s.style.translate = x === 1 ? '' : `0 ${((1 - x) * 9).toFixed(1)}px`));
}
const GOOGLE = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="#4285F4" d="M23 12.300c0-.8-.1-1.500-.2-2.300H12v4.400h6.200a5.300 5.300 0 0 1-2.300 3.500v2.900h3.700c2.200-2 3.400-5 3.400-8.500z"/><path fill="#34A853" d="M12 23.500c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A11.500 11.500 0 0 0 12 23.500z"/><path fill="#FBBC05" d="M5.600 14.200a6.900 6.900 0 0 1 0-4.400v-3H1.800a11.500 11.500 0 0 0 0 10.400l3.800-3z"/><path fill="#EA4335" d="M12 5.100c1.700 0 3.200.6 4.400 1.700l3.300-3.300A11.500 11.500 0 0 0 1.800 6.800l3.800 3C6.500 7.100 9 5.100 12 5.100z"/></svg>';

/* ---------- the tick, a coin of titanium that rides on the glass ---------- */
const coin = $('#coin'),
  coinUp = new Spring(0, 3, 0.62);
let coinOn = null;

/* ---------- groups of choices ---------- */
const groups = {},
  option = (html, role = 'radio') => `<button type="button" role="${role}">${html}</button>`,
  group = (name, el, opt) => (groups[name] = new Choice($(el), { wide: WIDE, ...opt }));
const answers = (name, el, list, set) => {
  $(el).innerHTML = list.map(([html]) => option(html)).join('');
  return group(name, el, {
    lens: main,
    onPick(i) {
      set(list[i][1], i);
      ready();
    },
  });
};
const ink = (t) => `<span data-ink>${esc(t)}</span>`,
  two = (a, b) => `<span class="two"><span data-ink>${esc(a)}</span><small data-ink=".9">${esc(b)}</small></span>`;
answers('sex', '#sex', [['<img data-ink src="img/man.webp" alt="" />' + ink('Male'), 'm'], ['<img data-ink src="img/woman.webp" alt="" />' + ink('Female'), 'f']], (v) => {
  me.sex = v;
  room.who(v);
});
/** What the athlete does for each answer. */
const DOES = [['sit', [], -34], ['walk', [], -58], ['squat', [0, 0, 0, 0, 0, 1, 0.3, 0.6, 0, 0.3], -38], ['run', [], -62]];
answers('week', '#week', [
  [two('Mostly sitting', 'little exercise'), ACTIVITY[0].v],
  [two('On your feet', 'or 1 or 2 workouts'), ACTIVITY[1].v],
  [two('3 to 5 workouts', 'a week'), ACTIVITY[2].v],
  [two('6 or 7 hard workouts', 'a week'), ACTIVITY[3].v],
], (v, i) => {
  me.activity = v;
  room.act(...DOES[i]);
});
const PLATED = { veg: 'palak-paneer', egg: 'egg-curry', nonveg: 'tandoori-chicken', jain: 'khaman-dhokla' };
answers('food', '#diet', DIETS.map((d) => [`<img data-ink data-cast="" src="img/dish.${PLATED[d.v]}.webp" alt="" />${ink(d.label)}`, d.v]), (v, i) => {
  me.diet = v;
  land($$('#diet img')[i], { up: 22, dur: 0.4 });
});
/** The button wakes up when the question is answered. */
function ready() {
  const need = { sex: me.sex, week: me.activity, food: me.diet }[flow.name];
  button('Continue', { on: need === undefined || need !== null, f: () => flow.next() });
}

/* ---------- numbers ----------
 * One number has several handles: the titanium wheel, minus and plus, and the thing itself that shows it. */
const wheels = {};
/** Fills the row below a number: minus, the wheel, plus. */
function turnRow(name, box, scrub, px = 9) {
  box.innerHTML = `<button type="button" data-n="-1" aria-label="${box.dataset.less}"></button><i class="wheel"></i><button type="button" data-n="1" aria-label="${box.dataset.more}"></button>`;
  const el = $('.wheel', box),
    w = (wheels[name] = new Wheel(el)),
    s = (w.scrub = scrub || null);
  w.px = px;
  for (const b of $$('button', box)) hold(b, () => w.scrub.nudge(+b.dataset.n));
  if (s) {
    const own = { axis: s.axis, px: s.px };
    s.el.addEventListener('pointerdown', () => Object.assign(s, own), true);
    grab(el, s, 'x', px);
    el.setAttribute('aria-hidden', 'true');
  }
  return w;
}
/** Another place where the same number can be pulled. */
function grab(el, scrub, axis, px, f) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    Object.assign(scrub, { axis, px: f ? f() : px });
    scrub.down(e);
  });
}
function wheelFor(name, box, opt) {
  const w = turnRow(name, box);
  w.scrub = new Scrub($('.wheel', box), { px: w.px, axis: 'x', ...opt });
  $('.wheel', box).addEventListener('pointerdown', () => Object.assign(w.scrub, { axis: 'x', px: w.px }), true);
  return w;
}
const ageDial = new Dial($('.dial'), { lens: main, font: FACE, wide: WIDE, min: 18, max: 100, step: 1, value: me.age, label: 'Age', text: (v) => `${v} years`, onInput: (v) => (me.age = v) });
turnRow('age', $('[data-step="age"] .turn'), ageDial.scrub);
const cmInk = new Words($('#cm'));
cmInk.wide = WIDE;
wheelFor('height', $('[data-step="height"] .turn'), {
  min: 120, max: 230, step: 1, value: me.heightCm, label: 'Height', text: (v) => `${v} centimetres`,
  onInput(v) {
    me.heightCm = v;
    $('#cm b').textContent = v;
    $('#feet').textContent = `${feet(v)[0]} ft ${feet(v)[1]} in`;
    cmInk.dirty = true;
  },
});
grab($('#tall'), wheels.height.scrub, 'y', 1, () => room.end.at[2] * 0.1);
wheelFor('weight', $('[data-step="weight"] .turn'), { min: 35, max: 250, step: 0.5, value: me.kg, label: 'Weight', text: (v) => `${v} kilos`, onInput: (v) => ((me.kg = v), weigh($('#scale'), v)) });
wheelFor('goal', $('[data-step="goal"] .turn'), {
  min: 40, max: 80, step: 0.5, value: me.goalKg, label: 'Goal weight', text: (v) => `${v} kilos`,
  onInput(v) {
    me.goalKg = v;
    if (flow.name === 'goal') weigh($('#scale'), v);
    const d = Math.round((me.kg - v) * 2) / 2;
    $('#lose').textContent = d > 0 ? `${kilo(d)} kg to lose` : 'As you are now';
  },
});
wheelFor('load', $('#load'), {
  min: 0, max: 300, step: 2.5, value: 60, label: 'Weight', text: (v) => `${v} kilos`,
  onInput(v) {
    if (gym.moves.length) move().kg = v;
    $('#kg').textContent = v;
  },
});
for (const k of ['weight', 'goal']) $('#scale').addEventListener('pointerdown', (e) => {
  if (flow.live !== k || e.button) return;
  Object.assign(wheels[k].scrub, { axis: 'x', px: 9 });
  wheels[k].scrub.down(e);
});

/* ---------- the display of the scale: seven bars, as on the app's own ---------- */
const BARS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' },
  LINE = { a: 'M.1 0H.8', b: 'M.9.1V.7', c: 'M.9.9V1.5', d: 'M.1 1.6H.8', e: 'M0 .9V1.5', f: 'M0 .1V.7', g: 'M.1.8H.8' };
function weigh(box, kg) {
  let x = 0;
  const dim = [],
    lit = [];
  for (const c of kg.toFixed(1)) {
    if (c === '.') {
      lit.push(`M${(x - 0.14).toFixed(2)} 1.6h.02`);
      x += 0.22;
      continue;
    }
    for (const k in LINE) (BARS[c].includes(k) ? lit : dim).push(`<path transform="translate(${x.toFixed(2)} 0)" d="${LINE[k]}"/>`);
    x += 1.32;
  }
  const dots = lit.filter((d) => d.startsWith('M')).map((d) => `<path d="${d}" stroke-width=".24"/>`);
  $('svg', box).innerHTML = `<g transform="translate(${114 - ((x - 0.42) * 27) / 2 - 14} 14) skewX(-4) scale(27 28.5)"><g stroke="#fff" opacity=".07">${dim.join('')}</g><g stroke="#f4f7f2">${lit.filter((d) => d[0] === '<').join('')}${dots.join('')}</g></g><text x="${114 + ((x - 0.42) * 27) / 2 + 3}" y="60" fill="#f4f7f2" font-size="17" font-weight="680">kg</text>`;
  box.setAttribute('aria-label', `${kg} kilos`);
}

/* ---------- liquids ---------- */
const LIQUID = { eaten: ['#b81f00', '#ff7a33'], p: ['#84a800', '#ddff4d'], c: ['#cf6f00', '#ffc04d'], f: ['#4b57dd', '#b3baff'] },
  tube = (el, kind) => {
    el.style.setProperty('--c', LIQUID[kind][1]);
    return new Tube(el, ...LIQUID[kind].map(rgb));
  },
  MACROS = [['Protein', 'p', 'protein'], ['Carbs', 'c', 'carbs'], ['Fat', 'f', 'fat']];
const columns = (box) => {
  box.innerHTML = MACROS.map(([n]) => `<div><i class="tube"></i><dt>${n}</dt><dd><b></b> <span></span></dd></div>`).join('');
  return MACROS.map(([, k], i) => tube($$('.tube', box)[i], k));
};
const partTubes = columns($('#parts')),
  dayTubes = columns($('#three')),
  gauge = tube($('#gauge'), 'eaten');

/* ---------- target ---------- */
/** Four of the app's own dishes that make up one day. As in the app they are sized for the person: less to eat, smaller plates. */
let fed = null;
function daily(all, quick) {
  const box = $('#daily'),
    kcalOf = (d) => d[1][0];
  if (fed?.diet !== me.diet) {
    const [a, b, c, d] = DISHES[me.diet].map((l) => l.filter(([n]) => PHOTOS.has(dishKey(n))));
    let off = 1e9;
    for (const w of a)
      for (const x of b)
        for (const y of c)
          for (const z of d) {
            const four = [w, x, y, z],
              e = Math.abs(four.reduce((s, v) => s + kcalOf(v), 0) - all);
            if (e < off && new Set(four.map((v) => dishKey(v[0]).split('-').pop())).size === 4) [off, fed] = [e, { diet: me.diet, four }];
          }
    fed.all = fed.four.reduce((s, v) => s + kcalOf(v), 0);
    fed.first = all / fed.all;
    fed.n = fed.four.map((v) => kcalOf(v) * fed.first);
    box.innerHTML = fed.four.map(([n]) => `<div><span class="dish"><img data-cast="" src="${dishPic(n)}" alt="" /></span><b></b></div>`).join('');
  }
  const imgs = $$('img', box),
    from = fed.n,
    to = fed.four.map((v) => (kcalOf(v) * all) / fed.all),
    whole = to.map(Math.round);
  whole[3] += Math.round(all) - whole.reduce((s, v) => s + v, 0); // they add up
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `One day of meals, for example: ${fed.four.map(([n], i) => `${n}, ${whole[i]} calories`).join('; ')}`);
  tween('daily', quick || still.matches ? 0 : 0.7, (x) => {
    fed.n = from.map((v, i) => lerp(v, to[i], x));
    imgs.forEach((img, i) => {
      const part = fed.n[i] / (kcalOf(fed.four[i]) * fed.first);
      img.style.width = `${(82 * Math.sqrt(part)).toFixed(1)}px`;
      $$('b', box)[i].textContent = x === 1 ? whole[i] : Math.round(fed.n[i]);
    });
  });
}
const kcal = new Digits($('#kcal'));
$('#pace').innerHTML = PACES.map((p) => option(`<span data-ink>${p} kg</span>`)).join('');
group('pace', '#pace', {
  lens: side,
  pad: 1,
  onPick(i) {
    me.pace = PACES[i];
    aim();
  },
});
function aim(quick) {
  const t = plan(),
    slow = t.pace < me.pace - 0.05,
    d = arrival(me.kg, t.pace),
    most = { protein: (t.kcal * 0.3) / 4, carbs: (t.kcal * 0.6) / 4, fat: (t.kcal * 0.35) / 9 };
  kcal.set(fmt(t.kcal), quick);
  MACROS.forEach(([, , k], i) => {
    const box = $('#parts').children[i];
    $('b', box).textContent = t[k];
    $('span', box).textContent = 'g';
    partTubes[i].set(clamp(t[k] / most[k], 0.1, 0.94), quick);
  });
  daily(t.kcal, quick);
  $('#when').textContent = !d ? 'You stay at the weight you have.' : slow ? `${fmt(t.kcal)} is as low as we go. ${kilo(me.goalKg)}\u00a0kg around ${sayDate(d)}.` : `${kilo(me.goalKg)}\u00a0kg around ${sayDate(d)}.`;
}

/* ---------- today ---------- */
const leftBig = new Digits($('#left')),
  glassOf = new Tumbler($('#drink canvas')),
  water = { ml: 1250, goal: 2500 };
let opened = -1,
  firstDay = false; // who has just answered the questions weighs what they said, and has drunk nothing yet
function today(quick) {
  const t = plan(),
    l = left();
  $('#date').textContent = sayDate(new Date(), { weekday: 'long', day: 'numeric', month: 'short' });
  leftBig.set(fmt(Math.abs(l)), quick);
  $('#leftWord').innerHTML = `calories<br>${l < 0 ? 'over' : 'left'}`;
  $('#ate').textContent = `${fmt(eaten())} eaten`;
  $('#aim').textContent = `of ${fmt(t.kcal)}`;
  $('#gauge').setAttribute('aria-label', `${fmt(eaten())} of ${fmt(t.kcal)} calories eaten`);
  gauge.set(eaten() / t.kcal, quick);
  MACROS.forEach(([, k, want], i) => {
    const box = $('#three').children[i],
      have = Math.round(sum(k));
    $('b', box).textContent = have;
    $('span', box).textContent = `of ${t[want]} g`;
    dayTubes[i].set(have / t[want], quick);
  });
  const kg = firstDay ? me.kg : (past.kg[DAYS - 1] ?? me.kg);
  $('#weighs').textContent = `${one(kg)} kg`;
  weigh($('#weigh .scale'), kg);
  drink(quick);
  log();
}
function drink(quick) {
  $('#litres').textContent = `${water.ml / 1000} L`;
  $('#drink').setAttribute('aria-label', `${water.ml / 1000} litres of water. Add a glass`);
  glassOf.set(water.ml / water.goal, !quick);
}
$('#drink').addEventListener('click', () => {
  water.ml = water.ml >= 3500 ? 0 : water.ml + 250;
  buzz(8);
  drink();
});
$('#weigh').addEventListener('click', () => ((tabAt = 0), flow.go('progress')));
const SIGN = { '-1': 'M6 12h12', 1: 'M12 6v12M6 12h12' };
const step = (n, label) => `<button type="button" class="step ${n < 0 ? 'less' : 'plus'}" data-n="${n}" aria-label="${esc(label)}"><svg data-ink stroke-width="3" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="${SIGN[n]}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>`;
const half = (n) => (n === 0.5 ? '½' : n % 1 ? `${Math.floor(n)}½` : String(n));
const mealOf = (i) => day.items.filter((x) => x.meal === i);
/** What stands on the table for a meal: its two largest foods, or an empty plate that waits. */
function served(i) {
  const list = [...mealOf(i)].sort((a, b) => b.kcal - a.kcal).slice(0, 2),
    size = list.length > 1 ? 54 : 78,
    at = list.length > 1 ? [[33, 40], [68, 60]] : [[50, 50]];
  if (!list.length) return '<img data-ink data-cast="" src="img/plate-small.webp" style="width:76px" alt="" /><svg data-ink stroke-width="3" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
  return list.map((x, k) => `<img data-ink data-cast="" src="${picOf(x)}" style="max-width:${size}px;max-height:${size * 0.94}px;left:${at[k][0]}%;top:${at[k][1]}%" alt="" />`).join('');
}
$('#log').innerHTML = MEALS.map((m, i) => `<button type="button" role="tab" data-meal="${i}"><span class="dish"></span><strong data-ink>${m}</strong><b data-ink></b></button>`).join('');
group('log', '#log', { lens: main, role: 'tab', pad: 2, slide: false, onPick(i, at, same) {
  if (!mealOf(i).length) {
    groups.log.i = -1;
    return toAdd(i);
  }
  opened = same && opened === i ? -1 : i;
  if (opened < 0) groups.log.i = -1;
  log();
} });
function log() {
  $$('#log button').forEach((b, i) => {
    const list = mealOf(i),
      html = served(i);
    if (b._was !== html) $('.dish', b).innerHTML = b._was = html;
    $('b', b).textContent = list.length ? fmt(sum('kcal', list)) : '';
    b.setAttribute('aria-label', list.length ? `${MEALS[i]}, ${sum('kcal', list)} calories` : `Add ${MEALS[i].toLowerCase()}`);
  });
  if (opened >= 0 && !mealOf(opened).length) opened = groups.log.i = -1;
  groups.log.mark();
  if (opened >= 0) groups.log.rest();
  else if (flow.live === 'today') main.on.to = 0;
  const box = $('#open');
  box.hidden = opened < 0;
  $('#things').hidden = opened >= 0;
  if (opened >= 0)
    box.innerHTML = mealOf(opened).map((x) => `<div class="eaten" data-key="${x.key}"><p>${esc(x.food.name)}<span>${half(x.n)} · ${fmt(x.kcal)} calories</span></p>${step(-1, `Less ${x.food.name}`)}${step(1, `More ${x.food.name}`)}</div>`).join('') + '<button type="button" class="more">Add more</button>';
}
$('#open').addEventListener('click', (e) => {
  const line = e.target.closest('.eaten'),
    n = +e.target.closest('.step')?.dataset.n;
  if (e.target.closest('.more')) return toAdd(opened);
  if (!line || !n) return;
  const x = day.items.find((v) => v.key === +line.dataset.key),
    to = x.n + (n > 0 ? (x.n < 1 ? 0.5 : 1) : x.n <= 1 ? -0.5 : -1);
  buzz(8);
  if (to <= 0) {
    remove(x);
    undo(`${x.food.name} removed`);
  } else change(x, to);
  today();
});
function undo(text) {
  const u = $('#undo');
  u.innerHTML = `<span>${esc(text)}</span><button type="button">Undo</button>`;
  $('button', u).onclick = () => {
    show(u, false);
    putBack();
    today();
  };
  show(u, true);
  tween('undo', 0, () => {}, { delay: 5, end: () => show(u, false) });
}

/* ---------- meals ---------- */
const tabs = (el, list) => ($(el).innerHTML = list.map((t) => option(`<span data-ink>${t}</span>`, 'tab')).join(''));
tabs('#meal', MEALS);
let dishes = [];
group('meal', '#meal', { lens: side, role: 'tab', pad: 1, onPick: (i, at, same) => same || (room.to(LOOKS.meals()), menu()) });
group('dish', '#dishes', { lens: main, onPick: (i, at, same) => same || serve(i) });
let onTable = null;
/** One dish goes, the next one comes over the table. */
function serve(i, dir = i >= (onTable?._i ?? -1) ? 1 : -1, first) {
  const [name, [k, p]] = dishes[i],
    [a, b] = twoLines(name),
    box = $('#served'),
    old = onTable,
    img = make(`<img data-cast="" src="${dishPic(name)}" alt="" />`),
    size = Math.min(room.w * 0.66, box.clientHeight * 1.12),
    flip = groups.meal.i === 3 ? -1 : 1, // in the evening the light comes from the other side
    put = (el, x) => (el.style.transform = `translate(calc(-50% + ${x.toFixed(1)}px),-50%) scaleX(${el._flip})`);
  Object.assign(img, { _i: i, _flip: flip });
  img.style.cssText = `max-width:${size.toFixed(0)}px;max-height:${(size * 0.92).toFixed(0)}px`;
  put(img, first ? 0 : dir * room.w);
  box.append(img);
  onTable = img;
  img._put = (x) => put(img, x);
  if (old) {
    const from = old._x || 0;
    tween('serveOut', still.matches ? 0 : 0.5, (x) => put(old, lerp(from, -dir * room.w, x)), { curve: ease.soft, end: () => old.remove() });
    for (const o of $$('img', box)) if (o !== old && o !== img) o.remove();
  }
  if (first) land(img, { up: 70, delay: 0.12 });
  else tween('serveIn', still.matches ? 0 : 0.62, (x) => put(img, lerp(dir * room.w, 0, x)), { curve: ease.out });
  $('#dishName').textContent = a;
  $('#dishFacts').innerHTML = `${b ? `${esc(b)}<br>` : ''}${k} calories, ${p} g protein`;
  $('.what').style.opacity = 0;
  tween('what', 0.35, (x) => ($('.what').style.opacity = x === 1 ? '' : x.toFixed(3)), { delay: first ? 0 : 0.1 });
  button(`Add to ${MEALS[groups.meal.i].toLowerCase()}`, {
    f() {
      add([fromDish(dishes[i], groups.meal.i)]);
      opened = -1;
      flow.go('today');
    },
  });
}
function menu() {
  const g = groups.dish;
  dishes = dishesFor(groups.meal.i).filter(([name]) => PHOTOS.has(dishKey(name))).slice(0, 5);
  $('#dishes').innerHTML = dishes.map(([name]) => option(`<img data-ink src="${dishPic(name)}" alt="${esc(name)}" />`)).join('');
  g.i = 0;
  g.read();
  $('#room2').textContent = `${fmt(Math.max(0, left()))} left`;
  $('#served').replaceChildren();
  onTable = null;
  serve(0, 1, true);
  g.rest();
}
{
  // the dish can be pushed over the table to the next one
  let from = null;
  const box = $('#served');
  box.addEventListener('pointerdown', (e) => {
    from = [e.pointerId, spot(e)[0]];
    box.setPointerCapture?.(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (from?.[0] !== e.pointerId || !onTable || running.has('serveIn')) return;
    onTable._x = spot(e)[0] - from[1];
    onTable._put(onTable._x);
  });
  const end = (e) => {
    if (from?.[0] !== e.pointerId || !onTable) return;
    from = null;
    const x = onTable._x || 0,
      to = onTable._i + (x < 0 ? 1 : -1),
      el = onTable;
    if (Math.abs(x) > 44 && dishes[to]) {
      buzz(8);
      groups.dish.i = to;
      groups.dish.mark();
      groups.dish.rest();
      return serve(to, x < 0 ? 1 : -1);
    }
    tween('serveIn', 0.4, (k) => ((el._x = lerp(x, 0, k)), el._put(el._x)));
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
}

/* ---------- add ---------- */
tabs('#slot', MEALS);
group('slot', '#slot', { lens: side, role: 'tab', pad: 1, onPick: (i, at, same) => same || total() });
const picked = new Map(),
  foodsInk = new Words($('#foods'));
foodsInk.wide = WIDE;
let shelf = [],
  before = 'today';
function toAdd(meal) {
  groups.slot.i = meal ?? nextMeal();
  flow.go('add');
}
function shelve() {
  const typed = read($('#type').value),
    more = typed.rest.length > 1 ? FOODS.filter((f) => f.words.some((w) => w.startsWith(typed.rest))).slice(0, 5) : [];
  shelf = [...new Set([...typed.found.map((x) => x.food), ...more, ...picked.keys(), ...usual(9)])].slice(0, 9);
  $('#foods').innerHTML = shelf.map((f) => `<div class="cell" data-id="${f.id}"><button type="button" aria-label="${esc(f.name)}, ${f.kcal} calories. Add"></button><img data-ink data-cast="" src="${foodPic(f)}" style="max-width:74px;max-height:min(64px,8.2cqh)" alt="" /><strong data-ink>${esc(f.name)}</strong><output data-ink></output>${step(-1, `Less ${f.name}`)}</div>`).join('');
  mark(true);
}
function mark(quick) {
  for (const r of $$('#foods .cell')) {
    const n = picked.get(shelf.find((f) => f.id === r.dataset.id)) || 0;
    const has = n > 0;
    if (r.classList.contains('has') !== has) {
      r.classList.toggle('has', has);
      const img = $('img', r), // it makes room for the minus and the number
        size = (x) => ((img.style.transform = `translate(-50%,-50%) scale(${lerp(1, 0.72, has ? x : 1 - x).toFixed(3)})`), (foodsInk.dirty = true));
      if (quick) size(1);
      else tween(img, 0.3, size);
    }
    $('output', r).textContent = n ? half(n) : '';
  }
  foodsInk.dirty = true;
  total();
}
function total() {
  let k = 0;
  for (const [f, n] of picked) k += f.kcal * n;
  button(k ? `Add ${fmt(k)} calories` : `Add to ${MEALS[groups.slot.i].toLowerCase()}`, {
    on: k > 0,
    f() {
      add([...picked].map(([f, n]) => portion(f, n, groups.slot.i)));
      picked.clear();
      opened = -1;
      flow.go('today');
    },
  });
}
$('#type').addEventListener('input', () => {
  const { found } = read($('#type').value);
  for (const f of [...picked.keys()])
    if (f.typed) {
      picked.delete(f);
      f.typed = false;
    }
  for (const { food: f, n } of found) {
    picked.set(f, n);
    f.typed = true;
  }
  shelve();
  laid(true);
  dish();
});
$('#type').addEventListener('keydown', (e) => e.key === 'Enter' && e.target.blur());
$('#foods').addEventListener('click', (e) => {
  const r = e.target.closest('.cell');
  if (!r) return;
  const f = shelf.find((x) => x.id === r.dataset.id),
    d = e.target.closest('.less') ? -1 : 1,
    was = picked.get(f) || 0,
    n = clamp(was + (d < 0 && was === 1 ? -0.5 : d > 0 && was === 0.5 ? 0.5 : d), 0, 12);
  if (n) picked.set(f, n);
  else picked.delete(f);
  buzz(8);
  mark();
  laid(false, f, spot(e));
  dish(f, $('img', r));
});
/** Glass on every food that is taken; a new piece falls where it was tapped. */
const holds = new Map();
function laid(now, fresh, at) {
  const cells = new Map($$('#foods .cell').filter((r) => r.offsetParent).map((r) => [shelf.find((f) => f.id === r.dataset.id), r]));
  for (const [f, l] of [...holds])
    if (!picked.has(f) || !cells.has(f) || flow.live !== 'add') {
      l.on.to = 0;
      holds.delete(f);
    }
  if (flow.live !== 'add') return;
  for (const f of picked.keys()) {
    if (!cells.has(f)) continue;
    let l = holds.get(f);
    if (!l) {
      l = many.find((x) => ![...holds.values()].includes(x));
      if (!l) continue;
      holds.set(f, l);
      l.ink = foodsInk;
      l.on.jump(1);
      if (f === fresh && at) l.put(at[0], at[1], 7, 7, 7, true);
      else l.cover(cells.get(f), { pad: 2, now: true });
    }
    l.cover(cells.get(f), { pad: 2, now });
    l.on.to = 1;
  }
}
/** The thali: every food that is taken lies on it. A new one flies over from where it was tapped. */
const onThali = new Map();
function dish(fresh, from) {
  const box = $('#thali'),
    plate = $('img', box),
    a = rect(box),
    p = rect(plate),
    list = [...picked.keys()],
    n = list.length,
    size = p.width * [0, 0.5, 0.4, 0.38, 0.34, 0.31, 0.29][Math.min(6, n)],
    spots = n === 1 ? [[0, 0]] : n === 2 ? [[-0.46, 0], [0.46, 0]] : Array.from({ length: n }, (_, i) => (n > 6 && i === n - 1 ? [0, 0] : ((q) => [Math.cos(q) * 0.55, Math.sin(q) * 0.55])((-0.5 + (i / Math.min(n, n > 6 ? n - 1 : n)) * 2) * Math.PI)));
  for (const [f, o] of [...onThali])
    if (!picked.has(f)) {
      onThali.delete(f);
      tween(o.el, 0.25, (x) => ((o.el.style.opacity = 1 - x), (o.el.style.scale = 1 - 0.3 * x)), { end: () => o.el.remove() });
    }
  if (!p.width) return;
  list.forEach((f, i) => {
    let o = onThali.get(f);
    const [x, y] = [p.left - a.left + p.width / 2 + spots[i][0] * p.width * 0.36, p.top - a.top + p.height * 0.5 + spots[i][1] * p.height * 0.32];
    if (!o) {
      const S = (v, hz = 2, d = 0.9) => new Spring(v, hz, d);
      o = { el: box.appendChild(make(`<img class="laid" src="${foodPic(f)}" alt="" />`)), x: S(x), y: S(y), k: S(size), up: S(0, 1.7, 0.8) };
      onThali.set(f, o);
      if (f === fresh && from) {
        const b = rect(from);
        o.x.jump(b.left - a.left + b.width / 2);
        o.y.jump(b.top - a.top + b.height / 2);
        o.k.jump(Math.max(b.width, b.height));
        o.up.v = 0;
        o.up.vel = 700;
      }
    } else if (f === fresh) o.up.vel += 260;
    [o.x.to, o.y.to, o.k.to] = [x, y, size];
    o.el.style.zIndex = Math.round(y);
  });
}
everyFrame((t, dt) => {
  for (const o of onThali.values()) {
    for (const k of ['x', 'y', 'k', 'up']) o[k].step(dt);
    const w = o.k.v,
      up = Math.abs(o.up.v);
    o.el.style.width = o.el.naturalWidth && o.el.naturalHeight > o.el.naturalWidth ? `${((w * o.el.naturalWidth) / o.el.naturalHeight).toFixed(1)}px` : `${w.toFixed(1)}px`;
    o.el.style.transform = `translate(${o.x.v.toFixed(1)}px,${(o.y.v - up).toFixed(1)}px) translate(-50%,-50%)`;
  }
});

/* ---------- train ---------- */
/** What each exercise of the workout is called in the app, and the muscles that shine while it is done. */
const MOVES = { 'Barbell squat': ['squat', [0, 0, 0, 0, 0, 1, 0.3, 0.7, 0, 0.3]], 'Romanian deadlift': ['rdl', [0, 0.35, 0, 0, 0, 0, 1, 0.9]], 'Leg press': ['legpress', [0, 0, 0, 0, 0, 1, 0.2, 0.6]], 'Calf raise': ['calf', [0, 0, 0, 0, 0, 0, 0, 0, 1]] };
const shows = (m) => {
    room.grow.to = m.name === 'Calf raise' ? 0.9 : 1; // on his toes, on a step, he would reach the title
    room.act(...MOVES[m.name]);
  },
  inside = (name) => (name.startsWith('Romanian') ? name : name.toLowerCase()); // a name in the middle of a sentence
const liftRows = () => ($('#lifts').innerHTML = lifts().map((m) => option(`<span class="two"><strong data-ink>${m.name}</strong><small data-ink=".9">${m.sets} sets of ${m.reps}</small></span><b class="n" data-ink>${m.kg} kg</b>`)).join(''));
liftRows(); // the room asks how much space is left above them before the screen comes
$('#liftName').textContent = lifts()[0].name;
group('lift', '#lifts', {
  lens: main,
  onPick(i) {
    shows(lifts()[i]);
    button(i ? `Start with ${inside(lifts()[i].name)}` : 'Start workout', {
      f() {
        startWorkout();
        gym.at = i;
        flow.go('gym');
      },
    });
  },
});
/** A finger on the athlete turns them round. */
for (const el of $$('.page .stand, .work .stand')) {
  let last = null;
  el.addEventListener('pointerdown', (e) => {
    last = spot(e)[0];
    el.setPointerCapture?.(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (last === null) return;
    const x = spot(e)[0];
    room.yaw.to += (x - last) * 0.55;
    last = x;
  });
  for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => (last = null));
}
const TICK = '<svg data-ink stroke-width="3.4" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M5.5 12.500 10 17l8.500-9.500" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
group('sets', '#sets', { lens: side, role: 'tab', pad: 1, slide: false });
$('#sets').style.pointerEvents = 'none';
const clockBig = new Digits($('#clock'), { dur: 0.3 });
function part(name) {
  for (const p of ['work', 'rest', 'over']) $(`[data-step="gym"] .${p}`).hidden = p !== name;
  $('#sets').hidden = name === 'over';
  bring([...$(`[data-step="gym"] .${name}`).children].filter((e) => !e.classList.contains('stand')), { y: 18 });
}
function setRow() {
  const m = move(),
    g = groups.sets;
  $('#sets').innerHTML = Array.from({ length: m.sets }, (_, i) => option(i < gym.set ? TICK : `<span data-ink>Set ${i + 1}</span>`, 'tab')).join('');
  g.i = gym.set;
  g.read();
  g.show(true);
}
function work() {
  const m = move();
  gym.resting = 0;
  $('#liftName').textContent = m.name;
  $('#reps').textContent = `kg, ${m.reps} times`;
  wheels.load.scrub.set(m.kg);
  $('#count').textContent = `${gym.at + 1} of ${gym.moves.length}`;
  part('work');
  room.to(LOOKS.gym());
  shows(m);
  setRow();
  button(`Set ${gym.set + 1} done`, {
    f() {
      gym.lifted = (gym.lifted || 0) + m.kg * m.reps;
      const what = setDone();
      if (what === 'end') return over();
      gym.resting = m.rest;
      $('#nextUp').textContent = what === 'move' ? `then ${inside(move().name)}` : `then set ${gym.set + 1}`;
      clockBig.set(clock(gym.resting), true);
      part('rest');
      room.to(LOOKS.rest());
      room.act('stand');
      setRow();
      button('Skip rest', { f: work });
    },
  });
}
function over() {
  part('over');
  room.to(LOOKS.done());
  room.act('stand');
  side.on.to = 0;
  $('#count').textContent = '';
  $('#lifted').textContent = fmt(gym.lifted);
  $('#liftedWord').textContent = `kg lifted in ${gym.done} sets`;
  button('Done', { f: () => ((tabAt = 2), flow.go('progress')) });
}

/* ---------- progress ---------- */
let tabAt = 0,
  curve = [],
  where = DAYS - 1;
tabs('#what', ['Weight', 'Food', 'Strength']);
group('what', '#what', { lens: side, role: 'tab', pad: 1, onPick: (i, at, same) => same || ((tabAt = i), room.to(LOOKS.progress()), graph()) });
const wasBig = new Digits($('#was')),
  chart = $('#chart'),
  LIME = '#d4ff3a',
  ORANGE = '#ff6424';
bead.ink = new Words(chart, (x) => {
  if (curve.length) liquid((d, w, c) => {
    x.lineWidth = w;
    x.lineCap = x.lineJoin = 'round';
    x.strokeStyle = c;
    x.stroke(new Path2D(d));
  });
});
/** One step for every workout, with round corners: the weight stays, or it goes up. */
function stairs(points) {
  const half2 = (points[1][0] - points[0][0]) / 2,
    n = (v) => v.toFixed(1);
  let d = `M${n(points[0][0] - half2 * 0.5)} ${n(points[0][1])}`;
  points.forEach(([x, y], i) => {
    const next = points[i + 1];
    if (!next) return void (d += `H${n(x + half2 * 0.5)}`);
    const rise = y - next[1],
      r = Math.min(Math.abs(rise) / 2, half2 * 0.8);
    if (r < 0.5) return;
    const to = Math.sign(-rise);
    d += `H${n(x + half2 - r)}q${n(r)} 0 ${n(r)} ${n(to * r)}V${n(next[1] - to * r)}q0 ${n(to * r)} ${n(r)} ${n(to * r)}`;
  });
  return d;
}
/** A line of liquid, as in the rings and bars of the app: its colour, a shade along the inner side, and two lines of light along the outer one. */
function liquid(stroke) {
  const bars = tabAt === 1,
    foot = chart.clientHeight - 40,
    path = (dx, dy, up = 0) => (bars ? curve.map(([x, y]) => `M${(x + dx).toFixed(1)} ${(foot - 17 - up).toFixed(1)}V${Math.min(foot - 18 - up, y + 17 + up).toFixed(1)}`).join('') : (tabAt === 2 ? stairs : bend)(curve.map(([x, y]) => [x + dx, y + dy])));
  if (bars) {
    stroke(path(0, 0), 34, ORANGE);
    stroke(path(9.5, 0, 1), 11, 'rgba(120,10,0,.26)');
    stroke(path(-7, 0, 1), 12, 'rgba(255,255,255,.22)');
    stroke(path(-10.500, 0, -1), 3.4, 'rgba(255,255,255,.74)');
  } else {
    stroke(path(0, 0), 13, LIME);
    stroke(path(0.6, 3.6), 4, 'rgba(60,80,0,.28)');
    stroke(path(-0.4, -2.4), 5, 'rgba(255,255,255,.3)');
    stroke(path(-0.6, -3.6), 1.9, 'rgba(255,255,255,.82)');
  }
}
/** What was eaten on a day of each week, in the middle. */
const weeks = () => Array.from({ length: 6 }, (_, i) => Math.round(past.kcal.slice(i * 7, i * 7 + 7).reduce((a, b) => a + b, 0) / 7));
/** Nobody gets stronger in a straight line: some weeks the weight stays. */
const STEPS = [0, 0.13, 0.25, 0.25, 0.38, 0.5, 0.5, 0.63, 0.75, 0.75, 0.88, 1],
  strong = () => {
    const to = lifts()[0].kg,
      from = Math.max(20, to - 20); // the bar alone weighs 20
    return STEPS.map((x) => Math.round((from + (to - from) * x) / 2.5) * 2.5);
  };
const GRAPHS = [
  { list: () => calm(past.trend), tag: () => `${one(past.kg[where])} kg` },
  { list: weeks, tag: (v) => fmt(v) },
  { list: strong, tag: (v) => `${v} kg` },
];
let aimAt = 0;
function graph(quick) {
  const l = GRAPHS[tabAt].list(),
    lost = lostSoFar(),
    bar = strong(),
    d = arrival(),
    bars = tabAt === 1;
  wasBig.set([`${one(lost)}`, fmt(weeks()[5]), `${bar.at(-1) - bar[0]}`][tabAt], quick);
  $('#wasWord').textContent = ['kg lighter in six weeks', 'calories a day this week', 'kg more on the barbell squat'][tabAt];
  $('#note').textContent = [d ? `${kilo(me.goalKg)} kg around ${sayDate(d)}` : 'You are at your goal weight', `Your target is ${fmt(plan().kcal)}`, `You started at ${bar[0]} kg`][tabAt];
  const w = chart.clientWidth,
    h = chart.clientHeight,
    all = bars ? [0, plan().kcal * 1.12, ...l] : l,
    lo = Math.min(...all),
    hi = Math.max(...all),
    side2 = bars ? 46 : 34,
    X = (i) => side2 + ((w - side2 * 2) * i) / (l.length - 1),
    Y = (v) => 78 + (h - 78 - 44) * (1 - (v - lo) / Math.max(0.5, hi - lo)),
    to = l.map((v, i) => [X(i), Y(v)]),
    from = curve.length === to.length ? curve : to.map(([x]) => [x, bars ? h - 56 : h - 60]);
  where = l.length - 1;
  aimAt = bars ? Y(plan().kcal) : 0;
  tween('curve', quick || still.matches ? 0 : 0.75, (x) => {
    curve = to.map(([a, b], i) => [lerp(from[i][0], a, x), lerp(from[i][1], b, x)]);
    drawLine();
    point(quick);
  });
}
function drawLine() {
  const out = [],
    s = room.glass.sun || [0.4, 0.9];
  liquid((d, w, c) => out.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`));
  const shade = out[0].replace(/stroke="[^"]+"/, 'stroke="rgba(0,0,0,.34)"');
  $('svg', chart).innerHTML = `<defs><filter id="soft" x="-10%" y="-20%" width="120%" height="150%"><feGaussianBlur stdDeviation="6"/></filter></defs><g filter="url(#soft)" transform="translate(${(s[0] * 13).toFixed(1)} ${(s[1] * 13).toFixed(1)})">${shade}</g>${aimAt ? `<path d="M14 ${aimAt.toFixed(1)}H${chart.clientWidth - 14}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray=".1 9" stroke-linecap="round"/>` : ''}${out.join('')}`;
  bead.ink.dirty = true;
}
const short = (i) => sayDate(dateOf(i), { day: 'numeric', month: 'short' });
function point(now) {
  const l = GRAPHS[tabAt].list(),
    p = curve[clamp(where, 0, curve.length - 1)],
    tag = $('#tag');
  if (!p) return;
  const [cx, cy, a, b] = boxOf(chart),
    bar = tabAt === 1, // the glass stands around the whole bar, and rides as a bead on a line
    foot = b * 2 - 40;
  Object.assign(bead, bar ? { mag: 1.03, dome: 0.1, bevel: 12 } : { mag: 1.2, dome: 0.4, bevel: 15 });
  if (bar) bead.put(cx - a + p[0], cy - b + (p[1] + foot) / 2, 24, (foot - p[1]) / 2 + 8, 24, now);
  else bead.put(cx - a + p[0], cy - b + p[1], 25, 25, 25, now);
  tag.innerHTML = `<b>${GRAPHS[tabAt].tag(l[where])}</b>${[() => (where === DAYS - 1 ? 'Today' : short(where)), () => (where === 5 ? 'This week' : `Week of ${short(where * 7)}`), () => `Workout ${where + 1}`][tabAt]()}`;
  const half2 = tag.offsetWidth / 2;
  tag.style.transform = `translate(${clamp(p[0] - half2, 20, a * 2 - half2 * 2 - 20).toFixed(1)}px,${Math.max(0, p[1] - 94).toFixed(1)}px)`;
}
let settle = 0;
{
  let on = false;
  const to = (e) => {
    const [cx, , a] = boxOf(chart),
      x = spot(e)[0] - (cx - a),
      n = curve.length - 1,
      i = clamp(Math.round(((x - curve[0][0]) / (curve[n][0] - curve[0][0])) * n), 0, n);
    if (i !== where) {
      where = i;
      buzz(5);
      point();
    }
  };
  chart.addEventListener('pointerdown', (e) => {
    on = true;
    chart.setPointerCapture?.(e.pointerId);
    bead.lift.to = 1;
    to(e);
  });
  chart.addEventListener('pointermove', (e) => on && to(e));
  for (const k of ['pointerup', 'pointercancel']) chart.addEventListener(k, () => ((on = false), (bead.lift.to = 0)));
}

/* ---------- the bar at the bottom ---------- */
const SIGNS = {
  today: 'M4.500 11.500 12 5l7.500 6.500V19a1.500 1.500 0 0 1-1.500 1.500H6A1.500 1.500 0 0 1 4.500 19z',
  meals: 'M7 3.500v6a2.500 2.500 0 0 0 5 0v-6M9.500 12v8.500M17 3.500c-1.800 1.200-2.500 3.300-2.500 6 0 1.600.900 2.500 2.500 2.500zM17 12v8.500',
  train: 'M3 12h18M6.500 7.500v9M17.500 7.500v9',
  progress: 'M4 17.500 9.500 12l3.500 3.500L20 8M14.500 7.500H20V13',
};
$('#nav').innerHTML = APP.map((n) => option(`<i class="ic"><svg data-ink stroke-width="2.4" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="${SIGNS[n]}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></i><span>${n[0].toUpperCase() + n.slice(1)}</span>`, 'tab')).join('');
group('nav', '#nav', { lens: tab, role: 'tab', pad: 0, inset: '.ic', onPick: (i, at, same) => same || flow.go(APP[i]) });
$('#plus').addEventListener('click', () => toAdd(null));
$('#back1').addEventListener('click', () => {
  if (flow.name === 'add') flow.go(before);
  else if (flow.name === 'gym') flow.go('train');
  else flow.back();
});

/* ---------- welcome: a meal is put on the table, and its calories add up ---------- */
const SERVED = [['dal', 'Dal', 126], ['roti', 'Roti', 73], ['chai', 'Chai', 55]],
  sofar = new Digits($('#sofar'));
let counted = 0;
$('#demo').innerHTML = SERVED.map(([id, name, k]) => `<button type="button" role="radio" class="${id}" aria-label="${name}, ${k} calories"><img data-ink data-cast="" src="img/${id}.webp" alt="" /><span class="cap"><span data-ink>${name}</span><b data-ink>${k}</b></span></button>`).join('');
group('demo', '#demo', { lens: main, inset: '.cap', pad: 0, slide: false, onPick(i) {
  stopServing();
  land($$('#demo img')[i], { up: 34, dur: 0.45 });
  count2(i);
} });
const count2 = (i, quick) => sofar.set(fmt((counted += SERVED[i][2])), quick);
const stopServing = () => [0, 1, 2].forEach((i) => {
  if (!running.delete(`serve${i}`)) return;
  $$('#demo img')[i].style.opacity = $$('#demo .cap')[i].style.opacity = '';
  count2(i);
});
/** Lays the three things out for the room there is. */
function setTable() {
  const box = $('#demo'),
    [w, h] = [box.clientWidth, box.clientHeight],
    k = Math.min(1.12, (h - 50) / 200),
    put = (cls, x, y, wide) => ($(`.${cls}`, box).style.cssText = `left:${(x * w - (wide * k) / 2).toFixed(1)}px;top:${(y * k).toFixed(1)}px;width:${(wide * k).toFixed(1)}px`);
  put('roti', 0.74, -34, 188);
  put('dal', 0.3, 18, 204);
  put('chai', 0.58, 126, 82);
}

/* ---------- the two people ---------- */
let peopleAt = null;
function pairAt() {
  const page = flow.el('sex'),
    hid = page.hidden;
  page.hidden = false;
  const boxes = $$('#sex img').map((el) => boxOf(el));
  page.hidden = hid;
  const s = (boxes[0][3] * 2) / STILL.tall;
  peopleAt = [room.w / 2, boxes[0][1] + boxes[0][3] - STILL.foot * s, s];
  room.figures = $$('#sex img').map((el, i) => ({ el, limbs: ATHLETE.standing(i === 1, STILL.yaw[i], (boxes[i][0] - room.w / 2) / s + STILL.off[i]).limbs }));
  return peopleAt;
}
/** How the two stills were taken (tools/stills.mjs): decimetres from top to bottom, how far the feet are from the lower edge, and which way they look. */
const STILL = { tall: 18.6, foot: 0.75, yaw: [-24, -24], off: [0, 0] };

/* ---------- screens ---------- */
const enterChoice = (name) => () => {
  groups[name].show(true);
  if (name !== 'pace') coinOn = groups[name];
  ready();
};
const leaveChoice = (name) => () => groups[name].show(false);
const need = () => {
  if (!past.kg.length) live();
};
/** Puts the scale where this screen leaves room for it. */
function scaleHere(name, on) {
  const el = $('#scale');
  if (on) {
    const [x, y] = boxOf($('.place', flow.el(name)));
    el.hidden = false;
    el.style.left = `${(x - el.offsetWidth / 2).toFixed(1)}px`;
    el.style.top = `${(y - el.offsetHeight / 2).toFixed(1)}px`;
  }
  show(el, on, { y: 30 });
}
const crown = $('#crown');
const all = {
  launch: {
    enter() {
      button('');
      open();
    },
  },
  welcome: {
    enter() {
      button('Continue with Google', { sign: GOOGLE, f: () => flow.next() });
      const g = groups.demo;
      g.i = -1;
      g.show(true);
      counted = 0;
      sofar.set('0', true);
      setTable(); // the number stands above it and takes its room first
      SERVED.forEach((_, i) => {
        const img = $$('#demo img')[i],
          cap = $$('#demo .cap')[i];
        img.style.opacity = cap.style.opacity = 0;
        after(`serve${i}`, 0.45 + i * 0.85, () => {
          land(img, { up: 150, dur: 0.62 });
          tween(cap, 0.3, (x) => (cap.style.opacity = x === 1 ? '' : x.toFixed(3)), { delay: 0.36 });
          after(`serve${i}b`, 0.42, () => {
            count2(i);
            g.pick(i, middleOf(cap), true);
          });
        });
      });
    },
    leave() {
      for (const i of [0, 1, 2]) {
        running.delete(`serve${i}`);
        running.delete(`serve${i}b`);
      }
      groups.demo.show(false);
      main.on.to = 0;
    },
  },
  sex: { enter: enterChoice('sex'), leave: leaveChoice('sex') },
  age: {
    enter() {
      ageDial.show(true);
      ready();
    },
    tick: (dt) => ageDial.tick(dt),
    leave: () => ageDial.show(false),
  },
  height: {
    enter() {
      room.who((me.sex ??= 'm'));
      room.most = 1.36; // room for the tallest
      room.act('stand', [], -20);
      room.on.to = 1;
      main.ink = cmInk;
      cmInk.dirty = true;
      this.tick(0);
      main.on.to = 1;
      ready();
    },
    tick(dt) {
      wheels.height.scrub.tick(dt);
      const who = me.sex === 'f' ? ATHLETE.CROWN.f : ATHLETE.CROWN.m,
        [, y, s] = room.end.at,
        p = (room.end.pitch[0] * Math.PI) / 180,
        [, my, , mb] = boxOf($('#tall'));
      room.grow.to = me.heightCm / 10 / who;
      const z = room.grow.v * who,
        w = room.end.away[0] / (room.end.away[0] - z * Math.sin(p));
      crown.style.transform = `translate3d(0,${(y - z * Math.cos(p) * w * s - (my - mb) - 3).toFixed(1)}px,0)`;
      main.cover($('#cm'));
    },
    leave() {
      room.most = 0;
      room.on.to = 0;
      main.on.to = 0;
    },
  },
  weight: {
    enter() {
      scaleHere('weight', true);
      weigh($('#scale'), me.kg);
      ready();
    },
    tick: (dt) => wheels.weight.scrub.tick(dt),
    leave: (next) => next !== 'goal' && scaleHere('weight', false),
  },
  goal: {
    enter() {
      const s = wheels.goal.scrub,
        low = Math.min(healthyKg(me.heightCm), me.kg);
      s.range(low, me.kg);
      const to = clamp(me.goalKg, low, me.kg);
      // the number runs down from what they weigh now
      s.set(me.kg);
      s.goal = to;
      s.tick(0);
      scaleHere('goal', true);
      ready();
    },
    tick: (dt) => wheels.goal.scrub.tick(dt),
    leave: (next) => next !== 'weight' && scaleHere('goal', false),
  },
  week: {
    enter() {
      const i = groups.week.i;
      room.who((me.sex ??= 'm'));
      room.grow.jump(clamp(me.heightCm / 173.5, 0.9, 1.08));
      room.act(...(i >= 0 ? DOES[i] : ['stand', [], -24]));
      room.on.to = 1;
      enterChoice('week')();
    },
    leave() {
      room.on.to = 0;
      groups.week.show(false);
    },
  },
  food: { enter: enterChoice('food'), leave: leaveChoice('food') },
  target: {
    enter() {
      me.activity ??= 1.375;
      me.sex ??= 'm';
      me.diet ??= 'veg';
      kcal.set('0,000', true);
      for (const t of partTubes) t.set(0, true);
      aim();
      $$('#daily img').forEach((img, i) => land(img, { up: 80, delay: 0.16 + i * 0.13 }));
      groups.pace.i = PACES.indexOf(me.pace);
      groups.pace.mark();
      groups.pace.show(true, true);
      main.on.to = 0;
      button('Start', {
        f() {
          if (!day.items.length) {
            firstDay = true;
            water.ml = 0;
          }
          flow.go('today');
        },
      });
    },
    leave() {
      groups.pace.show(false);
      side.on.to = 0;
    },
  },
  today: {
    enter(was, opt) {
      need();
      opened = groups.log.i = -1;
      today(opt.jump);
      groups.log.show(true);
      button('');
    },
    leave() {
      groups.log.show(false);
      main.on.to = 0;
      show($('#undo'), false);
    },
  },
  meals: {
    enter(was) {
      const g = groups.meal;
      if (g.i < 0 || was !== 'meals') g.i = nextMeal();
      g.mark();
      g.show(true);
      groups.dish.show(true);
      menu();
    },
    leave() {
      groups.meal.show(false);
      groups.dish.show(false);
      main.on.to = side.on.to = 0;
    },
  },
  add: {
    enter(was) {
      if (was && was !== 'add') before = APP.includes(was) ? was : 'today';
      if (groups.slot.i < 0) groups.slot.i = nextMeal();
      groups.slot.mark();
      groups.slot.show(true);
      $('#type').value = '';
      picked.clear();
      for (const o of onThali.values()) o.el.remove();
      onThali.clear();
      shelve();
    },
    leave() {
      groups.slot.show(false);
      side.on.to = 0;
      $('#type').blur();
      for (const l of many) l.on.to = 0;
      holds.clear();
    },
  },
  train: {
    enter() {
      liftRows();
      room.who(me.sex || 'm');
      room.grow.jump(1);
      room.turns = true;
      room.on.to = 1;
      const g = groups.lift;
      g.i = -1;
      g.read();
      g.show(true);
      g.pick(0, null, false);
    },
    leave(next) {
      groups.lift.show(false);
      main.on.to = 0;
      if (next !== 'gym') this.off();
    },
    off() {
      room.on.to = 0;
      room.turns = false;
    },
  },
  gym: {
    enter() {
      if (!gym.moves.length || gym.over) startWorkout();
      gym.lifted = 0;
      room.who(me.sex || 'm');
      room.turns = true;
      room.on.to = 1;
      work();
    },
    tick(dt) {
      wheels.load.scrub.tick(dt);
      if (!gym.resting) return;
      gym.resting = Math.max(0, gym.resting - dt * 8); // eight times as fast, for looking at it
      const text = clock(gym.resting);
      if (text !== clockBig.text) clockBig.set(text, true);
      if (!gym.resting) work();
    },
    leave(next) {
      groups.sets.show(false);
      side.on.to = 0;
      gym.resting = 0;
      if (next !== 'train') all.train.off();
    },
  },
  progress: {
    enter(was, opt) {
      need();
      const g = groups.what;
      g.i = tabAt;
      g.mark();
      g.show(true);
      curve = [];
      bead.on.to = 1;
      graph(opt.jump);
      button('');
      settle = Clock.t + 1.4;
    },
    tick: (dt, t) => t < settle && point(true), // the bead stays on the line while the page glides in
    leave() {
      groups.what.show(false);
      side.on.to = 0;
      bead.on.to = 0;
    },
  },
};

const flow = new Flow(
  [['launch', 'From the start'], ['welcome', 'Welcome'], ['sex', 'Male or female'], ['age', 'Age'], ['height', 'Height'], ['weight', 'Weight'], ['goal', 'Goal weight'], ['week', 'Normal week'], ['food', 'What you eat'], ['target', 'Daily target'], ['today', 'Today'], ['meals', 'Meals'], ['add', 'Add food'], ['train', 'Train'], ['gym', 'Workout'], ['progress', 'Progress']],
  all,
  (was, name, opt, enter) => {
    if (opt.jump) {
      for (const k of ['launch', 'leaving']) running.delete(k);
      room.open(false);
      if (APP.includes(name) || ['add', 'gym'].includes(name)) pretend();
      if (['height', 'week', 'train', 'gym'].includes(name)) room.who((me.sex ??= 'm'));
    }
    if (name === 'meals') groups.meal.i = nextMeal();
    room.to(LOOKS[name]());
    const old = was && flow.el(was);
    const arrive = () => {
      const el = flow.el(name),
        kids = [...el.children].filter((k) => !k.matches('.brand, .stand, .place'));
      for (const k of kids) if (!k.classList.contains('dial')) k.style.opacity = k.style.transform = '';
      el.hidden = false; // a hidden page would keep its old place
      el.scrollTop = 0;
      $('#top').style.translate = '';
      coinOn = null;
      frame(name);
      room.glass.clip = el.classList.contains('page') ? [0, room.h - ({ meals: 166, train: 166 }[name] || 92)] : null;
      enter();
      if (was && name !== 'launch' && name !== 'gym') bring(kids, { gap: 0.045, delay: was === 'launch' ? 0.45 : 0 });
    };
    if (!old || opt.jump || still.matches) return arrive();
    if (!['weight', 'goal'].includes(name)) main.on.to = name === was ? 1 : main.on.to;
    send([...old.children].filter((k) => !k.matches('.brand, .stand, .place')));
    after('leaving', 0.18, arrive);
  },
);
room.casting = () => flow.live && flow.el(flow.live);
/** What stands around a screen: the way back, the count and the bar. */
function frame(name) {
  const q = QS.indexOf(name),
    app = APP.indexOf(name);
  $('#back1').hidden = q < 0 && !['target', 'add', 'gym'].includes(name);
  $('#count').textContent = q < 0 ? '' : `${q + 1} of ${QS.length}`;
  if (app >= 0) {
    const g = groups.nav,
      here = !$('#nav').hidden;
    if (!here) Object.assign($('#nav'), { hidden: false }).style.transform = '';
    g.i = app;
    g.mark();
    g.show(true, !here);
    $('#nav').hidden = !here;
  } else {
    groups.nav.show(false);
    tab.on.to = 0;
  }
  if (!['sex', 'age', 'height', 'week', 'food', 'welcome', 'meals', 'train'].includes(name)) main.on.to = 0;
  show($('#nav'), app >= 0, { y: 40 });
  show($('#plus'), app >= 0, { y: 60 });
  if (name !== 'launch') title(name === 'welcome' ? 1 : 2);
}

/* ---------- opening ---------- */
const words = $$('#mark b'),
  brand = $$('.brand span');
let titleAt = 0;
/** 0 large in the middle of the screen, 1 small in the corner, 2 gone. */
function title(to, dur = 0.8) {
  const a = rect(stage),
    page = flow.el('welcome'),
    hidden = page.hidden;
  if (to === 2) {
    const from = titleAt === 2 ? 0 : 1;
    titleAt = 2;
    return tween('title', from ? 0.2 : 0, (x) => ($('#mark').style.opacity = (from * (1 - x)).toFixed(3)));
  }
  page.hidden = false;
  const small = brand.map((b) => rect(b)).map((b) => [b.left - a.left, b.top - a.top, b.height]);
  page.hidden = hidden;
  const size = parseFloat(getComputedStyle(words[0]).fontSize),
    line = size * 0.93,
    y0 = room.h * 0.46 - line * 1.5,
    from = titleAt === 2 ? 1 : titleAt;
  titleAt = to;
  $('#mark').style.opacity = 1;
  tween('title', still.matches || from === to ? 0 : dur, (x) => {
    const k = lerp(from, to, x);
    words.forEach((b, i) => {
      const s = lerp(1, 22 / size, k);
      b.style.transform = `translate3d(${lerp(18, small[i][0], k).toFixed(2)}px,${lerp(y0 + line * i, small[i][1] + 1, k).toFixed(2)}px,0) scale(${s.toFixed(4)})`;
    });
  }, { curve: ease.inOut });
}
function open() {
  titleAt = 0;
  title(0);
  if (!room.ok || still.matches) return void after('launch', 1.3, () => flow.name === 'launch' && flow.go('welcome'));
  room.open(true);
  tween('launch', 1.75, (x) => (room.flood = lerp(2.7, -3.4, x)), {
    delay: 0.75,
    curve: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
    end: () => {
      room.open(false);
      after('launch', 0.4, () => flow.name === 'launch' && flow.go('welcome'));
    },
  });
  tween('calm', 2.6, (x) => {
    room.flow = lerp(0.36, 0.2, x);
    room.wave = lerp(0.055, 0.03, x);
  });
}
stage.addEventListener('click', () => {
  // a tap does not have to wait for the end of the opening
  if (flow.name === 'launch' && room.flood < -8 && running.has('launch')) flow.go('welcome');
});

everyFrame((t, dt) => {
  for (const k in wheels) {
    const w = wheels[k],
      s = w.scrub;
    w.turn = (s.x / s.step) * w.px;
    w.held.to = s.held ? 1 : 0;
  }
  // the coin
  const g = coinOn,
    on = !!g && g.live && g.i >= 0;
  coinUp.to = on ? 1 : 0;
  coinUp.step(dt);
  coin.style.visibility = coinUp.v > 0.02 && room.ok ? 'visible' : 'hidden';
  const p = main.parts[0],
    big = p.h.v > 60; // on a pane the coin sits in the corner, on a row at its end
  if (on) Object.assign(coin, { _x: main.x + p.w.v - (big ? 32 : 40), _y: big ? main.y - p.h.v + 32 : main.y });
  coin.style.transform = `translate3d(${((coin._x || 0) - 19).toFixed(1)}px,${((coin._y || 0) - 19).toFixed(1)}px,0) scale(${Math.max(0, coinUp.v).toFixed(3)})`;
});
/** Whatever lies on something stays on it when the page moves or the window changes. */
function stay() {
  if (flow.moving) return;
  for (const k in groups) if (groups[k].live && groups[k].i >= 0) groups[k].rest(true);
  laid(true);
  if (flow.live === 'progress') point(true);
}
for (const p of $$('.page')) p.addEventListener('scroll', stay, { passive: true });
room.onSize = () => {
  if (!flow.live || flow.moving) return;
  room.to(LOOKS[flow.live](), 0);
  for (const k in groups) groups[k].ink.dirty = true;
  foodsInk.dirty = cmInk.dirty = true;
  if (flow.live === 'age') ageDial.show(true, true);
  if (flow.live === 'progress') graph(true);
  if (flow.live === 'welcome') setTable();
  if (['weight', 'goal'].includes(flow.live)) scaleHere(flow.live, true);
  if (flow.live === 'add') dish();
  stay();
  if (titleAt < 2 && !running.has('title')) title(titleAt, 0);
};

document.fonts.ready.then(() => {
  for (const k in groups) groups[k].ink.dirty = true;
  room.size();
  flow.go('launch');
  startClock();
});
Glass.all.forEach((l) => l.on.jump(0));
