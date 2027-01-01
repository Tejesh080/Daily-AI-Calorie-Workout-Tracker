// The screens. Every number is worked out: the target with the app's own formula, the food with the app's own food database.
import { Field, Spring, Thread, calm, clamp, mix, roundBox, springCurve, tick } from './light.js';
import { Stack, buzz, dial, dialHtml, el, fmt, glowArc, roll, seg } from './parts.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const TAU = Math.PI * 2, phone = $('#phone'), use = (n) => `<svg class="ic"><use href="#i-${n}"/></svg>`;
const PRO = '#C8FF3D', CARB = '#FFB84D', FAT = '#AE9FFF', SALT = '#E9E4D4', SALTMAX = 2000;
if (CSS.supports('transition-timing-function', 'linear(0,1)')) document.documentElement.style.setProperty('--sp', springCurve(620));

// ---------- food: per 100 g, from the app's database: kcal, protein, carbs, fat, sodium in mg ----------
const F = {
  chilla: [136, 7.8, 21, 2.85, 136], curd: [78, 3.82, 5.57, 4.48, 42], chai: [36.7, 1.27, 5.06, 1.25, 16.5], kad: [108, 4.33, 7.34, 6.81, 144], roti: [202, 5.88, 35.6, 3.56, 1.16],
  salad: [37.8, 2.29, 5.48, 0.739, 116], alm: [607, 20.3, 20.4, 54, 3], ban: [97, 0.74, 22.7, 0.28, 0], moong: [81.8, 4.44, 12.2, 1.97, 2.24], poha: [169, 3.94, 24.1, 6.45, 54.6],
  tand: [201, 23.3, 1.89, 10.5, 334], dal: [74, 3.32, 7.96, 3.06, 41.8], ghee: [876, 0.28, 0, 99.5, 2],
};
const eat = (k, g, name, much) => { const v = F[k].map((x) => (x * g) / 100); return { name, much, kcal: Math.round(v[0]), p: v[1], c: v[2], f: v[3], na: v[4] }; };
const sum = (list) => list.reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f, na: a.na + x.na }), { kcal: 0, p: 0, c: 0, f: 0, na: 0 });
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const roti = (n) => eat('roti', 36 * n, 'Roti', s(n, 'roti')), chai = (g = 150) => eat('chai', g, 'Chai with milk and sugar', `${g} ml`), chilla = (n) => eat('chilla', 52 * n, 'Besan chilla', s(n, 'chilla')), curd = (g = 150) => eat('curd', g, 'Curd', '1 bowl');
const moong = (n) => eat('moong', 150 * n, 'Moong dal', s(n, 'katori')), kad = () => eat('kad', 318, 'Kadhai paneer', '1 bowl'), salad = () => eat('salad', 200, 'Moong sprout salad', '1 bowl'), nuts = (n) => eat('alm', 1.2 * n, 'Almonds', `${n} almonds`), ban = () => eat('ban', 126, 'Banana', '1 banana');
const poha = (g = 200) => eat('poha', g, 'Poha', '1 plate'), tand = (g) => eat('tand', g, 'Tandoori chicken', `${g} g`), dal = (n = 1) => eat('dal', 353 * n, 'Dal makhani', s(n, 'bowl')), ghee = (n) => eat('ghee', 4.7 * n, 'Ghee', s(n, 'teaspoon'));
// Seven days, today last. A day is breakfast, lunch, snack, dinner.
const DAYS = [
  [[poha(), chai()], [moong(2), roti(4), curd()], [ban()], [kad(), roti(4), salad()]],
  [[chilla(4), chai()], [dal(), roti(5), salad()], [nuts(20), chai()], [moong(2), roti(4), curd()]],
  [[poha(250), chai()], [kad(), roti(4)], [ban(), curd()], [moong(2), roti(5)]],
  [[chilla(3), curd(), chai()], [moong(3), roti(5)], [nuts(15)], [dal(), roti(4), salad()]],
  [[poha(), curd()], [tand(300), roti(3)], [ban(), chai()], [moong(2), roti(4)]],
  [[chilla(4), chai()], [tand(400), roti(4), salad()], [nuts(15), chai()], [kad(), roti(3)]],
  [[chilla(4), curd(200), chai()], [kad(), roti(5), moong(2), salad()], [nuts(15), ban(), chai(200)], []],
];
const NAMES = ['Breakfast', 'Lunch', 'Snack', 'Dinner'], PICS = [['besan-chilla', 'kadhai-paneer', 'almonds', 'dal-makhani']];
const pic = (d, m) => { const f = DAYS[d][m][0]?.name; return { 'Dal makhani': 'dal-makhani', 'Tandoori chicken': 'tandoori-chicken', 'Kadhai paneer': 'kadhai-paneer', Almonds: 'almonds', 'Besan chilla': 'besan-chilla' }[f] ?? PICS[0][m]; };
// The app's own dishes: name, picture, kind, kcal, protein, carbs, fat, what is on the plate.
const DISHES = [
  ['Palak paneer with roti and cooked tori', 'palak-paneer', 0, 411, 15, 58, 13, 'Paneer in spinach, with rotis and ridge gourd on the side.'],
  ['Tofu tikka with roti and cooked lauki', 'tofu-tikka', 0, 456, 40, 37, 20, 'Grilled tofu, a roti and bottle gourd.'],
  ['Paneer chilla with stir-fried moong sprouts', 'paneer-chilla', 0, 485, 29, 54, 18, 'Besan chillas filled with paneer, and sprouts from the pan.'],
  ['Tandoori chicken with boiled rice and tomato', 'tandoori-chicken', 2, 524, 38, 56, 16, 'Chicken from the tandoor, rice and fresh tomato.'],
  ['Soya keema with roti', 'soya-keema', 0, 401, 32, 55, 6, 'Spiced soya mince with rotis.'],
  ['Basa fish with roti', 'basa-fish', 2, 313, 34, 26, 7, 'A fillet from the pan and a roti.'],
  ['Kadhai paneer with roti and cooked bhindi', 'kadhai-paneer', 0, 384, 15, 46, 16, 'Paneer with peppers, a roti and okra.'],
];

// ---------- the person, and the app's own formula for the target ----------
const me = { male: true, age: 30, cm: 173, kg: 105, goal: 90, pace: 0.5, act: 1.55, move: 2, water: 3, days: new Set([1, 3, 5]) };
const ACT = [[1.2, 'Mostly sitting, little exercise'], [1.375, 'On your feet a lot, or a workout or two'], [1.55, 'Three to five workouts, or a job on your feet'], [1.725, 'A hard workout nearly every day']];
function plan() {
  const burn = (10 * me.kg + 6.25 * me.cm - 5 * me.age + (me.male ? 5 : -161)) * me.act, pace = me.goal < me.kg ? me.pace : 0;
  const kcal = Math.max(me.male ? 1500 : 1200, Math.round((burn - (pace * 7700) / 7) / 10) * 10);
  const p = Math.round(Math.max(me.male ? 54 : 46, Math.min((me.move ? 1.6 : 1.2) * Math.min(me.goal, me.kg), (0.3 * kcal) / 4))), f = Math.round((kcal * 0.25) / 9);
  return { burn: Math.round(burn), kcal, p, f, c: Math.round((kcal - p * 4 - f * 9) / 4), loss: Math.max(0, ((burn - kcal) * 7) / 7700) };
}
const today = new Date();
const plus = (d) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + d), say = (d, o) => d.toLocaleDateString('en-GB', o);

