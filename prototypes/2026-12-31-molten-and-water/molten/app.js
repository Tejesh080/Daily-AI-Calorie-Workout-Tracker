'use strict';
/* global $, $$, ACTIVITY, DAYS, DIETS, FOODS, MEALS, PACES, Choice, Clock, Dial, Digits, Flow, Glass, Words, Lens, Scene, Spring, add, after, arrival, bend, bring, brushed, calm, change, clamp, clock, dateOf, day, dishesFor, ease, eaten, esc, everyFrame, feet, fmt, fromDish, gym, healthyKg, hold, kilo, left, lerp, lifts, live, lostSoFar, make, me, middleOf, move, nextMeal, one, past, plan, portion, pretend, putBack, read, rect, remove, running, sayDate, send, setDone, show, spot, startClock, startWorkout, still, sum, tween, twoLines, usual */
// Molten: the screens. Glass lies on what is chosen, titanium does it, and the metal stays behind.

const stage = $('#stage');
brushed();
const scene = new Scene(stage),
  WIDE = 'semi-expanded',
  FACE = '680 $ "Mona Sans"',
  INK = [0.008, 0.009, 0.013],
  QS = ['sex', 'age', 'height', 'weight', 'goal', 'week', 'food'],
  APP = ['today', 'meals', 'train', 'progress'];

/* ---------- the pieces of glass ---------- */
const main = new Lens({ order: 1, mag: 1.02 }), // on an answer, a number, a dish
  side = new Lens({ order: 2, tall: 15, bevel: 11, mag: 1.03 }), // on one of a few, side by side
  tab = new Lens({ order: 5, tall: 10, bevel: 8, dome: 0.06, mag: 1, shade: 0.25 }), // in the bar at the bottom
  bead = new Lens({ order: 3, tall: 15, bevel: 15, dome: 0.4, mag: 1.2 }), // on a bar or a line
  many = Array.from({ length: 8 }, () => new Lens({ order: 1, mag: 1.02 })); // on every food that is added

/* ---------- the metal button ---------- */
const go = $('#go');
function button(text, { on = true, f, sign = '' } = {}) {
  go.hidden = !text;
  go.onclick = f ? (e) => f(e.detail ? spot(e) : middleOf(go)) : null;
  go.disabled = !on;
  go.classList.toggle('on', on);
  const s = $('span', go),
    html = sign + esc(text || '');
  if (s.dataset.t === html) return;
  s.dataset.t = html;
  s.innerHTML = html;
  if (text && !still.matches) tween('word', 0.35, (x) => (s.style.translate = x === 1 ? '' : `0 ${((1 - x) * 9).toFixed(1)}px`));
}
const GOOGLE = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.200-2 3.400-5 3.400-8.500z"/><path fill="#34A853" d="M12 23.500c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A11.500 11.500 0 0 0 12 23.500z"/><path fill="#FBBC05" d="M5.600 14.200a6.900 6.900 0 0 1 0-4.400v-3H1.800a11.500 11.500 0 0 0 0 10.400l3.800-3z"/><path fill="#EA4335" d="M12 5.100c1.700 0 3.200.6 4.400 1.700l3.300-3.300A11.500 11.500 0 0 0 1.800 6.800l3.800 3C6.500 7.100 9 5.100 12 5.100z"/></svg>';

/* ---------- the tick, a coin of titanium that rides on the glass ---------- */
const coin = $('#coin'),
  coinUp = new Spring(0, 3, 0.62);
let coinOn = null;

/* ---------- groups of choices ---------- */
const groups = {},
  option = (html, role = 'radio') => `<button type="button" role="${role}">${html}</button>`,
  group = (name, el, opt) => (groups[name] = new Choice($(el), { wide: WIDE, ...opt }));
const answers = (name, el, list, set, get) => {
  $(el).innerHTML = list.map(([html]) => option(html)).join('');
  return group(name, el, {
    lens: main,
    onPick(i) {
      set(list[i][1]);
      scene.turn.to = (i - (list.length - 1) / 2) * 26;
      ready();
    },
    value: get,
  });
};
const ink = (t, k = '') => `<span data-ink${k}>${esc(t)}</span>`,
  two = (a, b) => `<span class="two"><span data-ink>${esc(a)}</span><small data-ink=".86">${esc(b)}</small></span>`;
