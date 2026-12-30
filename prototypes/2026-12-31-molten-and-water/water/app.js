'use strict';
/* global $, $$, ACTIVITY, DAYS, DIETS, FLOOR, FOODS, MEALS, PACES, WORKOUT, Choice, Clock, Digits, Flow, Glass, Lens, Scene, Spring, Tape, Words, add, afloat, after, arrival, bend, buzz, calm, change, clamp, clock, dateOf, day, dishesFor, drift, ease, eaten, esc, everyFrame, feet, fmt, fromDish, healthyKg, hold, kilo, left, lerp, lifts, live, lostSoFar, make, me, middleOf, nextMeal, one, past, plan, portion, pretend, putBack, read, rect, remove, running, sayDate, show, smooth, spot, startClock, still, sum, tween, twoLines, usual */
// Water: the screens. White things float, glass lies on what is chosen, and every part of the app has its own colour,
// which spreads through the water from the place that was touched.

const stage = $('#stage'),
  scene = new Scene(stage),
  INK = [0.004, 0.01, 0.43],
  QS = ['sex', 'age', 'height', 'weight', 'goal', 'week', 'food'],
  PAGES = ['eaten', 'meals', 'add', 'train', 'progress'];

/* ---------- the pieces of glass ---------- */
const main = new Lens({ order: 1, tall: 25, bevel: 21, dome: 0.14, mag: 1.02, slim: 0.42, inkC: INK }), // goes from answer to answer, onto the tape and the next set
  side = new Lens({ order: 2, tall: 15, bevel: 12, mag: 1.02, inkC: INK }), // on one of a few, side by side
  tube = new Lens({ order: 3, tall: 15, bevel: 13, mag: 1, inkC: INK }), // the part of the day that is eaten
  bead = new Lens({ order: 3, tall: 15, bevel: 15, dome: 0.4, mag: 1.2, inkC: INK }), // on the line
  many = Array.from({ length: 8 }, () => new Lens({ order: 1, tall: 17, bevel: 14, mag: 1.01, inkC: INK })); // on every food that is taken
/** Until when the glass follows things that are still drifting to their place. */
let ride = 0;