// ---------- the light ----------
const field = new Field($('#field')), thread = new Thread($('#tback'), $('#tfront'), phone);
/** Where something stands in the phone when nothing is moving: animations do not disturb it. */
function pos(n) {
  let x = 0, y = 0;
  for (let e = n; e && e !== phone; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; if (e.offsetParent && e.offsetParent !== phone) y -= e.offsetParent.scrollTop; }
  return { x, y, w: n.offsetWidth, h: n.offsetHeight };
}
const shapes = {
  /** It comes in from above, runs round the bowl in front and ends in the button. */
  welcome() {
    const b = pos($('#turn')), c = pos($('#s-welcome .cta')), cx = b.w / 2, cy = b.h * mix(0.5, 0.63, room), rx = b.w * mix(0.3, 0.455, room), ry = b.w * 0.15 * room;
    return [(u, t) => {
      const a = -1.9 + u * TAU * 1.18 + t * 0.32, tilt = 0.14, x = rx * Math.cos(a), y = ry * Math.sin(a);
      return [cx + x, cy + y - x * tilt, Math.sin(a) > -0.12 ? 1 : -1, clamp(u * 1.5) * 0.95];
    }, { ms: 1500, live: true }, c];
  },
  steps(n) {
    const b = pos($('.prog', $(`#s-${now}`)));
    return [(u, t) => [b.x + b.w * (n / 3) * u, b.y + 1 + Math.sin(u * 9 - t * 1.6) * 1.3 * Math.sin(u * Math.PI), 1, 0.2 + 0.8 * u], { ms: 950, live: true, swing: 12 }];
  },
  ring(node, cy, r, a = 1) {
    const b = pos(node);
    return [(u) => { const q = u * TAU * 0.9999 - Math.PI / 2; return [b.x + b.w / 2 + r * Math.cos(q), b.y + cy + r * Math.sin(q), 1, a]; }, { ms: 900, whip: 0.6, swing: 34 }];
  },
  orb() {
    const b = pos($('#orb')), r = 32;
    return [(u) => { const q = -Math.PI * 1.35 + u * TAU * 0.93; return [b.x + b.w / 2 + r * Math.cos(q), b.y + b.h / 2 + r * Math.sin(q), 1, u * u * 0.95]; }, { ms: 850, whip: 0.7, swing: 40 }];
  },
  plate(w, h) { return [(u) => [...roundBox({ x: (phone.offsetWidth - w) / 2, y: phone.offsetHeight - 14 - h, w, h }, 36, u * 0.985), 1, 0.12 + 0.8 * u * u], { ms: 620, whip: 0.35, swing: 6 }]; },
};
const draw = (name, ...a) => { const [f, o] = shapes[name](...a); thread.to(f, o); };