answers('sex', '#sex', [[ink('Male'), 'm'], [ink('Female'), 'f']], (v) => (me.sex = v));
answers('week', '#week', [
  [two('Mostly sitting', 'little exercise'), ACTIVITY[0].v],
  [two('On your feet', 'or 1 or 2 workouts'), ACTIVITY[1].v],
  [two('3 to 5 workouts', 'a week'), ACTIVITY[2].v],
  [two('6 or 7 hard workouts', 'a week'), ACTIVITY[3].v],
], (v) => (me.activity = v));
answers('food', '#diet', DIETS.map((d) => [ink(d.label), d.v]), (v) => (me.diet = v));
/** The button wakes up when the question is answered. */
function ready() {
  const need = { sex: me.sex, week: me.activity, food: me.diet }[flow.name];
  button('Continue', { on: need === undefined || need !== null, f: (at) => flow.next({ at }) });
}

/* ---------- numbers ---------- */
const dials = {};
function dial(name, el, opt, say) {
  const from = opt.value,
    d = (dials[name] = new Dial($('.dial', $(`[data-step="${el}"]`)), {
      lens: main,
      font: FACE,
      wide: WIDE,
      ...opt,
      onInput(v, first) {
        say(v);
        if (!first && d?.live) scene.turn.to = clamp(((v - from) / opt.step) * (opt.hue || 1.6), -52, 52);
      },
    }));
  for (const b of $$('.fine button', $(`[data-step="${el}"]`)))
    hold(b, () => {
      d.scrub.nudge(+b.dataset.n);
      const [x, y] = middleOf(d.el);
      scene.touch(x, y, -b.dataset.n * 22, 0, 0.12, 0.5);
    });
  return d;
}
const HALVES = { gap: 76, px: 24, big: 92, half: [122, 72], say: one };
dial('age', 'age', { min: 18, max: 100, step: 1, value: me.age, label: 'Age', text: (v) => `${v} years` }, (v) => (me.age = v));
dial('height', 'height', { min: 120, max: 230, step: 1, value: me.heightCm, px: 22, label: 'Height', text: (v) => `${v} centimetres` }, (v) => {
  me.heightCm = v;
  $('#feet').innerHTML = `cm<br>${feet(v)[0]} ft ${feet(v)[1]} in`;
});
dial('weight', 'weight', { min: 35, max: 250, step: 0.5, value: me.kg, ...HALVES, label: 'Weight', text: (v) => `${v} kilos` }, (v) => (me.kg = v));
dial('goal', 'goal', { min: 40, max: 80, step: 0.5, value: me.goalKg, ...HALVES, label: 'Goal weight', text: (v) => `${v} kilos` }, (v) => {
  me.goalKg = v;
  const d = Math.round((me.kg - v) * 2) / 2;
  $('#lose').innerHTML = d > 0 ? `kg<br>${kilo(d)} kg to lose` : 'kg<br>as you are now';
});
dial('load', 'gym', { min: 0, max: 300, step: 2.5, value: 60, ...HALVES, px: 40, hue: 5, label: 'Weight on the bar', text: (v) => `${v} kilos` }, (v) => gym.moves.length && (move().kg = v));

/* ---------- target ---------- */
const kcal = new Digits($('#kcal'));
$('#pace').innerHTML = PACES.map((p) => option(`<span data-ink>${p} kg</span>`)).join('');
group('pace', '#pace', {
  lens: main,
  pad: 2,
  onPick(i) {
    me.pace = PACES[i];
    aim();
  },
});
function aim(quick) {
  const t = plan(),
    slow = t.pace < me.pace - 0.05,
    day = arrival(me.kg, t.pace);
  kcal.set(fmt(t.kcal), quick);
  $('#tP').textContent = t.protein;
  $('#tC').textContent = t.carbs;
  $('#tF').textContent = t.fat;
  $('#when').textContent = !day ? 'You stay at the weight you have.' : slow ? `${fmt(t.kcal)} is as low as we go. ${kilo(me.goalKg)}\u00a0kg around ${sayDate(day)}.` : `${kilo(me.goalKg)}\u00a0kg around ${sayDate(day)}.`;
}

/* ---------- today ---------- */
const leftBig = new Digits($('#left')),
  share = new Spring(0, 1.05, 0.86),
  gauge = $('#gauge');