/* ---------- signs ---------- */
const sign = (d, ink = '') => `<svg${ink} stroke-width="2.6" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  SIGNS = {
    eaten: 'M4 11.500h16a8 8 0 0 1-5 7.400v.600H9v-.600a8 8 0 0 1-5-7.400zM9 7.700c0-1.600 1.300-1.600 1.300-3.200M13.700 7.700c0-1.600 1.300-1.600 1.300-3.200',
    meals: 'M7 3.500v6a2.500 2.500 0 0 0 5 0v-6M9.500 12v8.500M17 3.500c-1.800 1.200-2.500 3.300-2.500 6 0 1.600.900 2.500 2.500 2.500zM17 12v8.500',
    train: 'M3 12h18M6.500 7.500v9M17.500 7.500v9',
    progress: 'M4 7l5.500 6 3.500-3.500 7 7M20 11.500v5h-5',
    add: 'M12 5v14M5 12h14',
  },
  TICK = 'M5.500 12.500 10 17l8.500-9.500',
  dye = (name) => `<i class="dye" style="--a:${FLOOR[name][0]};--b:${FLOOR[name][2]};--c:${FLOOR[name][1]}">${sign(SIGNS[name])}</i>`,
  GOOGLE = '<i class="g"><svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.900h3.700c2.200-2 3.400-5 3.400-8.500z"/><path fill="#34A853" d="M12 23.500c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A11.500 11.500 0 0 0 12 23.500z"/><path fill="#FBBC05" d="M5.600 14.200a6.900 6.900 0 0 1 0-4.400v-3H1.800a11.500 11.500 0 0 0 0 10.400l3.800-3z"/><path fill="#EA4335" d="M12 5.100c1.700 0 3.200.6 4.400 1.700l3.300-3.300A11.500 11.500 0 0 0 1.800 6.800l3.800 3C6.500 7.100 9 5.100 12 5.100z"/></svg></i>';

/* ---------- the dark button ---------- */
const go = $('#go');
function button(text, { on = true, f, html, end = '' } = {}) {
  go.hidden = !text;
  go.onclick = f ? (e) => f(e.detail ? spot(e) : middleOf(go)) : null;
  go.disabled = !on;
  go.classList.toggle('on', on);
  go.classList.remove('resting');
  const s = $('span', go),
    inside = html ?? esc(text || '');
  $('.dye', go)?.remove();
  if (end) go.append(make(end));
  afloat();
  if (s.dataset.t === inside) return;
  s.dataset.t = inside;
  s.innerHTML = inside;
  if (text && !still.matches) tween('word', 0.35, (x) => (s.style.translate = x === 1 ? '' : `0 ${((1 - x) * 9).toFixed(1)}px`));
}

/* ---------- groups of choices ---------- */
const groups = {},
  ink = (t) => `<span data-ink>${esc(t)}</span>`,
  two = (a, b) => `<span class="lines">${ink(a)}<small data-ink>${esc(b)}</small></span>`,
  option = (html, role = 'radio', look = '') => `<button type="button" role="${role}"${look && ` class="${look}"`}>${html}</button>`;
/** Where the glass lies, the white is gone and the water shows through. */
function group(name, el, { onPick, flat, ...opt }) {
  const g = (groups[name] = new Choice($(el), { pad: 3, onPick, ...opt }));
  g.ink.plates = () => (flat ? [[g.el], ...(g.i < 0 ? [] : [[g.items[g.i], true]])] : g.items.filter((_, i) => i !== g.i).map((b) => [b]));
  return g;
}
const answers = (name, el, list, set) => {
  $(el).innerHTML = list.map(([html]) => option(html, 'radio', 'tile')).join('');
  group(name, el, {
    lens: main,
    onPick(i) {
      set(list[i][1]);
      scene.turn.to = (i - (list.length - 1) / 2) * 20;
      ready();
    },
  });
};
answers('sex', '#sex', [[ink('Male'), 'm'], [ink('Female'), 'f']], (v) => (me.sex = v));
answers('week', '#week', [
  [two('Mostly sitting', 'little exercise'), ACTIVITY[0].v],
  [two('On your feet', 'or 1 or 2 workouts'), ACTIVITY[1].v],
  [two('3 to 5 workouts', 'a week'), ACTIVITY[2].v],
  [two('6 or 7 hard workouts', 'a week'), ACTIVITY[3].v],
], (v) => (me.activity = v));
answers('food', '#diet', DIETS.map((d) => [d.v === 'egg' ? `<span class="near">${ink('Veg')}<span class="sum" data-ink>+</span>${ink('egg')}</span>` : ink(d.label), d.v]), (v) => (me.diet = v));
/** As long as nothing is chosen, the glass waits in the free water above the answers. */
function wait(name, now) {
  const el = $('.opts', flow.el(name)),
    top = rect(stage).top,
    [y0, y1] = [rect(el.previousElementSibling).bottom - top, rect(el).top - top],
    r = Math.min(42, (y1 - y0 - 44) / 2);
  main.on.to = r > 22 ? 1 : 0;
  if (r > 22) main.put(scene.w * 0.76, (y0 + y1) / 2, r, r, r, now);
}
/** The button wakes up when the question is answered. */
function ready() {
  const need = { sex: me.sex, week: me.activity, food: me.diet }[flow.name];
  button('Continue', { on: need === undefined || need !== null, f: (at) => flow.next({ at }) });
}

/* ---------- numbers ---------- */
const tapes = {};
function tape(name, opt, say) {
  const el = $(`[data-step="${name}"]`),
    from = opt.value,
    t = (tapes[name] = new Tape($('.tape', el), {
      lens: main,
      ...opt,
      onInput(v, first) {
        if (!scene.ok) t.eye.textContent = t.say(v);
        say(v, $('.fine p', el));
        if (!first && t?.live) scene.turn.to = clamp(((v - from) / opt.step) * 0.9, -40, 40);
      },
    }));
  for (const b of $$('.fine button', el))
    hold(b, () => {
      t.scrub.nudge(+b.dataset.n);
      const [x, y] = middleOf(t.el);
      scene.touch(x, y, -b.dataset.n * 18, 0, 0.1, 0.4);
    });
}
const KILOS = { min: 35, max: 250, step: 0.5, px: 11, each: 10, mid: 2, half: [106, 76], big: 84, say: one, text: (v) => `${v} kilos` };
tape('age', { min: 18, max: 100, step: 1, value: me.age, px: 22, each: 5, mid: 5, label: 'Age', text: (v) => `${v} years` }, (v, unit) => {
  me.age = v;
  unit.textContent = 'years';
});
tape('height', { min: 120, max: 230, step: 1, value: me.heightCm, px: 12, each: 10, mid: 5, half: [94, 82], label: 'Height', text: (v) => `${v} centimetres` }, (v, unit) => {
  me.heightCm = v;
  unit.innerHTML = `cm<br>${feet(v)[0]} ft ${feet(v)[1]} in`;
});
tape('weight', { ...KILOS, value: me.kg, label: 'Weight' }, (v, unit) => {
  me.kg = v;
  unit.textContent = 'kg';
});
tape('goal', { ...KILOS, value: me.goalKg, label: 'Goal weight' }, (v, unit) => {
  me.goalKg = v;
  const d = Math.round((me.kg - v) * 2) / 2;
  unit.innerHTML = d > 0 ? `kg<br>${kilo(d)} kg to lose` : 'kg<br>as you are now';
});
let scale = 0;
tape('weigh', { ...KILOS, step: 0.1, px: 10, each: 10, mid: 5, value: 80, label: 'Weight today' }, (v, unit) => {
  scale = Math.round(v * 10) / 10;
  unit.textContent = 'kg';
});

/* ---------- target ---------- */
const kcal = new Digits($('#kcal'));
$('#pace').innerHTML = PACES.map((p) => option(ink(`${p} kg`))).join('');
group('pace', '#pace', {
  lens: main,
  flat: true,
  onPick(i) {
    me.pace = PACES[i];
    aim();
  },
});
function aim(quick) {
  const t = plan(),
    slow = t.pace < me.pace - 0.05,
    date = arrival(me.kg, t.pace);
  kcal.set(fmt(t.kcal), quick);
  $('#tP').textContent = t.protein;
  $('#tC').textContent = t.carbs;
  $('#tF').textContent = t.fat;
  $('#when').textContent = !date ? 'You stay at the weight you have.' : slow ? `${fmt(t.kcal)} is as low as we go. ${kilo(me.goalKg)}\u00a0kg around ${sayDate(date)}.` : `${kilo(me.goalKg)}\u00a0kg around ${sayDate(date)}.`;
}

/* ---------- home: today, and a tile for everything else ---------- */
const leftBig = new Digits($('#left')),
  share = new Spring(0, 1.05, 0.86),
  bar = $('#bar');
/** How far the glass reaches along the bar. */
const reach = (w) => Math.max(52, w * clamp(share.v, 0, 1));
tube.ink = new Words(bar);
tube.ink.below = (x, w, h) => {
  const from = reach(w) + 3;
  if (from > w - 6) return;
  x.beginPath();
  x.roundRect(from, 0, w - from, h, [0, 26, 26, 0]);
  x.fill();
};
$('#tiles').innerHTML = [['eaten', 'Eaten today'], ['meals', 'Meals'], ['train', 'Train'], ['progress', 'Progress']]
  .map(([n, t]) => `<button type="button" class="tile bob door" data-to="${n}">${dye(n)}<div><strong>${t}</strong><small>&nbsp;</small></div></button>`)
  .join('');
$('#macros').innerHTML = ['Protein', 'Carbs', 'Fat'].map((n) => `<div><dt>${n}</dt><dd><b></b> <span></span><i></i></dd></div>`).join('');
function home(quick) {
  const t = plan(),
    l = left(),
    facts = {
      eaten: day.items.length ? `${day.items.length} ${day.items.length === 1 ? 'food' : 'foods'}` : 'Nothing yet',
      meals: `${MEALS[nextMeal()]} ideas`,
      train: job.over ? 'Done today' : WORKOUT,
      progress: `Goal ${kilo(me.goalKg)} kg`,
    };
  $('#date').textContent = sayDate(new Date(), { weekday: 'long', day: 'numeric', month: 'short' });
  leftBig.set(fmt(Math.abs(l)), quick);
  $('#leftWord').textContent = `calories ${l < 0 ? 'over' : 'left of'} ${fmt(t.kcal)}`;
  $('#ate').textContent = `${fmt(eaten())} eaten`;
  bar.setAttribute('aria-label', `${fmt(eaten())} of ${fmt(t.kcal)} calories eaten`);
  bar.style.setProperty('--part', `${clamp((eaten() / t.kcal) * 100, 0, 100).toFixed(1)}%`);
  share.to = eaten() / t.kcal;
  if (quick) share.jump(share.to);
  tube.ink.dirty = true;
  [['p', t.protein], ['c', t.carbs], ['f', t.fat]].forEach(([k, want], i) => {
    const d = $('#macros').children[i];
    $('b', d).textContent = Math.round(sum(k));
    $('span', d).textContent = `of ${want} g`;
    $('i', d).style.setProperty('--part', `${clamp((sum(k) / want) * 100, 0, 100).toFixed(1)}%`);
  });
  for (const d of $$('.door')) $('small', d).textContent = facts[d.dataset.to];
}
$('#tiles').addEventListener('click', (e) => {
  const d = e.target.closest('.door');
  if (!d || flow.moving) return;
  const to = d.dataset.to;
  carry($('strong', d), $('h1', flow.el(to)));
  flow.go(to, { at: middleOf($('.dye', d)) });
});
/** The word on a tile becomes the title of its page, and goes back to the tile again. */
let landed = null;
function carry(from, to) {
  landed?.();
  if (still.matches) return;
  const look = (el) => {
      const s = el.closest('[data-step]'),
        h = s.hidden;
      s.hidden = false;
      const b = rect(el),
        size = parseFloat(getComputedStyle(el).fontSize);
      s.hidden = h;
      return [b.left - a.left, b.top - a.top, size];
    },
    a = rect(stage),
    p = look(from),
    q = look(to),
    word = stage.appendChild(make(`<p id="ghost" aria-hidden="true">${esc(to.textContent)}</p>`));
  from.style.visibility = to.style.visibility = 'hidden';
  landed = () => {
    landed = null;
    running.delete('carry');
    word.remove();
    from.style.visibility = to.style.visibility = '';
  };
  tween('carry', 0.62, (x) => {
    const [l, t, s] = p.map((v, i) => lerp(v, q[i], x));
    word.style.transform = `translate3d(${l.toFixed(2)}px,${t.toFixed(2)}px,0) scale(${(s / 36).toFixed(4)})`;
  }, { curve: (x) => 1 - Math.pow(1 - x, 3), end: landed });
}

/* ---------- what was eaten ---------- */
const step = (n, label) => `<button type="button" class="step ${n < 0 ? 'less' : 'plus'}" data-n="${n}" aria-label="${esc(label)}">${sign(n < 0 ? 'M6 12h12' : 'M12 6v12M6 12h12', ' data-ink')}</button>`,
  half = (n) => (n === 0.5 ? '½' : n % 1 ? `${Math.floor(n)}½` : String(n)),
  mealOf = (i) => day.items.filter((x) => x.meal === i);
function log() {
  $('#log').innerHTML = MEALS.map((m, i) => {
    const list = mealOf(i);
    return `<div class="tile meal" data-meal="${i}"><div><strong>${m}</strong>${list.length ? `<b class="sumup">${fmt(sum('kcal', list))}</b>` : ''}<button type="button" class="pill">Add</button></div>${list
      .map((x) => `<div class="item" data-key="${x.key}"><p>${esc(x.food.name)}<span>${half(x.n)} · ${fmt(x.kcal)} calories</span></p>${step(-1, `Less ${x.food.name}`)}${step(1, `More ${x.food.name}`)}</div>`)
      .join('')}</div>`;
  }).join('');
  afloat();
}
$('#log').addEventListener('click', (e) => {
  const line = e.target.closest('.item'),
    n = +e.target.closest('.step')?.dataset.n;
  if (e.target.closest('.pill')) return toAdd(+e.target.closest('.meal').dataset.meal, spot(e));
  if (!line || !n) return;
  const x = day.items.find((v) => v.key === +line.dataset.key),
    to = x.n + (n > 0 ? (x.n < 1 ? 0.5 : 1) : x.n <= 1 ? -0.5 : -1);
  if (to <= 0) {
    remove(x);
    undo(`${x.food.name} removed`);
  } else change(x, to);
  buzz(6);
  log();
});
function undo(text) {
  const u = $('#undo');
  u.innerHTML = `<span>${esc(text)}</span><button type="button">Undo</button>`;
  $('button', u).onclick = () => {
    show(u, false);
    putBack();
    log();
  };
  show(u, true);
  tween('undo', 0, () => {}, { delay: 5, end: () => show(u, false) });
}

/* ---------- meals: one dish at a time ---------- */
const tabs = (el, list) => ($(el).innerHTML = list.map((t) => option(ink(t), 'tab')).join(''));
tabs('#meal', MEALS);
let dishes = [],
  nth = 0;
const plate = $('#dish');
group('meal', '#meal', {
  lens: side,
  flat: true,
  role: 'tab',
  onPick(i, at, same) {
    if (same) return;
    scene.turn.to = (i - 1.5) * 18;
    nth = -1;
    dishes = dishesFor(i);
    another(i < (group.was ?? 0) ? 1 : -1);
    group.was = i;
  },
});
function serve() {
  const [name, [k, p], parts] = dishes[nth],
    [a, b] = twoLines(name),
    m = groups.meal.i;
  plate.innerHTML = `<h2>${esc(a)}</h2>${b ? `<p>${esc(b)}</p>` : ''}<ul>${parts.map(([f, n]) => `<li><span>${esc(f[0].toUpperCase() + f.slice(1))}</span><b>${n} g</b></li>`).join('')}</ul><div class="nums"><p><b>${k}</b>calories</p><p><b>${p} g</b>protein</p></div>`;
  button(`Add to ${MEALS[m].toLowerCase()}`, {
    f: (at) => {
      add([fromDish(dishes[nth], m)]);
      flow.go('home', { at });
    },
  });
}
/** The dish floats away to one side, and the next one comes from the other. */
function another(way = -1, from = 0) {
  const w = scene.w;
  const put = (x) => (plate.style.transform = x ? `translate3d(${x.toFixed(1)}px,0,0) rotate(${(x * 0.022).toFixed(2)}deg)` : '');
  const next = () => {
    nth = (nth + 1) % dishes.length;
    serve();
  };
  if (still.matches) return void (next(), put(0));
  tween('dish', 0.24, (x) => put(lerp(from, way * (w + 40), x)), {
    curve: (x) => x * x,
    end() {
      next();
      const y = plate.offsetTop + plate.offsetHeight / 2;
      tween('dish', 0.6, (x) => put(-way * (w + 40) * (1 - x)));
      scene.touch(w / 2, y, way * 60, 0, 0.16, 0.5);
    },
  });
}
$('#other').addEventListener('click', () => another());
{
  let from = null;
  plate.addEventListener('pointerdown', (e) => !e.button && !running.has('dish') && (from = { id: e.pointerId, at: spot(e), x: 0, t: Clock.t }));
  addEventListener('pointermove', (e) => {
    if (from?.id !== e.pointerId) return;
    from.x = spot(e)[0] - from.at[0];
    plate.style.transform = `translate3d(${from.x.toFixed(1)}px,0,0) rotate(${(from.x * 0.022).toFixed(2)}deg)`;
  });
  const end = (e) => {
    if (from?.id !== e.pointerId) return;
    const { x, t } = from;
    from = null;
    if (Math.abs(x) > 100 || (Math.abs(x) > 36 && Clock.t - t < 0.28)) return another(Math.sign(x), x);
    tween('dish', 0.45, (k) => (plate.style.transform = k === 1 ? '' : `translate3d(${(x * (1 - k)).toFixed(1)}px,0,0) rotate(${(x * (1 - k) * 0.022).toFixed(2)}deg)`));
  };
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
}

/* ---------- add food ---------- */
tabs('#slot', MEALS);
group('slot', '#slot', { lens: side, flat: true, role: 'tab', onPick: (i, at, same) => same || total() });
const picked = new Map(),
  foodsInk = new Words($('#foods'));
foodsInk.plates = () => $$('#foods .food:not(.has)').map((b) => [b]);
let shelf = [],
  before = 'home';
function toAdd(meal, at) {
  groups.slot.i = meal ?? nextMeal();
  flow.go('add', { at });
}
/** Breaks a name into short lines, because glass can only lie on whole lines. */
function wrap(text, most) {
  const out = [''];
  for (const w of text.split(' ')) {
    if (`${out[out.length - 1]} ${w}`.trim().length > most) out.push('');
    out[out.length - 1] = `${out[out.length - 1]} ${w}`.trim();
  }
  return out;
}
function shelve() {
  const typed = read($('#type').value),
    more = typed.rest.length > 1 ? FOODS.filter((f) => f.words.some((w) => w.startsWith(typed.rest))).slice(0, 5) : [],
    room = Math.floor(((scene.w - 52) / 2 - 30) / 9.8);
  shelf = [...new Set([...typed.found.map((x) => x.food), ...more, ...picked.keys(), ...usual(12)])].slice(0, 14);
  $('#foods').innerHTML = shelf
    .map((f) => `<div class="tile food" data-id="${f.id}"><strong class="lines">${wrap(f.name, room).map(ink).join('')}</strong><div>${step(-1, `Less ${f.name}`)}<small data-ink>${f.kcal}</small><output><span data-ink></span></output>${step(1, `More ${f.name}`)}</div></div>`)
    .join('');
  mark();
  afloat();
}
function mark() {
  for (const r of $$('#foods .food')) {
    const n = picked.get(shelf.find((f) => f.id === r.dataset.id)) || 0;
    r.classList.toggle('has', n > 0);
    $('output span', r).textContent = n ? half(n) : '';
  }
  foodsInk.dirty = true;
  total();
}
function total() {
  let k = 0;
  for (const [f, n] of picked) k += f.kcal * n;
  button(k ? `Add ${fmt(k)} calories` : 'Tap what you ate', {
    on: k > 0,
    f: (at) => {
      add([...picked].map(([f, n]) => portion(f, n, groups.slot.i)));
      picked.clear();
      flow.go('home', { at });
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
});
$('#type').addEventListener('keydown', (e) => e.key === 'Enter' && e.target.blur());
$('#foods').addEventListener('click', (e) => {
  const r = e.target.closest('.food');
  if (!r) return;
  const f = shelf.find((x) => x.id === r.dataset.id),
    d = +(e.target.closest('.step')?.dataset.n || 1),
    was = picked.get(f) || 0,
    n = clamp(was + (d < 0 && was === 1 ? -0.5 : d > 0 && was === 0.5 ? 0.5 : d), 0, 12);
  if (n) picked.set(f, n);
  else picked.delete(f);
  buzz(8);
  mark();
  laid(false, f, spot(e));
});
/** Glass on every food that is taken; a new piece falls where it was tapped. */
const holds = new Map();
function laid(now, fresh, at) {
  const rows = new Map($$('#foods .food').map((r) => [shelf.find((f) => f.id === r.dataset.id), r]));
  for (const [f, l] of [...holds])
    if (!picked.has(f) || !rows.has(f) || flow.live !== 'add') {
      l.on.to = 0;
      holds.delete(f);
    }
  if (flow.live !== 'add') return;
  for (const f of picked.keys()) {
    if (!rows.has(f)) continue;
    let l = holds.get(f);
    if (!l) {
      l = many.find((x) => ![...holds.values()].includes(x));
      if (!l) continue;
      holds.set(f, l);
      l.ink = foodsInk;
      l.on.jump(1);
      if (f === fresh && at) l.put(at[0], at[1], 7, 7, 7, true);
      else l.cover(rows.get(f), { pad: 3, now: true });
    }
    l.cover(rows.get(f), { pad: 3, now });
    l.on.to = 1;
  }
}

/* ---------- training: every set is a circle to tap ---------- */
const job = { moves: null, rest: 0, full: 1, over: false },
  liftsInk = new Words($('#lifts')),
  ahead = () => {
    const i = job.moves.findIndex((m) => m.done < m.sets);
    return i < 0 ? null : [i, job.moves[i].done];
  },
  circle = (at) => at && $(`.lift[data-i="${at[0]}"] .set[data-n="${at[1]}"]`);
liftsInk.plates = () => [...$$('.lift').map((b) => [b]), ...(circle(ahead()) ? [[circle(ahead()), true]] : [])];
function begin() {
  job.moves = lifts().map((m) => ({ ...m, done: 0 }));
  job.rest = 0;
  job.over = false;
}
function bench() {
  $('#lifts').innerHTML = job.moves
    .map((m, i) => `<div class="tile lift" data-i="${i}"><h2>${m.name}</h2><div class="load"><p>${m.reps} times</p>${step(-1, `Less weight, ${m.name}`)}<output></output>${step(1, `More weight, ${m.name}`)}</div><div class="sets">${Array.from({ length: m.sets }, (_, n) => `<button type="button" class="set" data-n="${n}" aria-label="${m.name}, set ${n + 1}"></button>`).join('')}</div></div>`)
    .join('');
  sets(true);
  afloat();
}
function sets(now) {
  const next = ahead();
  job.moves.forEach((m, i) => {
    const el = $(`.lift[data-i="${i}"]`);
    $('output', el).textContent = `${m.kg} kg`;
    $$('.set', el).forEach((b, n) => {
      const did = n < m.done;
      b.setAttribute('aria-pressed', did);
      if (b.classList.contains('did') !== did || !b.firstChild) b.innerHTML = did ? sign(TICK) : ink(n + 1);
      b.classList.toggle('did', did);
      b.classList.toggle('next', next?.[0] === i && next[1] === n);
    });
  });
  liftsInk.dirty = true;
  main.ink = liftsInk;
  const el = circle(next);
  main.on.to = el ? 1 : 0;
  if (el) main.cover(el, { pad: 6, now });
  foot();
}
function tap(i, n) {
  const m = job.moves[i],
    was = ahead();
  m.done = m.done === n + 1 ? n : n + 1;
  job.rest = m.done > n && ahead() ? (job.full = m.rest) : 0;
  buzz(12);
  sets();
  const next = ahead();
  if (next && was && next[0] !== was[0]) {
    const box = $('[data-step="train"] .scroll'),
      card = $(`.lift[data-i="${next[0]}"]`),
      to = clamp(card.offsetTop + card.offsetHeight / 2 - (box.clientHeight - 100) / 2, 0, box.scrollHeight - box.clientHeight),
      top = box.scrollTop;
    tween('scroll', still.matches ? 0 : 0.7, (x) => (box.scrollTop = lerp(top, to, x)), { curve: ease.soft });
  }
}
function foot() {
  const next = ahead();
  if (!next) return button('Finish workout', { f: (at) => flow.go('done', { at }) });
  if (!job.rest) return button(`Set ${next[1] + 1} done`, { f: () => tap(...next) });
  const skip = () => {
    job.rest = 0;
    foot();
  };
  button('Skip rest', { f: skip, html: `<b>${clock(job.rest)}</b>Skip rest` });
  go.classList.add('resting');
  go.style.setProperty('--p', `${((job.rest / job.full) * 100).toFixed(1)}%`);
}
$('#lifts').addEventListener('click', (e) => {
  const i = +e.target.closest('.lift')?.dataset.i,
    b = e.target.closest('.set'),
    s = e.target.closest('.step');
  if (b) tap(i, +b.dataset.n);
  if (!s) return;
  job.moves[i].kg = Math.max(0, job.moves[i].kg + s.dataset.n * 2.5);
  buzz(6);
  sets();
});

/* ---------- progress ---------- */
let curve = [],
  where = DAYS - 1,
  dot = null;
const wasBig = new Digits($('#was')),
  chart = $('#chart');
bead.ink = new Words(chart, (x) => {
  if (!curve.length) return;
  x.lineWidth = 7;
  x.lineCap = x.lineJoin = 'round';
  x.stroke(new Path2D(bend(curve)));
});
function graph(quick) {
  wasBig.set(one(Math.max(0, lostSoFar())), quick); // the words first: they decide how much room is left
  const date = arrival();
  $('#goalKg').textContent = `${kilo(me.goalKg)} kg`;
  $('#goalDay').textContent = date ? `around ${sayDate(date)}` : 'You are there';
  const l = calm(past.trend),
    w = chart.clientWidth,
    h = chart.clientHeight,
    lo = Math.min(...l),
    hi = Math.max(...l);
  const to = l.map((v, i) => [36 + ((w - 72) * i) / (l.length - 1), 88 + (h - 88 - 40) * (1 - (v - lo) / Math.max(0.5, hi - lo))]),
    from = curve.length ? curve : to.map(([x]) => [x, h - 30]);
  tween('curve', quick || still.matches ? 0 : 0.8, (x) => {
    curve = to.map(([a, b], i) => [lerp(from[i][0], a, x), lerp(from[i][1], b, x)]);
    $('#line').setAttribute('d', bend(curve));
    bead.ink.dirty = true;
    point(quick);
  });
}
function point(now) {
  const p = curve[where],
    a = rect(stage),
    b = rect(chart),
    tag = $('#tag');
  if (!p) return;
  bead.put(b.left - a.left + p[0], b.top - a.top + p[1], 26, 26, 26, now);
  tag.innerHTML = `<b>${one(past.kg[where])} kg</b>${where === DAYS - 1 ? 'Today' : sayDate(dateOf(where), { day: 'numeric', month: 'short' })}`;
  const wide = tag.offsetWidth / 2;
  tag.style.transform = `translate(${clamp(p[0] - wide, 20, b.width - wide * 2 - 20).toFixed(1)}px,${Math.max(0, p[1] - 100).toFixed(1)}px)`;
  dot ??= chart.appendChild(make('<i id="dot"></i>'));
  dot.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
}
{
  let on = false;
  const to = (e) => {
    const i = clamp(Math.round(((spot(e)[0] - rect(chart).left + rect(stage).left - 36) / (rect(chart).width - 72)) * (DAYS - 1)), 0, DAYS - 1);
    if (i === where) return;
    where = i;
    buzz(4);
    point();
  };
  chart.addEventListener('pointerdown', (e) => {
    on = true;
    chart.setPointerCapture?.(e.pointerId);
    bead.lift.to = 1;
    to(e);
  });
  chart.addEventListener('pointermove', (e) => on && to(e));
  for (const k of ['pointerup', 'pointercancel'])
    chart.addEventListener(k, () => {
      on = false;
      bead.lift.to = 0;
    });
}

/* ---------- screens ---------- */
const enterChoice = (name) => (was, opt) => {
    const g = groups[name];
    g.show(true, opt.jump);
    if (g.i < 0) wait(name, opt.jump);
    coinOn = g;
    ready();
  },
  leaveChoice = (name) => () => groups[name].show(false),
  enterTape = (name) => (was, opt) => {
    tapes[name].show(true, opt.jump);
    ready();
  },
  leaveTape = (name) => () => tapes[name].show(false),
  need = () => {
    if (!past.kg.length) live();
  };
let beat = 0;
group('demo', '#demo', { lens: main, onPick: () => (beat = Clock.t) });
const all = {
  launch: {
    enter() {
      button('');
      open();
    },
  },
  welcome: {
    enter(was, opt) {
      button('Continue with Google', { html: `${GOOGLE}Continue with Google`, f: (at) => flow.next({ at }) });
      if (groups.demo.i < 0) groups.demo.i = 1; // the drop that fell on the name becomes the glass on the middle one
      groups.demo.mark();
      groups.demo.show(true, opt.jump);
      beat = Clock.t + 0.6;
    },
    tick(dt, t) {
      if (t - beat < 2 || still.matches) return;
      beat = t;
      groups.demo.pick((groups.demo.i + 1) % 3, null, true);
      scene.turn.to = [-14, 4, 20][groups.demo.i];
    },
    leave: leaveChoice('demo'),
  },
  sex: { enter: enterChoice('sex'), leave: leaveChoice('sex') },
  week: { enter: enterChoice('week'), leave: leaveChoice('week') },
  food: { enter: enterChoice('food'), leave: leaveChoice('food') },
  age: { enter: enterTape('age'), leave: leaveTape('age') },
  height: { enter: enterTape('height'), leave: leaveTape('height') },
  weight: { enter: enterTape('weight'), leave: leaveTape('weight') },
  goal: {
    enter(was, opt) {
      const s = tapes.goal.scrub,
        low = Math.min(healthyKg(me.heightCm), me.kg);
      s.range(low, me.kg);
      s.set(clamp(me.goalKg, low, me.kg));
      s.tick(0);
      enterTape('goal')(was, opt);
    },
    leave: leaveTape('goal'),
  },
  target: {
    enter(was, opt) {
      me.activity ??= 1.375;
      me.sex ??= 'm';
      me.diet ??= 'veg';
      kcal.set('0,000', true);
      aim();
      groups.pace.i = PACES.indexOf(me.pace);
      groups.pace.mark();
      groups.pace.show(true, opt.jump);
      button('Start', { f: (at) => flow.go('home', { at }) });
    },
    leave: leaveChoice('pace'),
  },
  home: {
    enter(was, opt) {
      need();
      home(opt.jump);
      this.lay();
      button('Add food', { end: dye('add'), f: () => toAdd(null, middleOf($('.dye', go))) });
    },
    lay() {
      const a = rect(stage),
        b = rect(bar),
        w = reach(b.width),
        word = $('#ate'),
        x = share.to > 0 ? (w > word.offsetWidth + 40 ? 20 : w + 12) : 20; // beside the glass as long as it is too short for the words
      if (word._x !== x) word.style.transform = `translateX(${(word._x = x).toFixed(1)}px)`;
      tube.ink.dirty ||= word._was !== (word._was = rect(word).left);
      tube.put(b.left - a.left + w / 2, b.top - a.top + b.height / 2, w / 2 + 3, b.height / 2 + 3, b.height / 2 + 3, true);
      tube.on.to = share.to > 0 ? 1 : 0;
    },
    tick(dt) {
      if (Math.abs(share.to - share.v) > 1e-4 || Math.abs(share.vel) > 1e-3) {
        share.step(dt);
        tube.ink.dirty = true;
      }
      if (!flow.moving) this.lay();
    },
    leave: () => (tube.on.to = 0),
  },
  eaten: {
    enter() {
      log();
      button('Add food', { end: dye('add'), f: () => toAdd(null, middleOf($('.dye', go))) });
    },
    leave: () => show($('#undo'), false),
  },
  meals: {
    enter() {
      const g = groups.meal;
      g.i = group.was = nextMeal();
      g.mark();
      g.show(true, true);
      dishes = dishesFor(g.i);
      nth = 0;
      serve();
    },
    leave() {
      groups.meal.show(false);
      side.on.to = 0;
    },
  },
  add: {
    enter(was) {
      before = was === 'eaten' ? 'eaten' : 'home';
      if (groups.slot.i < 0) groups.slot.i = nextMeal();
      groups.slot.mark();
      groups.slot.show(true, true);
      $('#type').value = '';
      picked.clear();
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
      if (!job.moves || job.over) begin();
      bench();
    },
    tick(dt) {
      if (!job.rest) return;
      job.rest = Math.max(0, job.rest - dt * 8); // eight times as fast, for looking at it
      foot();
      if (job.rest) return;
      const [x, y] = middleOf(circle(ahead()));
      scene.skin.drop(x / scene.w, y / scene.h, 1.2);
      buzz(30);
    },
    leave: () => (job.rest = 0),
  },
  done: {
    enter() {
      const kg = job.moves.reduce((a, m) => a + m.done * m.reps * m.kg, 0),
        n = job.moves.reduce((a, m) => a + m.done, 0);
      job.over = true;
      liftedBig.set('0', true);
      liftedBig.set(fmt(kg));
      $('#liftedWord').textContent = `kg lifted in ${n} sets`;
      button('Back to today', { f: (at) => flow.go('home', { at }) });
      // a drop for every set
      for (let i = 0; i < n; i++) after(`rain${i}`, 0.5 + i * 0.19, () => flow.live === 'done' && scene.skin.drop(0.5 + 0.38 * Math.sin(i * 2.4), 0.55 + 0.33 * Math.cos(i * 1.7), 1.25, 0.05));
    },
  },
  progress: {
    enter(was, opt) {
      need();
      curve = [];
      where = DAYS - 1;
      bead.on.to = 1;
      graph(opt.jump);
      point(true);
      button('Add today’s weight', { f: (at) => flow.go('weigh', { at }) });
    },
    leave: () => (bead.on.to = 0),
  },
  weigh: {
    enter(was, opt) {
      need();
      tapes.weigh.scrub.set(past.kg[DAYS - 1]);
      tapes.weigh.show(true, opt.jump);
      button('Save', {
        f(at) {
          past.kg[DAYS - 1] = scale;
          let e = past.kg[0];
          past.trend = past.kg.map((v) => (e += (v - e) * 0.22));
          flow.go('progress', { at });
        },
      });
    },
    leave: leaveTape('weigh'),
  },
};
const liftedBig = new Digits($('#lifted'));

/** What moves on its own when a screen comes or goes. */
const pieces = (el) => [...el.children].flatMap((k) => (k.matches('.opts,.three,.fine,#tiles') ? [...k.children] : k.matches('.scroll') ? [...k.firstElementChild.children].slice(0, 10) : [k])),
  scroller = (el) => $('.scroll', el);
const flow = new Flow(
  [['launch', 'From the start'], ['welcome', 'Welcome'], ['sex', 'Male or female'], ['age', 'Age'], ['height', 'Height'], ['weight', 'Weight'], ['goal', 'Goal weight'], ['week', 'Normal week'], ['food', 'What you eat'], ['target', 'Daily target'], ['home', 'Today'], ['eaten', 'Eaten today'], ['meals', 'Meals'], ['add', 'Add food'], ['train', 'Train'], ['done', 'Workout done'], ['progress', 'Progress'], ['weigh', 'Weight today']],
  all,
  (was, name, opt, enter) => {
    const old = was && flow.el(was),
      at = opt.at || [scene.w / 2, scene.h * 0.88];
    if (opt.jump) {
      for (const k of ['launch', 'launch2', 'leaving']) running.delete(k);
      landed?.();
      scene.word = 0;
      scene.amp = 1;
      if (QS.indexOf(name) < 0 && !['launch', 'welcome', 'target'].includes(name)) {
        pretend();
        if (name === 'done') {
          begin();
          for (const m of job.moves) m.done = m.sets;
        }
      }
    }
    scene.paint(name === 'weigh' ? 'progress' : name, ...at);
    const arrive = () => {
      const el = flow.el(name),
        box = scroller(el);
      el.hidden = false; // a hidden page would keep its old place
      if (box) box.scrollTop = 0;
      coinOn = null;
      frame(name);
      enter();
      // one piece of glass goes along through all questions
      if (!['welcome', ...QS, 'target', 'weigh', 'train'].includes(name)) main.on.to = 0;
      const kids = pieces(el);
      for (const k of kids) k.style.opacity = k.style.transform = '';
      for (const l of [main, ...many]) l.clip = null;
      if (box) {
        const y = rect(box).top - rect(stage).top;
        for (const l of [main, ...many]) l.clip = [y + 4, scene.h - 92];
      }
      if (was) drift(kids, at, false);
      ride = Clock.t + 1.1;
      afloat();
    };
    if (!old || opt.jump || still.matches || was === 'launch') return was === 'launch' && !opt.jump && !still.matches ? void after('leaving', 0.42, arrive) : arrive();
    drift(pieces(old), at, true);
    after('leaving', 0.2, arrive);
  },
);
/** What stands around a screen: the way back, the count, and Close. */
function frame(name) {
  const q = QS.indexOf(name);
  $('#back1').hidden = q < 0 && !['target', 'weigh'].includes(name);
  $('#count').textContent = q < 0 ? '' : `${q + 1} of ${QS.length}`;
  show($('#close'), PAGES.includes(name), { y: -20 });
}
$('#back1').addEventListener('click', (e) => (flow.name === 'weigh' ? flow.go('progress', { at: spot(e) }) : flow.back({ at: spot(e) })));
$('#close').addEventListener('click', (e) => {
  if (flow.moving) return;
  const at = e.detail ? spot(e) : middleOf($('#close')),
    door = $(`.door[data-to="${flow.name}"] strong`),
    to = flow.name === 'add' ? before : 'home';
  if (door) carry($('h1', flow.el()), door);
  flow.go(to, { at });
});

/* ---------- opening ---------- */
function open() {
  const size = Math.min(scene.w * 0.37, scene.h * 0.2);
  scene.print((x, w, h) => {
    x.font = `400 ${size}px "Rozha One"`;
    x.letterSpacing = `${-0.02 * size}px`;
    ['Cals', 'and', 'Reps'].forEach((s, i) => x.fillText(s, 20 - size * 0.03, h * 0.44 + (i - 0.62) * size * 0.9));
  });
  scene.away = 0;
  if (!scene.ok || still.matches) {
    scene.word = 1;
    scene.amp = 0.4;
    return void after('launch', 1.5, leaveLaunch);
  }
  scene.pace.v = 2.2;
  tween('launch', 2.1, (x) => {
    scene.word = smooth(0, 0.22, x);
    scene.amp = lerp(3.4, 0.42, 1 - Math.pow(1 - x, 2.2));
  }, { curve: (x) => x, end: () => after('launch', 0.35, leaveLaunch) });
}
/** A drop falls on the name, and the first colour carries it away. */
function leaveLaunch() {
  if (flow.name !== 'launch') return;
  scene.away = 1;
  scene.skin.drop(0.5, 0.47, 1.6, 0.06);
  main.ink = null;
  main.put(scene.w / 2, scene.h * 0.47, 6, 6, 6, true);
  main.put(scene.w / 2, scene.h * 0.47, 46, 46, 46);
  main.on.to = 1;
  flow.go('welcome', { at: [scene.w / 2, scene.h * 0.47] });
  tween('launch2', still.matches ? 0 : 1.6, (x) => (scene.amp = lerp(0.42, 1, x)), { end: () => (scene.word = 0) });
}
stage.addEventListener('click', () => flow.name === 'launch' && scene.word > 0.9 && leaveLaunch());

/* ---------- the tick, a coin of titanium on the glass ---------- */
const coin = $('#coin'),
  coinUp = new Spring(0, 3, 0.62);
let coinOn = null;

/* ---------- the finger on the water ---------- */
{
  let last = null;
  const pull = (id, [x, y], far, light) => {
    if (last?.id === id) scene.touch(x, y, x - last.at[0], y - last.at[1], far, light);
    last = { id, at: [x, y] };
  };
  addEventListener('pointermove', (e) => e.pointerType !== 'touch' && pull('m', spot(e), 0.05, e.buttons ? 1 : 0.35));
  addEventListener('touchmove', (e) => pull(e.touches[0].identifier, spot(e.touches[0]), 0.055, 1), { passive: true });
  stage.addEventListener('pointerdown', (e) => {
    const at = spot(e);
    last = null;
    scene.skin.drop(at[0] / scene.w, at[1] / scene.h, 0.9);
  });
}
everyFrame((t, dt) => {
  if (t < ride && !flow.moving) {
    for (const k in groups) if (groups[k].live) groups[k].ink.dirty = true;
    if (flow.live === 'train') liftsInk.dirty = true;
    stay(false);
  }
  // glass on its way makes a wake
  for (const l of [main, side, bead]) {
    const p = l.parts[0],
      v = Math.hypot(p.x.vel, p.y.vel);
    if (l.on.v > 0.5 && v > 80) scene.touch(l.x, l.y, p.x.vel * dt * 0.5, p.y.vel * dt * 0.5, 0.06, 0.5);
  }
  for (const k in tapes) if (tapes[k].live) tapes[k].tick(dt);
  const resting = flow.live === 'train' && job.rest > 0;
  scene.pace.to = resting ? 0.4 : 1;
  const g = coinOn,
    on = !!g && g.live && g.i >= 0;
  coinUp.to = on ? 1 : 0;
  coinUp.step(dt);
  coin.style.visibility = coinUp.v > 0.02 && scene.ok ? 'visible' : 'hidden';
  if (on) {
    const { w, h } = main.parts[0],
      tall = h.to > 52;
    coin._at = [main.x + w.v - (tall ? 37 : 42), tall ? main.y - h.v + 37 : main.y];
  }
  const [x, y] = coin._at || [0, 0];
  coin.style.transform = `translate3d(${(x - 19).toFixed(1)}px,${(y - 19).toFixed(1)}px,0) scale(${Math.max(0, coinUp.v).toFixed(3)})`;
});
/** Whatever lies on something stays on it when the page moves or the window changes. */
function stay(now = true) {
  if (flow.moving) return;
  for (const k in groups) if (groups[k].live && groups[k].i >= 0) groups[k].rest(now);
  laid(now);
  if (flow.live === 'train' && circle(ahead())) main.cover(circle(ahead()), { pad: 6, now });
  if (flow.live === 'progress') point(now);
}
for (const p of $$('.scroll')) p.addEventListener('scroll', () => stay(), { passive: true });
scene.onSize = () => {
  if (!flow.live || flow.moving) return;
  for (const k in groups) groups[k].ink.dirty = true;
  foodsInk.dirty = liftsInk.dirty = tube.ink.dirty = true;
  for (const k in tapes) if (tapes[k].live) tapes[k].show(true, true);
  if (flow.live === 'progress') graph(true);
  afloat();
  stay();
};

document.fonts.ready.then(() => {
  for (const k in groups) groups[k].ink.dirty = true;
  flow.go('launch');
  startClock();
});
Glass.all.forEach((l) => l.on.jump(0));