// ---------- going from one section to the next ----------
const SECTIONS = [['welcome', 'Welcome'], ['about', 'About you'], ['habits', 'How you eat and move'], ['goal', 'Your goal'], ['target', 'Daily target'], ['today', 'Today'], ['meals', 'Meals'], ['log', 'Log with AI'], ['plus', 'The + menu']];
const TIPS = {
  welcome: ['Swipe the food to turn it', 'Watch the light run round the bowl', 'Press a button and hold it'],
  about: ['Drag or flick the ruler', 'Tap the big number to type it', 'Switch between cm and feet'],
  habits: ['Tap from one end of a switch to the other', 'Choose Walking and the days fold away'],
  goal: ['Drag the goal and watch the line', 'Change the pace and the date moves'],
  target: ['Tap “See what it is made of”', 'Then drag the plates round', 'Tap a plate to read about it'],
  today: ['Tap another day', 'Tap Layers, then the salt plate on yesterday', 'Press the card and move', 'Open a meal'],
  meals: ['Open a dish and add it', 'Change the filter'],
  log: ['Tap “Work it out”', 'Change an amount on a plate', 'Add it, and watch Today'],
  plus: ['Tap Water a few times', 'Save a new weight'],
};
$('#sections').innerHTML = SECTIONS.map(([k, n]) => `<li><a href="#${k}" data-s="${k}">${n}</a></li>`).join('');
let now = '';
const enter = {}, leave = {}, seen = new Set(), TABS = ['today', 'meals', 'train', 'progress'];
const go = (k) => { if (location.hash === `#${k}`) show(k); else location.hash = k; };
function show(k) {
  if (!$(`#s-${k}`) && k !== 'plus') k = 'welcome';
  const menu = k === 'plus', to = menu ? 'today' : k, was = now;
  closeDish(true); if (!menu) plate(false, true);
  if (to !== was) {
    leave[was]?.();
    if (was) $(`#s-${was}`).classList.remove('on');
    now = to;
    const n = $(`#s-${to}`);
    n.classList.toggle('quick', seen.has(to) && TABS.includes(to)); seen.add(to);
    n.scrollTop = 0; n.classList.add('on');
    field.to(to);
    const tab = TABS.includes(to), i = TABS.indexOf(to);
    $('#nav').classList.toggle('away', !tab); $('#orb').classList.toggle('away', !tab);
    if (tab) { $$('#nav a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.k === to)); dropTo(i, !TABS.includes(was)); draw('orb'); }
    enter[to]?.(was);
    const c = $('.cta .comet', n);
    if (c && !calm.matches) { c.classList.remove('run'); setTimeout(() => c.classList.add('run'), to === 'target' ? 2100 : 700); }
    n.tabIndex = -1; if (was) n.focus({ preventScroll: true });
  }
  $$('#sections a').forEach((a) => { const on = a.dataset.s === k; a.removeAttribute('aria-current'); if (on) { a.setAttribute('aria-current', 'page'); const o = $('#sections'); o.scrollTo?.({ left: a.offsetLeft - o.clientWidth / 2 + a.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' }); } });
  $('#tips').innerHTML = (TIPS[k] ?? ['This one is not designed yet']).map((x) => `<li>${x}</li>`).join('');
  if (menu) setTimeout(() => plate(true), was === 'today' ? 0 : 500);
}
addEventListener('hashchange', () => show(location.hash.slice(1)));
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { buzz(); go(b.dataset.go); } });
document.addEventListener('pointerdown', (e) => { const c = e.target.closest('.cta')?.querySelector('.comet'); if (c && !calm.matches) { c.classList.remove('run'); void c.offsetWidth; c.classList.add('run'); } });
const drop = $('.drop'), dropS = [new Spring(0, dropDraw, { eps: 0.1 }), new Spring(0, dropDraw, { eps: 0.1 })];
function dropDraw() { const [a, b] = dropS ?? []; if (b) { drop.style.transform = `translateX(${a.x}px)`; drop.style.width = `${Math.max(20, b.x - a.x)}px`; } }
function dropTo(i, still) {
  const a = $$('#nav a')[i], w = 66, x = a.offsetLeft + a.offsetWidth / 2 - w / 2, right = x > dropS[0].goal;
  if (still) { dropS[0].set(x); dropS[1].set(x + w); return; }
  Object.assign(dropS[0], right ? { k: 130, c: 20 } : { k: 300, c: 28 }); Object.assign(dropS[1], right ? { k: 300, c: 28 } : { k: 130, c: 20 });
  dropS[0].to(x); dropS[1].to(x + w);
}
let toastT;
function toast(text) { const t = $('#toast'); t.innerHTML = `${use('check')}<span></span>`; t.lastChild.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

// ---------- welcome: a turntable ----------
const objs = $$('.obj'), words = $$('.words b'), lits = $$('.wcopy h1 span'), THIRD = TAU / 3;
let front = -1, room = 1;
/** The food gets the space the words leave: on a short phone it is smaller, never on top of them. */
function fit() { const h = Math.max(170, phone.offsetHeight - $('.wcopy').offsetHeight - 4); room = clamp(h / 480, 0.46, 1); $('#turn').style.height = $('.words').style.height = `${h}px`; phone.style.setProperty('--ts', room); }
const table = new Spring(-1.5, () => {
  const W = phone.offsetWidth, H = $('#turn').offsetHeight, S = room;
  objs.forEach((o, i) => {
    const q = table.x + i * THIRD, z = (Math.cos(q) + 1) / 2, x = Math.sin(q), k = mix(0.4, 1, z * z) * S, h = o.offsetHeight || $('.near', o).offsetHeight;
    o.style.transform = `translate3d(${x * W * 0.37}px,${mix(H * 0.3, H * mix(0.5, 0.63, room), z) - h / 2}px,0) scale(${k})`;
    o.style.zIndex = Math.round(z * 10); $('.near', o).style.opacity = clamp((z - 0.42) * 2.6); $('.far', o).style.opacity = clamp((1 - z) * 2.4) * mix(0.55, 1, z);
    words[i].style.opacity = clamp((z - 0.72) * 3.6); words[i].style.transform = `translateX(calc(-50% + ${-x * W * 0.5}px))`;
    if (z > 0.8 && front !== i) { front = i; lits.forEach((l, j) => l.classList.toggle('lit', i === j)); if (drag0) buzz(4); }
  });
}, { k: 46, c: 11.5 });
let drag0 = null, turnT, touched = false;
const onward = () => { clearTimeout(turnT); if (!touched && !calm.matches) turnT = setTimeout(() => { if (now === 'welcome' && !document.hidden) table.to(table.goal - THIRD); onward(); }, 4200); };
$('#turn').addEventListener('pointerdown', (e) => { touched = true; clearTimeout(turnT); table.on?.(); table.on = null; drag0 = { x: e.clientX, v: table.x, l: e.clientX, t: e.timeStamp, sp: 0 }; $('#turn').setPointerCapture(e.pointerId); });
$('#turn').addEventListener('pointermove', (e) => { if (!drag0) return; const g = 1.9 / phone.offsetWidth; drag0.sp = mix(drag0.sp, ((e.clientX - drag0.l) * g * 1000) / Math.max(1, e.timeStamp - drag0.t), 0.5); drag0.l = e.clientX; drag0.t = e.timeStamp; table.set(drag0.v + (e.clientX - drag0.x) * g); });
const drop0 = (e) => { if (!drag0) return; const tap = Math.abs(e.clientX - drag0.x) < 5, aim = table.x + clamp(drag0.sp * 0.28, -1.6, 1.6); table.to((tap ? Math.round(table.x / THIRD) - 1 : Math.round(aim / THIRD)) * THIRD, drag0.sp); drag0 = null; };
$('#turn').addEventListener('pointerup', drop0); $('#turn').addEventListener('pointercancel', drop0);
enter.welcome = () => { touched = false; fit(); table.set(1.7); table.to(0); draw('welcome'); onward(); };
leave.welcome = () => clearTimeout(turnT);

// ---------- step 1: about you ----------
seg($('#sex'), 0, (i) => { me.male = !i; });
const CM = { min: 120, max: 215, step: 1, major: 10, show: undefined, read: undefined }, INCH = { min: 48, max: 84, step: 1, major: 12, show: (v) => `${Math.floor(Math.round(v) / 12)}'${Math.round(v) % 12}"`, read: (t) => { const [f, i = 0] = t.match(/\d+/g) ?? []; return f > 8 ? +f : f * 12 + +i; } };
const kgs = (v) => (Number.isInteger(Math.round(v * 10) / 10) ? String(Math.round(v)) : v.toFixed(1)), KG = { min: 35, max: 200, step: 0.5, major: 10, show: kgs }, LB = { min: 78, max: 440, step: 1, major: 10, show: undefined };
function addDial(box, id, label, unit, units, o) {
  const n = el(`<div class="dial" id="${id}">${dialHtml(label, unit, units?.map((u) => u.name))}</div>`);
  box.append(n);
  o.label = label;
  const d = dial(n, o);
  $$('.units button', n).forEach((b, i) => b.addEventListener('click', () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    const real = units[0].name === 'cm' ? me.cm : me[o.key], u = units[i];
    $$('.units button', n).forEach((x) => x.setAttribute('aria-pressed', x === b));
    Object.assign(o, u.scale); o.size = u.size; $('.dnum small', n).textContent = u.unit ?? u.name; buzz();
    const bar = $('.ruler', n); bar.setAttribute('aria-valuemin', o.min); bar.setAttribute('aria-valuemax', o.max);
    d.set(real / u.size);
  }));
  return Object.assign(d, { n, o });
}
const HU = [{ name: 'cm', scale: CM, size: 1 }, { name: 'ft', unit: 'ft in', scale: INCH, size: 2.54 }], WU = [{ name: 'kg', scale: KG, size: 1 }, { name: 'lb', scale: LB, size: 0.45359 }];
const dials = [
  addDial($('#dials'), 'd-age', 'Age', 'years', null, { value: 30, min: 18, max: 90, step: 1, major: 10, on: (v) => { me.age = v; } }),
  addDial($('#dials'), 'd-cm', 'Height', 'cm', HU, { value: 173, ...CM, size: 1, key: 'cm', on(v) { me.cm = v * this.size; } }),
  addDial($('#dials'), 'd-kg', 'Weight', 'kg', WU, { value: 105, ...KG, size: 1, key: 'kg', on(v) { me.kg = v * this.size; } }),
];
const openDial = (i) => dials.forEach((d, j) => d.n.classList.toggle('shut', i !== j));
dials.forEach((d, i) => $('.dhead', d.n).addEventListener('click', () => { if (d.n.classList.contains('shut')) { buzz(); openDial(i); } }));
// Continue says yes to the number that is showing and opens the next one; after the third it goes on.
$('#aboutnext').addEventListener('click', () => {
  const i = dials.findIndex((d) => !d.n.classList.contains('shut'));
  dials[i].n.classList.add('set'); buzz();
  const next = dials.findIndex((d) => !d.n.classList.contains('set'));
  if (next < 0) go('habits'); else openDial(next);
});
enter.about = () => { openDial(0); draw('steps', 1); };

// ---------- step 2: how you eat and move ----------
seg($('#diet'), 2);
seg($('#act'), 2, (i) => { me.act = ACT[i][0]; $('#actnote').textContent = ACT[i][1]; }); $('#actnote').textContent = ACT[2][1];
seg($('#move'), 2, (i) => { me.move = i; $('#dayfold').classList.toggle('shut', !i); $('#dayfold').inert = !i; });
$('#traindays').innerHTML = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d, i) => `<button type="button" aria-label="${d}" aria-pressed="${me.days.has(i + 1)}">${d[0]}</button>`).join('');
$('#traindays').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); buzz(); } });
enter.habits = () => draw('steps', 2);