bead.gauge = new Words(gauge, (x, w) => {
  const r = 8,
    y = 14,
    to = 16 + (w - 16) * clamp(share.v, 0, 1);
  x.globalAlpha = 0.3;
  x.beginPath();
  x.roundRect(0, y, w, 16, r);
  x.fill();
  x.globalAlpha = 1;
  x.beginPath();
  x.roundRect(0, y, to, 16, r);
  x.fill();
});
let opened = -1;
function today(quick) {
  const t = plan(),
    l = left(),
    parts = [
      ['Protein', sum('p'), t.protein],
      ['Carbs', sum('c'), t.carbs],
      ['Fat', sum('f'), t.fat],
    ];
  $('#date').textContent = sayDate(new Date(), { weekday: 'long', day: 'numeric', month: 'short' });
  leftBig.set(fmt(Math.abs(l)), quick);
  $('#leftWord').textContent = l < 0 ? 'calories over' : 'calories left';
  $('#ate').textContent = `${fmt(eaten())} eaten`;
  $('#aim').textContent = `of ${fmt(t.kcal)}`;
  gauge.setAttribute('aria-label', `${fmt(eaten())} of ${fmt(t.kcal)} calories eaten`);
  share.to = eaten() / t.kcal;
  if (quick) share.jump(share.to);
  const box = $('#three');
  if (!box.children.length) box.innerHTML = parts.map(([n]) => `<div><dt>${n}</dt><dd><b></b> <span></span><i></i></dd></div>`).join('');
  parts.forEach(([, have, want], i) => {
    const d = box.children[i];
    $('b', d).textContent = Math.round(have);
    $('span', d).textContent = `of ${want} g`;
    $('i', d).style.setProperty('--part', `${clamp((have / want) * 100, 0, 100).toFixed(1)}%`);
  });
  log();
}
const SIGN = { '-1': 'M6 12h12', 1: 'M12 6v12M6 12h12' };
const step = (n, label) => `<button type="button" class="step ${n < 0 ? 'less' : 'plus'}" data-n="${n}" aria-label="${esc(label)}"><svg data-ink stroke-width="3" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="${SIGN[n]}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button>`;
const half = (n) => (n === 0.5 ? '½' : n % 1 ? `${Math.floor(n)}½` : String(n));
function log() {
  const box = $('#log');
  box.innerHTML = MEALS.map((m, i) => {
    const list = mealOf(i),
      open = opened === i && list.length;
    return `<div class="meal" data-meal="${i}"><button type="button" aria-expanded="${!!open}"><div><strong>${m}</strong>${list.length && !open ? `<small>${esc(list.map((x) => x.name).join(', '))}</small>` : ''}</div>${list.length ? `<b>${fmt(sum('kcal', list))}</b>` : '<span class="none"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>Add</span>'}</button>${
      open
        ? list.map((x) => `<div class="eaten" data-key="${x.key}"><p>${esc(x.food.name)}<span>${half(x.n)} · ${fmt(x.kcal)}</span></p>${step(-1, `Less ${x.food.name}`)}${step(1, `More ${x.food.name}`)}</div>`).join('') + '<button type="button" class="more">Add more</button>'
        : ''
    }</div>`;
  }).join('');
}
const mealOf = (i) => day.items.filter((x) => x.meal === i);
$('#log').addEventListener('click', (e) => {
  const box = e.target.closest('.meal');
  if (!box) return;
  const i = +box.dataset.meal,
    line = e.target.closest('.eaten'),
    n = +e.target.closest('.step')?.dataset.n;
  if (line && n) {
    const x = day.items.find((v) => v.key === +line.dataset.key),
      to = x.n + (n > 0 ? (x.n < 1 ? 0.5 : 1) : x.n <= 1 ? -0.5 : -1);
    if (to <= 0) {
      remove(x);
      undo(`${x.food.name} removed`);
    } else change(x, to);
    return today();
  }
  if (e.target.closest('.more') || !mealOf(i).length) return toAdd(i, spot(e));
  opened = opened === i ? -1 : i;
  log();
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
group('meal', '#meal', { lens: side, role: 'tab', pad: 1, onPick: (i, at, same) => same || (scene.turn.to = (i - 1.5) * 22, menu()) });
/** Breaks a name into short lines, because glass can only lie on whole lines. */
function wrap(text, most) {
  const out = [''];
  for (const w of text.split(' ')) {
    if (`${out[out.length - 1]} ${w}`.trim().length > most) out.push('');
    out[out.length - 1] = `${out[out.length - 1]} ${w}`.trim();
  }
  return out;
}
group('dish', '#dishes', {
  lens: main,
  slide: false,
  onPick() {
    grow(groups.dish);
    choose();
  },
});
function menu(quick) {
  const g = groups.dish,
    room = scene.w - 187; // what the number and the ring leave for the name
  dishes = dishesFor(groups.meal.i);
  main.on.to = 0;
  g.i = -1;
  $('#dishes').innerHTML = dishes
    .map(([name, [k, p], parts]) => {
      const [a, b] = twoLines(name);
      return option(`<span class="two">${wrap(a, Math.floor(room / 10.4)).map((l) => `<strong data-ink>${esc(l)}</strong>`).join('')}${wrap(b, Math.floor(room / 7.7)).filter(Boolean).map((l) => `<small data-ink=".86">${esc(l)}</small>`).join('')}<small class="grams" data-ink=".86">${p} g protein</small>${parts.map(([f, n]) => `<small class="grams" data-ink=".86">${esc(f)} ${n} g</small>`).join('')}</span><b class="n" data-ink>${k}</b>`);
    })
    .join('');
  g.read();
  $('#room2').textContent = `${fmt(Math.max(0, left()))} left`;
  if (!quick) bring($$('#dishes > *').slice(0, 7), { y: 18, gap: 0.03, dur: 0.45 });
  choose();
}
/** A row gets taller under the glass. */
function grow(g) {
  tween('grow', 0.5, () => {
    g.ink.dirty = true;
    g.rest();
  });
}
function choose() {
  const d = dishes[groups.dish.i],
    m = groups.meal.i;
  button(`Add to ${MEALS[m].toLowerCase()}`, {
    on: !!d,
    f: (at) => {
      add([fromDish(d, m)]);
      opened = -1;
      flow.go('today', { at });
    },
  });
}

/* ---------- add ---------- */
tabs('#slot', MEALS);
group('slot', '#slot', { lens: side, role: 'tab', pad: 1, onPick: (i, at, same) => same || total() });
const picked = new Map(),
  foodsInk = new Words($('#foods'));
foodsInk.wide = WIDE;
let shelf = [],
  before = 'today';
function toAdd(meal, at) {
  groups.slot.i = meal ?? nextMeal();
  flow.go('add', { at });
}
function shelve() {
  const typed = read($('#type').value),
    more = typed.rest.length > 1 ? FOODS.filter((f) => f.words.some((w) => w.startsWith(typed.rest))).slice(0, 5) : [];
  shelf = [...new Set([...typed.found.map((x) => x.food), ...more, ...picked.keys(), ...usual(9)])].slice(0, 14);
  $('#foods').innerHTML = shelf.map((f) => `<div class="row" data-id="${f.id}"><span class="two"><strong data-ink>${esc(f.name)}</strong><small data-ink=".86">${f.kcal}</small></span>${step(-1, `Less ${f.name}`)}<output><span data-ink></span></output>${step(1, `More ${f.name}`)}</div>`).join('');
  mark();
}
function mark() {
  for (const r of $$('#foods .row')) {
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
  button(k ? `Add ${fmt(k)} calories` : `Add to ${MEALS[groups.slot.i].toLowerCase()}`, {
    on: k > 0,
    f: (at) => {
      add([...picked].map(([f, n]) => portion(f, n, groups.slot.i)));
      picked.clear();
      opened = -1;
      flow.go('today', { at });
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
  const r = e.target.closest('.row');
  if (!r) return;
  const f = shelf.find((x) => x.id === r.dataset.id),
    d = +(e.target.closest('.step')?.dataset.n || 1),
    was = picked.get(f) || 0,
    n = clamp(was + (d < 0 && was === 1 ? -0.5 : d > 0 && was === 0.5 ? 0.5 : d), 0, 12);
  if (n) picked.set(f, n);
  else picked.delete(f);
  buzzing();
  const at = spot(e);
  scene.skin.drop(at[0] / scene.w, at[1] / scene.h, 0.8);
  mark();
  laid(false, f, at);
});
const buzzing = () => navigator.vibrate && navigator.userActivation?.hasBeenActive && navigator.vibrate(8);
/** Glass on every food that is taken; a new piece falls where it was tapped. */
const holds = new Map();
function laid(now, fresh, at) {
  const rows = new Map($$('#foods .row').map((r) => [shelf.find((f) => f.id === r.dataset.id), r]));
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

/* ---------- train ---------- */
group('lift', '#lifts', {
  lens: main,
  onPick(i) {
    const m = lifts()[i];
    $('#how').textContent = m.how;
    button(i ? `Start with ${m.name.toLowerCase()}` : 'Start workout', {
      f: (at) => {
        startWorkout();
        gym.at = i;
        flow.go('gym', { at });
      },
    });
  },
});
const TICK = '<svg data-ink stroke-width="3.4" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M5.5 12.5 10 17l8.5-9.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
group('sets', '#sets', { lens: side, role: 'tab', pad: 1, slide: false });
$('#sets').style.pointerEvents = 'none';
const clockBig = new Digits($('#clock'), { dur: 0.3 });
function part(name) {
  for (const p of ['work', 'rest', 'over']) $(`[data-step="gym"] .${p}`).hidden = p !== name;
  $('#sets').hidden = name === 'over';
  dials.load.show(name === 'work');
  if (name !== 'work') main.on.to = 0;
  bring([...$(`[data-step="gym"] .${name}`).children], { y: 18 });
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
  $('#liftHow').textContent = m.how;
  $('#reps').innerHTML = `kg<br>${m.reps} reps`;
  dials.load.scrub.set(m.kg);
  $('#count').textContent = `${gym.at + 1} of ${gym.moves.length}`;
  part('work');
  setRow();
  button(`Set ${gym.set + 1} done`, {
    f: (at) => {
      gym.lifted = (gym.lifted || 0) + m.kg * m.reps;
      const what = setDone();
      if (what === 'end') return over(at);
      const n = move();
      gym.resting = n === m ? m.rest : m.rest;
      $('#nextUp').textContent = what === 'move' ? `then ${n.name.toLowerCase()}` : `then set ${gym.set + 1}`;
      clockBig.set(clock(gym.resting), true);
      part('rest');
      setRow();
      scene.paint('rest', ...at, 2.2);
      button('Skip rest', { f: again });
    },
  });
}
const again = (at = [scene.w / 2, scene.h / 2]) => {
  scene.paint('train', ...at);
  work();
};
function over(at) {
  scene.paint('done', ...at);
  part('over');
  side.on.to = 0;
  $('#count').textContent = '';
  $('#lifted').textContent = fmt(gym.lifted);
  $('#liftedWord').textContent = `kg lifted in ${gym.done} sets`;
  button('Done', { f: (p) => ((seen = 2), flow.go('progress', { at: p })) });
}

/* ---------- progress ---------- */
let seen = 0,
  curve = [],
  where = DAYS - 1;
tabs('#what', ['Weight', 'Food', 'Strength']);
group('what', '#what', { lens: side, role: 'tab', pad: 1, onPick: (i, at, same) => same || ((seen = i), (scene.turn.to = (i - 1) * 34), graph()) });
const wasBig = new Digits($('#was')),
  chart = $('#chart');
bead.chart = new Words(chart, (x) => {
  if (!curve.length) return;
  x.lineWidth = 7;
  x.lineCap = x.lineJoin = 'round';
  x.stroke(new Path2D(bend(curve)));
});
/** What was eaten on a day of each week, in the middle. */
const weeks = () => Array.from({ length: 6 }, (_, i) => Math.round(past.kcal.slice(i * 7, i * 7 + 7).reduce((a, b) => a + b, 0) / 7));
const LOOK = [
  { list: () => calm(past.trend), tag: () => `${one(past.kg[where])} kg` },
  { list: weeks, tag: (v) => fmt(v) },
  { list: () => past.lift, tag: (v) => `${v} kg` },
];
function graph(quick) {
  const l = LOOK[seen].list(),
    lost = lostSoFar(),
    up = past.lift[past.lift.length - 1] - past.lift[0],
    d = arrival();
  wasBig.set([`${one(lost)}`, fmt(weeks()[5]), `${up}`][seen], quick);
  $('#wasWord').textContent = ['kg lighter in six weeks', 'calories a day this week', 'kg more on the barbell squat'][seen];
  $('#note').textContent = [d ? `${kilo(me.goalKg)} kg around ${sayDate(d)}` : 'You are at your goal weight', `Your target is ${fmt(plan().kcal)}`, `You started at ${past.lift[0]} kg`][seen];
  const w = chart.clientWidth,
    h = chart.clientHeight,
    all = seen === 1 ? [...l, plan().kcal - 200, plan().kcal + 200] : l, // small differences stay small
    lo = Math.min(...all),
    hi = Math.max(...all),
    X = (i) => 34 + ((w - 68) * i) / (l.length - 1),
    Y = (v) => 74 + (h - 74 - 44) * (1 - (v - lo) / Math.max(0.5, hi - lo));
  const to = l.map((v, i) => [X(i), Y(v)]),
    from = curve.length ? to.map((_, i) => curve[Math.round((i / (to.length - 1)) * (curve.length - 1))]) : to.map(([x]) => [x, h - 30]);
  chart._x = X;
  where = l.length - 1;
  $('#aimLine').setAttribute('d', seen === 1 ? `M20 ${Y(plan().kcal).toFixed(1)}H${w - 20}` : '');
  tween('curve', quick || still.matches ? 0 : 0.7, (x) => {
    curve = to.map(([a, b], i) => [lerp(from[i][0], a, x), lerp(from[i][1], b, x)]);
    $('#line').setAttribute('d', bend(curve));
    bead.chart.dirty = true;
    point(quick);
  });
}
const short = (i) => sayDate(dateOf(i), { day: 'numeric', month: 'short' });
function point(now) {
  const l = LOOK[seen].list(),
    p = curve[clamp(where, 0, curve.length - 1)],
    a = rect(stage),
    b = rect(chart),
    tag = $('#tag');
  if (!p) return;
  bead.put(b.left - a.left + p[0], b.top - a.top + p[1], 25, 25, 25, now);
  $('#tag').innerHTML = `<b>${LOOK[seen].tag(l[where])}</b>${[() => (where === DAYS - 1 ? 'Today' : short(where)), () => (where === 5 ? 'This week' : `Week of ${short(where * 7)}`), () => `Workout ${where + 1}`][seen]()}`;
  const half2 = tag.offsetWidth / 2;
  tag.style.transform = `translate(${clamp(p[0] - half2, 20, b.width - half2 * 2 - 20).toFixed(1)}px,${Math.max(0, p[1] - 92).toFixed(1)}px)`;
  if (!dot) dot = chart.appendChild(make('<i id="dot"></i>'));
  dot.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
}
let dot = null,
  settle = 0;
{
  let on = false;
  const to = (e) => {
    const x = spot(e)[0] - (rect(chart).left - rect(stage).left),
      n = curve.length - 1,
      i = clamp(Math.round(((x - 34) / (rect(chart).width - 68)) * n), 0, n);
    if (i !== where) {
      where = i;
      if (navigator.vibrate) buzzing();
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
group('nav', '#nav', { lens: tab, role: 'tab', pad: 0, inset: '.ic', onPick: (i, at, same) => same || flow.go(APP[i], { at }) });
$('#plus').addEventListener('click', (e) => toAdd(null, e.detail ? spot(e) : middleOf($('#plus'))));
$('#back1').addEventListener('click', (e) => {
  const at = spot(e);
  if (flow.name === 'add') flow.go(before, { at });
  else if (flow.name === 'gym') flow.go('train', { at });
  else flow.back({ at });
});

/* ---------- screens ---------- */
const enterChoice = (name) => () => {
  groups[name].show(true);
  if (coinFor(name)) coinOn = groups[name];
  ready();
};
const coinFor = (name) => ['sex', 'week', 'food', 'dish'].includes(name);
const leaveChoice = (name) => () => groups[name].show(false);
const enterDial = (name) => () => {
  dials[name].show(true);
  ready();
};
const leaveDial = (name) => () => dials[name].show(false);
const need = () => {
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
    enter() {
      button('Continue with Google', { sign: GOOGLE, f: (at) => flow.next({ at }) });
      groups.demo.show(true);
      beat = Clock.t - 1.2;
    },
    tick(dt, t) {
      if (t - beat < 1.9 || still.matches) return;
      beat = t;
      groups.demo.pick((groups.demo.i + 1) % 3, null, true);
      scene.turn.to = [-16, 6, 26][groups.demo.i];
    },
    leave: leaveChoice('demo'),
  },
  sex: { enter: enterChoice('sex'), leave: leaveChoice('sex') },
  week: { enter: enterChoice('week'), leave: leaveChoice('week') },
  food: { enter: enterChoice('food'), leave: leaveChoice('food') },
  age: { enter: enterDial('age'), leave: leaveDial('age') },
  height: { enter: enterDial('height'), leave: leaveDial('height') },
  weight: { enter: enterDial('weight'), leave: leaveDial('weight') },
  goal: {
    enter() {
      const s = dials.goal.scrub,
        low = Math.min(healthyKg(me.heightCm), me.kg);
      s.range(low, me.kg);
      s.set(clamp(me.goalKg, low, me.kg));
      s.tick(0);
      enterDial('goal')();
    },
    leave: leaveDial('goal'),
  },
  target: {
    enter() {
      me.activity ??= 1.375;
      me.sex ??= 'm';
      me.diet ??= 'veg';
      main.inkC = INK;
      kcal.set('0,000', true);
      aim();
      groups.pace.i = PACES.indexOf(me.pace);
      groups.pace.mark();
      groups.pace.show(true);
      button('Start', { f: (at) => flow.go('today', { at }) });
    },
    leave: leaveChoice('pace'),
  },
  today: {
    enter(was, opt) {
      today(opt.jump);
      bead.ink = bead.gauge;
      this.lay(true);
      bead.on.to = 1;
      button('');
    },
    lay(now) {
      const a = rect(stage),
        b = rect(gauge),
        s = clamp(share.v, 0, 1);
      bead.put(b.left - a.left + 8 + (b.width - 16) * s, b.top - a.top + 22, 22, 22, 22, now);
    },
    tick(dt) {
      if (Math.abs(share.to - share.v) > 1e-4 || Math.abs(share.vel) > 1e-3) {
        share.step(dt);
        bead.gauge.dirty = true;
      }
      $('i', gauge).style.width = `${(16 + (gauge.clientWidth - 16) * clamp(share.v, 0, 1)).toFixed(1)}px`;
      this.lay(true);
    },
    leave() {
      bead.on.to = 0;
      show($('#undo'), false);
    },
  },
  meals: {
    enter(was, opt) {
      const g = groups.meal;
      if (g.i < 0 || was !== 'meals') g.i = nextMeal();
      g.mark();
      g.show(true);
      groups.dish.show(true);
      coinOn = groups.dish;
      menu(opt.jump);
    },
    leave() {
      groups.meal.show(false);
      groups.dish.show(false);
      side.on.to = 0;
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
      $('#lifts').innerHTML = lifts().map((m) => option(`<span class="two"><strong data-ink>${m.name}</strong><small data-ink=".86">${m.sets} sets of ${m.reps}</small></span><b class="n" data-ink>${m.kg} kg</b>`)).join('');
      const g = groups.lift;
      g.i = -1;
      g.read();
      g.show(true);
      g.pick(0, [scene.w / 2, scene.h * 0.3]);
    },
    leave: leaveChoice('lift'),
  },
  gym: {
    enter() {
      if (!gym.moves.length || gym.over) startWorkout();
      gym.lifted = 0;
      work();
    },
    tick(dt) {
      if (!gym.resting) return;
      gym.resting = Math.max(0, gym.resting - dt * 8); // eight times as fast, for looking at it
      const text = clock(gym.resting);
      if (text !== clockBig.text) clockBig.set(text, true);
      if (!gym.resting) again();
    },
    leave() {
      dials.load.show(false);
      groups.sets.show(false);
      side.on.to = 0;
      gym.resting = 0;
    },
  },
  progress: {
    enter(was, opt) {
      need();
      const g = groups.what;
      g.i = seen;
      g.mark();
      g.show(true);
      curve = [];
      bead.ink = bead.chart;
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

const LIGHT_OF = { welcome: 'launch', gym: 'train' },
  DIALS = [0.26, 0.68, 0.28],
  GLEAM = { welcome: [0, 0.24, 0.32], sex: [0.24, 0.6, 0.32], age: DIALS, height: DIALS, weight: DIALS, goal: DIALS, week: [0.22, 0.42, 0.32], food: [0.22, 0.42, 0.32], gym: [0.28, 0.66, 0.28] };
const flow = new Flow(
  [['launch', 'From the start'], ['welcome', 'Welcome'], ['sex', 'Male or female'], ['age', 'Age'], ['height', 'Height'], ['weight', 'Weight'], ['goal', 'Goal weight'], ['week', 'Normal week'], ['food', 'What you eat'], ['target', 'Daily target'], ['today', 'Today'], ['meals', 'Meals'], ['add', 'Add food'], ['train', 'Train'], ['gym', 'Workout'], ['progress', 'Progress']],
  all,
  (was, name, opt, enter) => {
    if (opt.jump) {
      stop('launch');
      stop('leaving');
      scene.open(false);
      if (APP.includes(name) || ['add', 'gym'].includes(name)) pretend();
    }
    const old = was && $(`[data-step="${was}"]`),
      light = LIGHT_OF[name] || name;
    scene.paint(light, ...(opt.at || [scene.w / 2, scene.h * 0.88]));
    scene.top.to = name === 'target' ? 1.3 : 0.18;
    scene.shine.to = name === 'target' ? 1 : 0;
    scene.gleam(GLEAM[name]);
    const arrive = () => {
      const el = flow.el(name),
        kids = [...el.children].filter((k) => !k.classList.contains('brand'));
      for (const k of kids) if (!k.classList.contains('dial')) k.style.opacity = k.style.transform = '';
      el.hidden = false; // a hidden page would keep its old place
      el.scrollTop = 0;
      $('#top').style.translate = '';
      coinOn = null;
      main.inkC = name === 'target' ? INK : [1, 1, 1];
      frame(name);
      enter();
      for (const l of [main, side, bead, ...many]) l.clip = el.classList.contains('page') ? [0, scene.h - ({ add: 84, meals: 166, train: 166 }[name] || 92)] : null;
      if (!['welcome', 'pace', ...QS, 'target', 'meals', 'train', 'gym'].includes(name)) main.on.to = 0;
      if (was && name !== 'launch') bring(kids, { gap: 0.045 });
    };
    if (!old || opt.jump || still.matches) return arrive();
    send([...old.children].filter((k) => !k.classList.contains('brand')));
    after('leaving', 0.18, arrive);
  },
);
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
  show($('#nav'), app >= 0, { y: 40 });
  show($('#plus'), app >= 0, { y: 60 });
  $('#plus').classList.toggle('ti', name === 'today' || name === 'progress'); // one piece of metal is enough for a screen
  if (name !== 'launch') title(name === 'welcome' ? 1 : 2);
}

/* ---------- opening ---------- */
const words = $$('#mark b'),
  brand = $$('.brand span');
let titleAt = 0;
/** 0 large in the middle of the screen, 1 small in the corner, 2 gone. */
function title(to, dur = 0.8) {
  const a = rect(stage),
    hidden = $('[data-step="welcome"]').hidden;
  if (to === 2) {
    const from = titleAt === 2 ? 0 : 1;
    titleAt = 2;
    return tween('title', from ? 0.2 : 0, (x) => ($('#mark').style.opacity = (from * (1 - x)).toFixed(3)));
  }
  $('[data-step="welcome"]').hidden = false;
  const small = brand.map((b) => rect(b)).map((b) => [b.left - a.left, b.top - a.top, b.height]);
  $('[data-step="welcome"]').hidden = hidden;
  const size = parseFloat(getComputedStyle(words[0]).fontSize),
    line = size * 0.93,
    y0 = scene.h * 0.46 - line * 1.5,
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
  if (!scene.ok || still.matches) return void after('launch', 1.3, () => flow.name === 'launch' && flow.go('welcome'));
  scene.open(true);
  tween('launch', 1.75, (x) => (scene.flood = lerp(2.7, -3.4, x)), {
    delay: 0.75,
    curve: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
    end: () => {
      scene.open(false);
      after('launch', 0.55, () => flow.name === 'launch' && flow.go('welcome'));
    },
  });
  tween('calm', 2.6, (x) => {
    scene.flow = lerp(0.36, 0.2, x);
    scene.wave = lerp(0.055, 0.03, x);
  });
}
stage.addEventListener('click', () => {
  // a tap does not have to wait for the end of the opening
  if (flow.name === 'launch' && scene.flood < -8 && running.has('launch')) flow.go('welcome');
});

/* ---------- the finger on the metal ---------- */
{
  let last = null;
  const pull = (id, [x, y], far, light) => {
    if (last?.id === id) scene.touch(x, y, x - last.at[0], y - last.at[1], far, light);
    last = { id, at: [x, y] };
  };
  addEventListener('pointermove', (e) => e.pointerType !== 'touch' && pull('m', spot(e), e.buttons ? 0.1 : 0.075, e.buttons ? 1 : 0.35));
  addEventListener('touchmove', (e) => pull(e.touches[0].identifier, spot(e.touches[0]), 0.1, 1), { passive: true });
  stage.addEventListener('pointerdown', (e) => {
    const at = spot(e);
    last = null;
    scene.skin.drop(at[0] / scene.w, at[1] / scene.h, 0.9);
    go.style.setProperty('--lx', `${clamp((at[0] / scene.w) * 100, 5, 95).toFixed(0)}%`);
  });
}
everyFrame((t, dt) => {
  // glass on its way moves the metal below it
  for (const l of [main, side, bead]) {
    const p = l.parts[0],
      v = Math.hypot(p.x.vel, p.y.vel);
    if (l.on.v > 0.5 && v > 60) scene.touch(l.x, l.y, p.x.vel * dt * 0.5, p.y.vel * dt * 0.5, 0.075, 0.45);
  }
  for (const k in dials) if (dials[k].live) dials[k].tick(dt);
  // the coin
  const g = coinOn,
    on = !!g && g.live && g.i >= 0;
  coinUp.to = on ? 1 : 0;
  coinUp.step(dt);
  coin.style.visibility = coinUp.v > 0.02 && scene.ok ? 'visible' : 'hidden';
  if (on) coin._x = main.x + main.parts[0].w.v - 40;
  const y = main.y,
    inside = !main.clip || (y > main.clip[0] - 10 && y < main.clip[1] - 12);
  coin.style.opacity = inside ? 1 : 0;
  coin.style.transform = `translate3d(${((coin._x || 0) - 19).toFixed(1)}px,${(y - 19).toFixed(1)}px,0) scale(${Math.max(0, coinUp.v).toFixed(3)})`;
});
/** Whatever lies on something stays on it when the page moves or the window changes. */
function stay() {
  if (flow.moving) return;
  for (const k in groups) if (groups[k].live && groups[k].i >= 0) groups[k].rest(true);
  laid(true);
  if (flow.live === 'progress') point(true);
}
for (const p of $$('.page'))
  p.addEventListener('scroll', () => {
    $('#top').style.translate = `0 ${-p.scrollTop}px`; // the way back moves with the title
    stay();
  }, { passive: true });
scene.onSize = () => {
  if (!flow.live || flow.moving) return;
  for (const k in groups) groups[k].ink.dirty = true;
  foodsInk.dirty = bead.gauge.dirty = true;
  for (const k in dials) if (dials[k].live) dials[k].show(true, true);
  if (flow.live === 'progress') graph(true);
  stay();
  if (titleAt < 2 && !running.has('title')) title(titleAt, 0);
};

document.fonts.ready.then(() => {
  for (const k in groups) groups[k].ink.dirty = true;
  flow.go('launch');
  startClock();
});
Glass.all.forEach((l) => l.on.jump(0));