// ---------- step 3: your goal ----------
const goal = addDial($('#goaldial'), 'd-goal', 'Goal weight', 'kg', null, { value: 90, ...KG, min: 40, mark: () => me.kg, on: (v) => { me.goal = v; way(); } });
goal.n.classList.add('set');
seg($('#pace'), 1, (i) => { me.pace = [0.25, 0.5, 0.75, 1][i]; way(); });
const wayS = new Spring(0.5, () => wayDraw(), { k: 90, c: 15 });
function way() {
  const p = plan(), left = Math.max(0, me.kg - me.goal), weeks = p.loss > 0.01 ? left / p.loss : 0;
  $('#way0').innerHTML = `<b>${kgs(Math.round(me.kg * 2) / 2)} kg</b>today`;
  $('#way1').innerHTML = left ? `<b>${kgs(me.goal)} kg</b>${say(plus(Math.round(weeks * 7)), { day: 'numeric', month: 'long', year: 'numeric' })}` : `<b>${kgs(me.kg)} kg</b>and staying there`;
  // The faster it goes, the nearer the end comes; the more there is to lose, the deeper the line falls.
  wayS.fall = clamp(left / 30, 0, 1); wayS.to(left ? clamp(0.3 + weeks / 95, 0.42, 0.98) : 0.98); wayDraw();
}
function wayDraw() {
  const b = $('#way'), W = b.offsetWidth, H = 138;
  if (!W || !wayS) return;
  const x1 = mix(60, W - 10, wayS.x), y0 = 46, y1 = y0 + 6 + (wayS.fall ?? 0.5) * 36, bend = `C${mix(8, x1, 0.38)} ${mix(y0, y1, 0.78)} ${mix(8, x1, 0.6)} ${y1} ${x1} ${y1}`;
  $('.wl', b).setAttribute('d', `M8 ${y0}${bend}`); $('.wf', b).setAttribute('d', `M8 ${y0}${bend}V${H}H8Z`); $('.wt', b).setAttribute('d', `M${x1 + 10} ${y1}H${W}`);
  $('.w0', b).setAttribute('cx', 8); $('.w0', b).setAttribute('cy', y0);
  for (const c of ['.w1', '.w2']) { $(c, b).setAttribute('cx', x1); $(c, b).setAttribute('cy', y1); }
  const r = $('#way1'), w = r.offsetWidth; $('#way0').style.cssText = 'left:0;top:0'; r.style.cssText = `left:${clamp(x1 - w + 6, 96, W - w)}px;top:${y1 + 12}px;text-align:right`;
}
enter.goal = () => { goal.again(); way(); draw('steps', 3); };

// ---------- the layers: the same plates on Target and on Today ----------
const callsHtml = (list) => list.map((l, i) => `<button type="button" class="call" data-i="${i}" aria-pressed="false"><b>${l.name}</b><span class="less"></span><span class="more"></span></button>`).join('');
const LAYERS = [{ name: 'Protein', c: PRO }, { name: 'Carbs', c: CARB }, { name: 'Fat', c: FAT }, { name: 'Salt', c: SALT, apart: true }];
function layered(box, node, o) {
  node.insertAdjacentHTML('beforeend', callsHtml(LAYERS));
  const calls = $$('.call', node), leads = $('.leads', node);
  const st = new Stack(node, { R: 118, layers: LAYERS.map((l) => ({ ...l, fill: 0, start: 0, share: 0.2 })), onPick: (i) => pick(i) });
  Object.assign(st, o);
  const pick = (i) => { st.choose(i); box.dataset.pick = i; calls.forEach((c, j) => c.setAttribute('aria-pressed', i === j)); buzz(); };
  calls.forEach((c, i) => c.addEventListener('click', (e) => { e.stopPropagation(); pick(st.pick === i ? -1 : i); }));
  st.after = (_, k) => {
    leads.style.opacity = clamp(k * 2.2 - 1);
    if (k < 0.4) return;
    let d = '', dots = '';
    st.spots.forEach(([x, y], i) => {
      const on = st.pick < 0 || st.pick === i ? 1 : 0.3;
      calls[i].style.transform = `translate(${o.callX}px,${(y - 14).toFixed(1)}px)`;
      d += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}H${o.callX - 8}" opacity="${on}"/>`; dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" opacity="${on}"/>`;
    });
    leads.innerHTML = d + dots;
  };
  return { st, calls, pick, open(on) { box.classList.toggle('open', on); st.open(on); if (!on) pick(-1); calls.forEach((c) => (c.tabIndex = on ? 0 : -1)); } };
}
const words4 = (L, less, more) => L.calls.forEach((c, i) => { $('.less', c).textContent = less[i]; $('.more', c).textContent = more[i]; });

// ---------- daily target ----------
const T = layered($('#tstack'), $('#tstack'), { flatY: 172, midY: 163, side: 110, small: 90, gap: 75, callX: 216 });
let tT = [];
enter.target = () => {
  const p = plan(), k = p.kcal, share = [(p.p * 4) / k, (p.c * 4) / k, (p.f * 9) / k], G = 0.014, open = $('#tstack').classList.contains('open');
  tT.forEach(clearTimeout); tT = [];
  if (open) T.open(false);
  $('#tsee span').textContent = 'See what it is made of';
  T.st.fill([{ share: share[0], fill: 0, start: 0 }, { share: share[1], fill: 0, start: 1 }, { share: share[2], fill: 0, start: 1 }, { share: 0.06, fill: 0, start: 0 }], true);
  $('#tnum').dataset.v = ''; roll($('#tnum'), 0); $('#tnum').dataset.v = ' ';
  draw('ring', $('#tstack'), 172, 106);
  const later = (ms, f) => tT.push(setTimeout(f, calm.matches ? 0 : ms));
  // The thread closes into a ring, the ring takes the light over, then it parts into three.
  later(520, () => roll($('#tnum'), k));
  later(760, () => { T.st.fill([{ fill: 0.9985, start: 0, tip: true }, { fill: 0, start: 1 }, { fill: 0, start: 1 }, { fill: 0, start: 0 }]); });
  later(1050, () => { const [f] = shapes.ring($('#tstack'), 172, 106, 0); thread.to(f, { ms: 700, swing: 0 }); });
  later(1500, () => { buzz(12); T.st.fill([{ fill: share[0] - G, start: 0 }, { fill: share[1] - G, start: share[0] }, { fill: share[2] - G, start: share[0] + share[1] }, { fill: 0, own: 0.9985, start: 0 }]); });
  const lose = p.loss.toFixed(p.loss < 0.095 || Math.abs(p.loss * 10 - Math.round(p.loss * 10)) < 0.06 ? 1 : 2);
  $('#tsay').innerHTML = me.goal < me.kg ? `Eat ${fmt(k)} and lose <em>${lose === '0.5' ? 'half a kilo' : lose === '1.0' ? 'a kilo' : `${lose} kg`} a week</em>` : `Eat ${fmt(k)} and <em>stay where you are</em>`;
  $('#tburn').textContent = `Your body burns about ${fmt(p.burn)} kcal a day.`;
  const nd = Math.max(1, Math.round((k * 0.38) / 123)), nr = Math.max(1, Math.round((k - nd * 123 - 3 * 55) / 72.7));
  $('#tfood').textContent = `In food, that is about ${nr} rotis, ${s(nd, 'katori')} of dal and 3 cups of chai.`;
  words4(T, [`${p.p} g, ${Math.round(share[0] * 100)}% of the day`, `${p.c} g, ${Math.round(share[1] * 100)}% of the day`, `${p.f} g, ${Math.round(share[2] * 100)}% of the day`, 'Under 2,000 mg sodium'], ['Dal, paneer, curd, eggs and chicken', 'Rotis, rice, poha and fruit', 'Ghee, oil, nuts and paneer', 'About a level teaspoon of salt a day']);
};
leave.target = () => tT.forEach(clearTimeout);
$('#tsee').addEventListener('click', () => { const on = !$('#tstack').classList.contains('open'); buzz(8); T.open(on); $('#tsee span').textContent = on ? 'Put it back together' : 'See what it is made of'; });

// ---------- today ----------
let day = 6;
const D = layered($('#slab'), $('#dstack'), { flatY: 172, side: 108, small: 90, gap: 84, callX: 214 });
/** Three thin glowing arcs with their number inside; gives back a function that sets them. */
function macros(node) {
  const m = LAYERS.slice(0, 3).map((l) => { const n = el(`<div class="macro"><span class="ga"><b></b></span><strong>${l.name}</strong><span></span></div>`); node.append(n); return { n, arc: glowArc($('.ga', n), l.c, 74, 3) }; });
  return (got, want, text) => m.forEach(({ n, arc }, i) => { arc.to(got[i] / want[i]); roll($('b', n), Math.round(got[i])); n.lastChild.textContent = text(got[i], want[i]); });
}
const dayMacros = macros($('#dmacros'));
const eaten = (d = day) => sum(DAYS[d].flat());
const gap = (got, want) => { const x = Math.round(want - got); return x >= 0 ? `${x} g left` : `${-x} g over`; };
function paintDay() {
  const t = plan(), e = eaten(), left = t.kcal - e.kcal, k = Math.max(t.kcal, e.kcal), sh = [(e.p * 4) / k, (e.c * 4) / k, (e.f * 9) / k], all = sh[0] + sh[1] + sh[2] || 1, f = Math.min(1, e.kcal / k) / all, G = 0.012;
  const a = sh.map((x) => x * f), last = day === 6;
  $('#dayname').textContent = last ? 'Today' : day === 5 ? 'Yesterday' : say(plus(day - 6), { weekday: 'long' });
  roll($('#dnum'), e.kcal); roll($('#dtop'), e.kcal);
  $('#dleft').innerHTML = left >= 0 ? `${fmt(left)} kcal <em>left${last ? ' for dinner' : ''}</em>` : `${fmt(-left)} kcal <em>over</em>`;
  if (last && DAYS[6][3].length) $('#dleft').innerHTML = `${fmt(Math.abs(left))} kcal <em>${left >= 0 ? 'left' : 'over'}</em>`;
  D.st.fill([
    { share: a[0], start: 0, fill: Math.max(0, a[0] - G), own: e.p / t.p }, { share: a[1], start: a[0], fill: Math.max(0, a[1] - G), own: e.c / t.c },
    { share: a[2], start: a[0] + a[1], fill: a[2], own: e.f / t.f, tip: true }, { share: 0.05, start: 0, fill: 0, own: Math.min(0.9985, e.na / SALTMAX) },
  ]);
  dayMacros([e.p, e.c, e.f], [t.p, t.c, t.f], gap);
  const over = e.na > SALTMAX, na = `${fmt(e.na)} mg sodium`;
  words4(D, [gap(e.p, t.p), gap(e.c, t.c), gap(e.f, t.f), over ? `Too high for ${last ? 'today' : 'one day'}` : `${fmt(SALTMAX - e.na)} mg sodium left`], [`${Math.round(e.p)} of ${t.p} g`, `${Math.round(e.c)} of ${t.c} g`, `${Math.round(e.f)} of ${t.f} g`, over ? `${na}, ${fmt(e.na - SALTMAX)} mg over the limit` : `${na} of ${fmt(SALTMAX)}`]);
  D.calls[3].style.setProperty('--w', over ? 'var(--over)' : 'inherit');
  D.st.plates[3].g.style.setProperty('--c', over ? '#FF8A75' : SALT);
  const g = $('#mini g'), len = TAU * 11; let o = '', from = 0;
  a.forEach((x, i) => { o += `<circle cx="15" cy="15" r="11" stroke="${LAYERS[i].c}" stroke-dasharray="${Math.max(0, x * len - 0.8)} ${len}" stroke-dashoffset="${-from * len}"/>`; from += x; }); g.innerHTML = o;
  $('#minit').textContent = left >= 0 ? `${fmt(left)} kcal left` : `${fmt(-left)} kcal over`;
  $('#mleft').textContent = `You have ${fmt(Math.max(0, t.kcal - eaten(6).kcal))} kcal left today.`;
}
function paintMeals(fresh = -1) {
  $('#meallist').innerHTML = DAYS[day].map((m, i) => {
    const t = sum(m);
    if (!m.length) return `<div class="rise"><div class="meal glass empty"><button type="button" class="mrow" data-go="log"><span class="frame">${use('plus')}</span><span class="mt"><b>Dinner</b><small>Say it, type it or take a photo</small></span></button></div></div>`;
    return `<div class="rise"><div class="meal glass${i === fresh ? ' gain' : ''}"><button type="button" class="mrow" aria-expanded="false"><span class="frame"><img src="img/${pic(day, i)}.webp" alt=""></span><span class="mt"><b>${NAMES[i]}</b><small>${m.map((f) => f.name).join(', ')}</small></span><span class="k">${fmt(t.kcal)}</span></button><div class="fold shut" inert><div><ul class="mfoods">${m.map((f) => `<li><span>${f.name} <small>${f.much}</small></span><span class="num">${f.kcal}</span></li>`).join('')}</ul></div></div></div></div>`;
  }).join('');
}
$('#meallist').addEventListener('click', (e) => { const b = e.target.closest('.mrow[aria-expanded]'); if (!b) return; const on = b.getAttribute('aria-expanded') !== 'true', f = b.nextElementSibling; b.setAttribute('aria-expanded', on); f.classList.toggle('shut', !on); f.inert = !on; buzz(); });
$('#days').insertAdjacentHTML('beforeend', DAYS.map((_, i) => { const d = plus(i - 6); return `<button type="button" aria-label="${say(d, { weekday: 'long', day: 'numeric', month: 'long' })}">${say(d, { weekday: 'short' })}<b>${d.getDate()}</b></button>`; }).join(''));
seg($('#days'), 6, (i) => { day = i; trail(); paintDay(); paintMeals(); });
// The light trail: through every day by how much of the target was eaten, brightest where you are.
const trailS = new Spring(6, () => trailDraw(), { k: 110, c: 17 });
const trail = () => trailS.to(day);
function trailDraw() {
  const v = $('.trail'), W = $('#days').offsetWidth, c = W / 7;
  if (!W || !trailS) return;
  const t = plan().kcal, pts = DAYS.map((_, i) => [c * (i + 0.5), 11 - clamp((eaten(i).kcal / t - 0.85) * 18, -3.5, 4)]);
  let d = `M${pts[0].join(' ')}`; for (let i = 1; i < 7; i++) { const [a, b] = pts[i - 1], [x, y] = pts[i]; d += `C${a + c / 2} ${b} ${x - c / 2} ${y} ${x} ${y}`; }
  v.setAttribute('viewBox', `0 0 ${W} 22`);
  v.innerHTML = `<defs><radialGradient id="trg" gradientUnits="userSpaceOnUse" cx="${c * (trailS.x + 0.5)}" cy="11" r="${c * 2.6}"><stop stop-color="#F0FFC4"/><stop offset=".35" stop-color="#C8FF3D" stop-opacity=".8"/><stop offset="1" stop-color="#C8FF3D" stop-opacity=".12"/></radialGradient></defs><path d="${d}" fill="none" stroke="url(#trg)" stroke-opacity=".16" stroke-width="6"/><path d="${d}" fill="none" stroke="url(#trg)" stroke-width="1.5"/>${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === day ? 3 : 1.8}" fill="${i === day ? '#F6FFDC' : '#A9BF6E'}"/>`).join('')}`;
}
$('#dsee').addEventListener('click', () => { const on = !$('#slab').classList.contains('open'); buzz(8); D.open(on); $('#dsee').setAttribute('aria-pressed', on); $('#dsee span').textContent = on ? 'Close' : 'Layers'; if (on) for (const x of tiltS) x.to(0); });
let first = true;
enter.today = () => {
  if (first) { first = false; D.st.fill([0, 1, 2, 3].map(() => ({ fill: 0, start: 0, share: 0.2 })), true); trailS.set(6); }
  if (day !== 6) $$('#days button')[6].click();
  paintMeals(fresh); setTimeout(paintDay, calm.matches ? 0 : 260); fresh = -1; trailDraw();
};
leave.today = () => { $('#mini').classList.remove('on'); if ($('#slab').classList.contains('open')) $('#dsee').click(); };
let fresh = -1;
$('#s-today').addEventListener('scroll', (e) => { const on = e.target.scrollTop > 330; $('#mini').classList.toggle('on', on); $('#mini').tabIndex = on ? 0 : -1; }, { passive: true });
$('#mini').addEventListener('click', () => $('#s-today').scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }));
// The glass leans towards the finger, and the shine follows it.
const tiltS = [new Spring(0, lean, { eps: 0.01 }), new Spring(0, lean, { eps: 0.01 })];
function lean() { if (tiltS) $('#slab').style.transform = `perspective(900px) rotateX(${tiltS[0].x}deg) rotateY(${tiltS[1].x}deg)`; }
function shine(node, x, y) { const b = node.getBoundingClientRect(); node.style.setProperty('--mx', `${x - b.left}px`); node.style.setProperty('--my', `${y - b.top}px`); return [(x - b.left) / b.width - 0.5, (y - b.top) / b.height - 0.5]; }
const slab = $('#slab');
const leanTo = (e) => { if (slab.classList.contains('open') || calm.matches || (e.pointerType !== 'mouse' && !slab.classList.contains('held'))) return; const [x, y] = shine(slab, e.clientX, e.clientY); slab.classList.add('held'); tiltS[0].to(-y * 9); tiltS[1].to(x * 11); };
slab.addEventListener('pointerdown', (e) => { if (!slab.classList.contains('open') && !e.target.closest('button')) { slab.classList.add('held'); leanTo(e); } });
slab.addEventListener('pointermove', leanTo);
for (const k of ['pointerup', 'pointercancel', 'pointerleave']) slab.addEventListener(k, () => { slab.classList.remove('held'); tiltS[0].to(0); tiltS[1].to(0); });

// ---------- meals ----------
const wall = $('#wall');
let kind = 0;
const chips = seg($('#chips'), 0, (i) => { kind = i; paintWall(); });
function paintWall() {
  const left = plan().kcal - eaten(6).kcal, fits = (d) => d[3] <= left, ok = DISHES.filter((d) => kind === 0 || (kind === 3 ? d[2] === 2 : d[2] < kind));
  const list = [...ok].sort((a, b) => fits(b) - fits(a) || b[4] - a[4]);
  const cards = list.map((d, i) => `<div class="${i ? 'rise' : 'rise lead'}" data-in style="--i:${i + 2}"><button type="button" class="pic${i ? (i % 4 === 2 || i % 4 === 3 ? ' tall' : '') : ' lead'}" data-d="${DISHES.indexOf(d)}"><img src="img/${d[1]}.webp" alt=""><i class="spec"></i><span class="cap"><b>${d[0]}</b><span class="tags"><span class="tag">${d[3]} kcal</span><span class="tag p">${d[4]}g protein</span></span></span></button></div>`);
  // Two columns that each run on by themselves, so that a tall card leaves no hole beside it.
  wall.innerHTML = `${cards[0] ?? ''}<div class="col">${cards.filter((_, i) => i % 2).join('')}</div><div class="col">${cards.filter((_, i) => i && !(i % 2)).join('')}</div>`;
}
enter.meals = () => { chips.set(kind); paintDay(); paintWall(); };
wall.addEventListener('pointermove', (e) => { const p = e.target.closest('.pic'); if (p) { shine(p, e.clientX, e.clientY); p.classList.add('held'); } });
wall.addEventListener('pointerout', (e) => { const p = e.target.closest('.pic'); if (p && !p.contains(e.relatedTarget)) p.classList.remove('held'); });
let from = null;
const dish = $('#dish'), SP = springCurve(620, 150, 22), run = (n, k, o) => n.animate(k, { fill: 'both', ...o, duration: calm.matches ? 1 : o.duration });
wall.addEventListener('click', (e) => {
  const b = e.target.closest('.pic'); if (!b) return;
  const d = DISHES[b.dataset.d], t = plan(), e6 = eaten(6), left = t.kcal - e6.kcal;
  from = b; buzz();
  dish.innerHTML = `<button type="button" class="round glass live shutb" aria-label="Close">${use('close')}</button><div class="hero"><img src="img/${d[1]}.webp" alt=""></div><div class="body"><h2>${d[0]}</h2><p class="what">${d[7]}</p><div class="macros"></div><p class="fitl"><span>Left after this</span><b class="num">${fmt(left - d[3])} kcal</b></p><button type="button" class="cta"><span class="comet"></span><span class="t">Add to dinner, ${d[3]} kcal</span><span class="orb1">${use('plus')}</span></button></div>`;
  const set = macros($('.macros', dish)); setTimeout(() => set([d[4], d[5], d[6]], [t.p, t.c, t.f], (g, w) => `${Math.round((g / w) * 100)}% of the day`), calm.matches ? 0 : 280);
  const r = b.getBoundingClientRect(), p = phone.getBoundingClientRect(), box = `inset(${r.top - p.top}px ${p.right - r.right}px ${Math.max(0, p.bottom - r.bottom)}px ${r.left - p.left}px round 28px)`;
  dish.box = box; dish.scrollTop = 0; dish.classList.add('on'); dish.setAttribute('aria-hidden', 'false'); b.style.opacity = 0;
  run(dish, [{ clipPath: box }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], { duration: 560, easing: 'cubic-bezier(.2,.9,.2,1)' });
  run($('.hero img', dish), [{ transform: `translate(${(r.left + r.width / 2 - p.left - p.width / 2)}px,${r.top + r.height * 0.42 - p.top - 215}px) scale(${clamp(r.width / p.width, 0.5, 1)})` }, { transform: 'none' }], { duration: 620, easing: SP });
  $$('.body > *', dish).forEach((n, i) => run(n, [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: calm.matches ? 0 : 150 + i * 45, easing: SP }));
  $('.shutb', dish).focus({ preventScroll: true });
  $('.shutb', dish).onclick = () => closeDish();
  $('.cta', dish).onclick = (ev) => { DAYS[6][3].push({ name: d[0], much: '1 plate', kcal: d[3], p: d[4], c: d[5], f: d[6], na: 420 }); arrive(d[1], ev.currentTarget); };
});
function closeDish(still) {
  if (!dish.classList.contains('on')) return;
  const back = from, done = () => { dish.classList.remove('on'); dish.setAttribute('aria-hidden', 'true'); dish.getAnimations().forEach((a) => a.cancel()); };
  if (back) back.style.opacity = ''; from = null;
  if (still || calm.matches) return done();
  run(dish, [{ clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }, { clipPath: dish.box, opacity: 1, offset: 0.8 }, { clipPath: dish.box, opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.3,.8,.3,1)' }).onfinish = done; back?.focus({ preventScroll: true });
}
/** What was added flies into the day's ring, and the ring grows by it. */
function arrive(img, node) {
  buzz(12);
  const p = phone.getBoundingClientRect(), r = node.getBoundingClientRect(), S = 92, x0 = r.left - p.left + r.width / 2 - S / 2, y0 = r.top - p.top - S - 6;
  fresh = 3; go('today'); toast('Added to dinner');
  if (calm.matches) return;
  const f = el(`<img class="flyer" src="img/${img}.webp" width="${S}" height="${S}" alt="">`); phone.append(f);
  const b = pos($('#dstack')), x1 = b.x + b.w / 2 - S / 2, y1 = b.y + 172 - S / 2;
  f.animate([{ transform: `translate(${x0}px,${y0}px) scale(1)`, opacity: 1 }, { transform: `translate(${mix(x0, x1, 0.62) + 50}px,${mix(y0, y1, 0.72)}px) scale(.8)`, opacity: 1, offset: 0.55 }, { transform: `translate(${x1}px,${y1}px) scale(.12)`, opacity: 0.2 }], { duration: 620, easing: 'cubic-bezier(.35,.05,.2,1)' }).onfinish = () => f.remove();
}

// ---------- log with AI: the plate is read, then comes apart into its foods ----------
const lt = $('#table'), logS = $('#s-log');
const LOG = [
  { k: 'roti', img: 'cut-roti', c: CARB, name: 'Roti', n: 2, start: 2, one: 'roti', many: 'rotis', ratio: 487 / 702, near: [0.35, 0.31, 0.6], far: 0.84, w: 0.35, make: roti },
  { k: 'dal', img: 'cut-dal', c: PRO, name: 'Dal makhani', n: 1, start: 1, one: 'bowl', many: 'bowls', ratio: 454 / 574, near: [0.6, 0.55, 0.62], far: 0.51, w: 0.34, make: dal },
  { k: 'ghee', img: 'cut-ghee', c: FAT, name: 'Ghee', n: 1, start: 1, one: 'teaspoon', many: 'teaspoons', ratio: 503 / 444, near: [0.2, 0.68, 0.27], far: 0.17, w: 0.17, make: ghee },
];
const coin = (rx, ry, th, c) => { // One plate of glass, seen like the food that stands on it.
  let t = ''; for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, q = i % 6 ? 3 : 6; t += `M${(rx - 4) * Math.cos(a)} ${(ry - 2.5) * Math.sin(a)}L${(rx - 4 - q) * Math.cos(a)} ${(ry - 2.5 - q * (ry / rx)) * Math.sin(a)}`; }
  return `<svg class="gp" width="2" height="2" aria-hidden="true"><defs><linearGradient id="cg${c.slice(1)}" x2="1" y2="1"><stop stop-color="${c}" stop-opacity=".30"/><stop offset=".5" stop-color="${c}" stop-opacity=".07"/><stop offset="1" stop-color="${c}" stop-opacity=".22"/></linearGradient></defs><path d="M${-rx} 0v${th}A${rx} ${ry} 0 0 0 ${rx} ${th}v${-th}A${rx} ${ry} 0 0 1 ${-rx} 0Z" fill="${c}" fill-opacity=".16"/><path d="M${-rx} ${th}A${rx} ${ry} 0 0 0 ${rx} ${th}" fill="none" stroke="${c}" stroke-opacity=".5"/><ellipse rx="${rx}" ry="${ry}" fill="url(#cg${c.slice(1)})" stroke="#fff" stroke-opacity=".42"/><path d="${t}" stroke="#fff" stroke-opacity=".28" stroke-width=".8"/><ellipse class="glo" rx="${rx - 14}" ry="${ry - 8.500}" fill="none" stroke="${c}" stroke-width="2"/><ellipse rx="${rx - 14}" ry="${ry - 8.500}" fill="none" stroke="${c}" stroke-width="8" stroke-opacity=".16"/></svg>`;
};
LOG.forEach((f, i) => {
  lt.insertAdjacentHTML('beforeend', `${coin(70, 26, 7, f.c)}<div class="food3"><img src="img/${f.img}.webp" alt=""><img class="cold" src="img/${f.img}.webp" alt=""></div>`);
  f.plate = lt.children[lt.children.length - 2]; f.node = lt.lastElementChild; f.cold = f.node.lastElementChild; f.pop = new Spring(1, () => foods()); f.p = new Spring(0, () => foods(), { k: 90, c: 15 });
  f.call = el(`<div class="call" data-i="${i}"><b>${f.name}</b><span class="less num"></span><span class="stepper"><button type="button" aria-label="Less ${f.name.toLowerCase()}">${use('minus')}</button><span></span><button type="button" aria-label="More ${f.name.toLowerCase()}">${use('plus')}</button></span></div>`); lt.append(f.call);
  $$('.stepper button', f.call).forEach((b, j) => b.addEventListener('click', () => { const n = clamp(f.n + (j ? 1 : -1), 0, 9); if (n === f.n) return; f.n = n; buzz(); f.pop.x = j ? 1.07 : 0.94; f.pop.to(1); logText(); }));
});
lt.append($('.laser', lt));
function foods() {
  if (LOG.some((f) => !f.p)) return;
  const W = lt.offsetWidth, H = lt.offsetHeight;
  if (!W) return;
  let d = '', k = 0;
  LOG.forEach((f) => {
    const p = f.p.x, w = mix(f.near[2] * W, f.w * W, p) * f.pop.x * (f.n ? 1 : 0.94), h = w * f.ratio, bend = Math.sin(clamp(p) * Math.PI) * 10, x = mix(f.near[0] * W, 0.265 * W, p) - bend, y = mix(f.near[1] * H, f.far * H, p), base = f.near[2] * W, foot = y + h * (f.k === 'ghee' ? 0.37 : 0.2);
    f.node.style.width = `${base}px`; f.node.style.transformOrigin = '0 0'; f.node.style.transform = `translate(${x - w / 2}px,${y - h / 2}px) scale(${w / base})`; f.node.style.opacity = f.n ? 1 : 0.3;
    f.box = [y - h / 2, h]; f.plate.style.transform = `translate(${x}px,${foot}px)`; f.plate.style.opacity = clamp(p * 1.7 - 0.5);
    f.call.style.transform = `translate(${0.545 * W}px,${foot - 58}px)`; k = Math.max(k, p);
    d += `<path d="M${x + 70} ${foot + 3}H${0.545 * W - 9}V${foot - 48}"/><circle cx="${x + 70}" cy="${foot + 3}" r="2.2"/>`;
  });
  const L = $('.leads', lt); L.innerHTML = d; L.style.opacity = clamp(k * 2.4 - 1.4);
}
function logText() {
  const t = sum(LOG.map((f) => { const e = f.n ? f.make(f.n) : { kcal: 0, p: 0, c: 0, f: 0, na: 0 }; $('.less', f.call).textContent = `${fmt(e.kcal)} kcal`; $('.stepper > span', f.call).textContent = f.n; f.call.lastChild.setAttribute('aria-label', s(f.n, f.one, f.many)); return e; }));
  roll($('#ltot'), t.kcal);
  const left = plan().kcal - eaten(6).kcal - t.kcal; $('#lleft').innerHTML = left >= 0 ? `${fmt(left)} kcal<br>left after this` : `${fmt(-left)} kcal<br>over your target`;
}
let lT = [], scan = null;
const cold = (y) => LOG.forEach((f) => { f.cold.style.clipPath = y === null ? 'inset(0)' : `inset(${clamp(((y - f.box[0]) / f.box[1]) * 100, 0, 100)}% 0 0 0)`; });
function logAt(st) {
  lT.forEach(clearTimeout); lT = []; scan?.(); scan = null;
  logS.dataset.st = st; lt.classList.toggle('apart', st === 'apart'); $('#lagain').hidden = st !== 'apart';
  $('#composer').inert = st !== 'idle'; $('#done').inert = st !== 'apart'; LOG.forEach((f) => (f.call.inert = st !== 'apart'));
  $('#ltitle').innerHTML = { idle: 'What did you <em>eat?</em>', reading: 'Reading your <em>plate</em>', apart: 'On your <em>plate</em>' }[st];
}
const orbit = (fast) => { const b = pos(lt), cx = b.x + b.w * 0.5, cy = b.y + b.h * 0.52; return [(u, t) => { const a = u * TAU * (fast ? 1.6 : 0.8) + t * (fast ? 4.4 : 0.3) - 1, x = b.w * (fast ? 0.44 - u * 0.05 : 0.45) * Math.cos(a), y = b.w * 0.2 * Math.sin(a); return [cx + x, cy + y - x * 0.1, Math.sin(a) > 0 ? 1 : -1, u * 0.95]; }, { ms: fast ? 600 : 1100, live: true }]; };
enter.log = () => {
  logAt('idle'); field.to('log'); LOG.forEach((f) => { f.n = f.start; f.p.set(0); f.pop.set(1); }); foods(); cold(null); thread.to(...orbit(false));
};
$('#composer').addEventListener('submit', (e) => { e.preventDefault(); read(); });
$('#snap').addEventListener('click', () => { buzz(); read(); });
$('#lagain').addEventListener('click', () => { enter.log(); $('#say').focus({ preventScroll: true }); });
function read() {
  if (logS.dataset.st !== 'idle') return;
  buzz(8); document.activeElement?.blur?.(); logAt('reading'); field.to('reading'); thread.to(...orbit(true));
  const laser = $('.laser'), H = lt.offsetHeight, line = (t, ms) => lT.push(setTimeout(() => { $('#busyt').innerHTML = `<span class="w">${t}</span>`; }, ms));
  line('Reading your words…', 0); line('Finding each food…', 900); line('Adding it up…', 1850);
  let t = 0;
  // The line of light goes down once, and what it has passed has its colour back.
  scan = tick((dt) => { t += dt; const q = clamp((t - 0.25) / 1.9), y = mix(-10, H * 0.98, q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2); laser.style.opacity = clamp(q * 12) * clamp((1 - q) * 10); laser.style.transform = `translateY(${y}px)`; cold(y); if (q >= 1) { laser.style.opacity = 0; return false; } });
  lT.push(setTimeout(() => {
    cold(1e5); logAt('apart'); buzz(12); field.to('log'); $('#ltot').dataset.v = ''; roll($('#ltot'), 0); logText();
    [2, 0, 1].forEach((i, j) => lT.push(setTimeout(() => LOG[i].p.to(1), calm.matches ? 0 : j * 90)));
    // The thread becomes the rod the plates stand on.
    const b = pos(lt); thread.to((u) => [b.x + b.w * 0.265, mix(b.y + b.h * 0.02, b.y + b.h * 0.97, u), -1, Math.sin(u * Math.PI) * 0.75], { ms: 800, swing: 30 });
  }, calm.matches ? 60 : 2450));
}
$('#ladd').addEventListener('click', (e) => { DAYS[6][3] = [...DAYS[6][3], ...LOG.filter((f) => f.n).map((f) => f.make(f.n))]; arrive('dal-makhani', e.currentTarget); });

// ---------- the + menu: the orb opens into a plate of glass ----------
const sheet = $('#plate'), orb = $('#orb');
function size(k) { const p = $(`.pin[data-p="${k}"]`), w = phone.offsetWidth - 28; $$('.pin').forEach((x) => { x.classList.toggle('now', x === p); x.inert = x !== p; x.style.width = `${w}px`; x.style.left = '50%'; x.style.marginLeft = `${-w / 2}px`; }); const h = Math.min(p.offsetHeight, phone.offsetHeight - 40); sheet.style.width = `${w}px`; sheet.style.height = `${h}px`; draw('plate', w, h); }
function plate(on, quiet) {
  if (on === sheet.classList.contains('on')) return;
  sheet.classList.toggle('on', on); $('#veil').classList.toggle('on', on); $('#nav').classList.toggle('away', on || !TABS.includes(now)); orb.setAttribute('aria-expanded', on); orb.setAttribute('aria-label', on ? 'Close' : 'Add'); sheet.inert = !on; $('#screens').inert = on;
  if (on) { size('menu'); water(); field.to('plus'); } else { sheet.style.width = ''; sheet.style.height = ''; field.to(now); if (!quiet) draw('orb'); if (!quiet && location.hash === '#plus') go(now); }
}
orb.addEventListener('click', () => { buzz(8); plate(!sheet.classList.contains('on')); });
$('#veil').addEventListener('click', () => plate(false));
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (dish.classList.contains('on')) closeDish(); else if (sheet.classList.contains('on')) { plate(false); orb.focus(); } });
function water() { $('#water .wat').style.transform = `translateY(${100 - (me.water / 10) * 100}%)`; $('#watert').textContent = `${fmt(me.water * 250)} of 2,500 ml`; $('#weight').textContent = `${kgs(Math.round(me.kg * 2) / 2)} kg`; }
$('#water').addEventListener('click', () => { me.water = me.water >= 10 ? 0 : me.water + 1; buzz(me.water === 10 ? 14 : 6); water(); });
const wd = addDial($('#weighdial'), 'd-weigh', 'Weight', 'kg', null, { value: 105, ...KG, size: 1 }); wd.n.classList.add('set');
$('#weigh').addEventListener('click', () => { buzz(); size('weight'); wd.size(); wd.set(me.kg); });
$('#weighsave').addEventListener('click', () => { me.kg = wd.value; plate(false); toast(`Weight saved, ${kgs(me.kg)} kg`); buzz(12); paintDay(); });
sheet.inert = true;

// ---------- around the phone ----------
const LIGHT = [['Off', 0, 0], ['Soft', 0.8, 0.85], ['Full', 1.25, 1]];
let light = 1;
const setLight = (i) => { light = i; field.light(LIGHT[i][1]); thread.level = LIGHT[i][2]; thread.draw(); $$('#lights button').forEach((b, j) => b.setAttribute('aria-pressed', i === j)); $('#lightm').textContent = `Light: ${LIGHT[i][0].toLowerCase()}`; };
$$('#lights button').forEach((b, i) => b.addEventListener('click', () => setLight(i)));
$('#lightm').addEventListener('click', () => setLight((light + 1) % 3));
$('#replay').addEventListener('click', () => { const k = location.hash.slice(1) || 'welcome', at = now; if (k === 'plus') { plate(false, true); return void setTimeout(() => plate(true), 420); } $(`#s-${at}`).classList.remove('on'); leave[at]?.(); now = ''; first = true; seen.clear(); setTimeout(() => show(at), 220); });
let sized = 0;
new ResizeObserver(() => { const w = phone.offsetWidth * 1e4 + phone.offsetHeight; if (w === sized) return; const again = sized; sized = w; field.size(); thread.size(); if (!again || !now) return; fit(); table.set(table.goal); foods(); trailDraw(); wayDraw(); if (sheet.classList.contains('on')) size($('.pin.now').dataset.p); else if (TABS.includes(now)) { draw('orb'); dropTo(TABS.indexOf(now), true); } else if (now === 'welcome') draw('welcome'); else if (['about', 'habits', 'goal'].includes(now)) draw('steps', ['about', 'habits', 'goal'].indexOf(now) + 1); }).observe(phone);
$$('.steps').forEach((n) => n.addEventListener('scroll', () => { if (n.classList.contains('on')) draw('steps', ['about', 'habits', 'goal'].indexOf(now) + 1); }, { passive: true }));
setLight(1);
const start = () => show(location.hash.slice(1) || 'welcome');
(document.fonts?.ready ?? Promise.resolve()).then(start, start);
