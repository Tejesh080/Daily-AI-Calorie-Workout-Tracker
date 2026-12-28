// The onboarding of Cals and Reps as a prototype. The parts are in components/, each on its own; this file puts them
// together, with the app's own formula for the target.
import './components/aurora-stream.js';
import './components/glass-panel.js';
import './components/odometer.js';
import './components/tick-dial.js';
import './components/pill-track.js';
import './components/precision-gauge.js';
import { Spring, buzz, still } from './components/motion.js';

const $ = (q, n = document) => n.querySelector(q), $$ = (q, n = document) => [...n.querySelectorAll(q)];
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const phone = $('#phone'), sky = $('#sky');

// ---------- the person, and the target (the same sums as src/nutrients.ts) ----------
const me = { male: true, age: 30, cm: 173, kg: 105, goal: 90, pace: 0.5, act: 1.55, move: 'gym', days: new Set([0, 2, 4]) };
const PACES = [0.25, 0.5, 0.75, 1];
const ACT = [[1.2, 'None', 'Mostly sitting. '], [1.375, '1 or 2', 'Or on your feet all day. '], [1.55, '3 to 5', ''], [1.725, '6 or 7', 'Hard ones. ']];
function plan(move = me.move) {
  const burn = (10 * me.kg + 6.25 * me.cm - 5 * me.age + (me.male ? 5 : -161)) * me.act, pace = me.goal < me.kg ? me.pace : 0;
  const kcal = Math.max(me.male ? 1500 : 1200, Math.round((burn - (pace * 7700) / 7) / 10) * 10);
  const p = Math.round(Math.max(me.male ? 54 : 46, Math.min((move === 'walk' ? 1.2 : 1.6) * Math.min(me.goal, me.kg), (0.3 * kcal) / 4))), f = Math.round((kcal * 0.25) / 9);
  return { burn: Math.round(burn), kcal, p, f, c: Math.round((kcal - p * 4 - f * 9) / 4), loss: Math.max(0, ((burn - kcal) * 7) / 7700) };
}
/** The day in food, by the app's own numbers: a roti is 73 kcal, a katori of plain dal 123, a cup of chai 55. */
function inFood(kcal) {
  const chai = 3, left = kcal - chai * 55, dal = Math.max(1, Math.round((left * 0.415) / 123));
  return { roti: Math.max(1, Math.round((left - dal * 123) / 72.7)), dal, chai };
}

// ---------- the light: one stream, seen from another side on each screen ----------
const LIGHT = { welcome: [0.98, 0.2, 0.36, 0.52, 0], about: [1.0, 0.24, 0.34, 0.5, 0.35], goal: [0.62, 0.27, 0.34, 0.5, 0.7], target: [0.66, 0.2, 0.38, 0.52, 1.05], habits: [0.6, 0.02, 0.3, 0.44, 1.4] };
const light = (k) => sky.to(...LIGHT[k], 3.4);

// ---------- the progress line ----------
const fil = $('#fil');
const line = new Spring(0, (v) => fil.style.setProperty('--p', v.toFixed(4)), { k: 60, c: 15.5, eps: 0.0005 });
const AT = { welcome: 0, about: 1, goal: 1.5, target: 2, habits: 2.5 };

// ---------- the ring that counts the first page in and becomes the logo ----------
const mark = $('#mark'), brand = $('#brand');
const fold = new Spring(1, (v) => {
  const b = brand.getBoundingClientRect(), p = phone.getBoundingClientRect(), w = $('#window').getBoundingClientRect(), k = b.width ? p.width / phone.offsetWidth : 1;
  const x = (w.left + w.width / 2 - b.left) / k - 14, y = (w.top + w.height / 2 - b.top) / k - 14;
  const z = 1 + 5.4 * (1 - v);
  mark.style.transform = `translate(${x * (1 - v)}px,${y * (1 - v)}px) scale(${z})`; mark.style.strokeWidth = 1.5 / z;
}, { k: 90, c: 19, eps: 0.0008 });
let waits = [];
const later = (ms, f) => waits.push(setTimeout(f, still.matches ? 0 : ms));
const calm = () => { waits.forEach(clearTimeout); waits = []; };

const sum = $('#sum');
function welcome(first) {
  const box = $('#s-welcome');
  box.classList.remove('lit', 'open'); sum.fit(389); sum.set(0); sum.fit(389);
  const show = () => {
    box.classList.add('open');
    later(620, () => { box.classList.add('lit'); [261, 316, 389].forEach((n, i) => later(i * 260, () => { sum.fit(389); sum.spring.to(n); })); });
  };
  if (!first || still.matches) { fold.set(1); phone.classList.remove('intro'); show(); return; }
  phone.classList.add('intro'); mark.classList.remove('draw'); fold.set(0); void mark.getBoundingClientRect(); mark.classList.add('draw');
  later(1150, () => { fold.to(1); phone.classList.remove('intro'); show(); });
}

// ---------- going from screen to screen ----------
const ORDER = ['welcome', 'about', 'goal', 'target', 'habits'];
let now = '', seen = false;
function go(k, again = false) {
  if (!ORDER.includes(k)) k = 'welcome';
  if (k === now && !again) return;
  calm(); $('#end').classList.remove('on');
  const old = now ? $(`#s-${now}`) : null, box = $(`#s-${k}`); now = k;
  $$('.scr').forEach((x) => { x.classList.remove('on'); x.inert = x !== box; });
  old?.classList.add('off'); later(200, () => old?.classList.remove('off'));
  phone.dataset.at = k; light(k); line.to(AT[k] / 3);
  const n = k === 'welcome' ? 0 : k === 'about' ? 1 : k === 'habits' ? 3 : 2;
  $('#count').textContent = n ? `Step ${n} of 3` : ''; fil.setAttribute('aria-valuenow', n);
  $$('.list a').forEach((a) => a.toggleAttribute('aria-current', a.hash === `#${k}`));
  if (location.hash !== `#${k}`) history.pushState(null, '', `#${k}`);
  box.scrollTop = 0;
  later(old && old !== box ? 120 : 0, () => {
    box.classList.add('on');
    if (k === 'welcome') { welcome(!seen || again); seen = true; }
    if (k === 'target') reveal();
    if (k === 'goal') goalSays();
    if (k === 'habits') habitSays();
  });
}
addEventListener('popstate', () => go(location.hash.slice(1)));
addEventListener('hashchange', () => go(location.hash.slice(1)));
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { buzz(8); go(b.dataset.go); } });
$('#back').onclick = () => go(ORDER[ORDER.indexOf(now) - 1]);
$('#replay').onclick = () => go(now, true);

// ---------- step 1 ----------
const num = (t) => parseFloat(String(t).replace(',', '.'));
const whole = (min, max, unit) => ({ min, max, step: 1, major: 5, mid: 5, gap: 11, text: (v) => [v, unit], mark: String, read: num });
const kilos = { min: 35, max: 200, step: 0.5, major: 10, mid: 2, gap: 9, text: (v) => [v, 'kg'], mark: String, read: num };
const feet = { min: 48, max: 90, step: 1, major: 12, mid: 6, gap: 13, text: (v) => [`${Math.floor(v / 12)}′${v % 12}″`, ''], mark: (v) => `${v / 12}′`, read: (t) => { const m = String(t).match(/\d+(\.\d+)?/g); return m ? Number(m[0]) * 12 + Number(m[1] ?? 0) : NaN; } };
$('#sex').setup('Sex', ['Male', 'Female'], 0, (i) => { me.male = i === 0; });
$('#age').setup('Age', whole(16, 90, 'years'), me.age, (v) => { me.age = v; });
$('#kg').setup('Weight', kilos, me.kg, (v) => { me.kg = v; });
const tall = $('#cm'), centi = whole(120, 230, 'cm');
let inches = false;
tall.setup('Height', centi, me.cm, (v) => { me.cm = inches ? Math.round(v * 2.54) : v; });
$('.td-side', tall).innerHTML = '<button type="button" id="hunit">Use feet</button>';
$('#hunit').onclick = (e) => { inches = !inches; e.currentTarget.textContent = inches ? 'Use cm' : 'Use feet'; const keep = me.cm; tall.use(inches ? feet : centi, inches ? Math.round(keep / 2.54) : keep); me.cm = keep; buzz(5); };

// ---------- step 2 ----------
/** A line that changes: the new words come in as the old go. */
function put(n, text) { if (n.textContent === text) return; n.textContent = text; n.classList.remove('new'); void n.offsetWidth; n.classList.add('new'); }
function goalSays() {
  const lose = me.kg - me.goal, weeks = Math.round(lose / me.pace);
  put($('#lose'), lose <= 0 ? 'Keep the weight you have now' : `${lose} kg to lose, about ${s(weeks, 'week')}`);
  put($('#pacenote'), `About ${Math.round((me.pace * 52) / 12)} kg a month${me.pace === 0.5 ? ', a good pace' : me.pace === 1 ? ', hard to keep up' : ''}`);
  put($('#actnote'), `${ACT.find((a) => a[0] === me.act)[2]}Your body burns about ${plan().burn.toLocaleString('en-IN')} kcal a day.`);
}
$('#goalkg').setup('Goal weight', kilos, me.goal, (v) => { me.goal = v; goalSays(); });
$('#pace').setup('Weight to lose a week', PACES.map((p) => `${p} kg`), 1, (i) => { me.pace = PACES[i]; goalSays(); });
$('#act').setup('Workouts in your normal week', ACT.map((a) => a[1]), 2, (i) => { me.act = ACT[i][0]; goalSays(); });

// ---------- the daily target ----------
const gauge = $('#gauge'), unfold = $('#unfold');
function reveal() {
  const t = plan(), f = inFood(t.kcal), n = (x) => x.toLocaleString('en-IN');
  gauge.data = t; gauge.play(); says(false);
  $('#why').innerHTML = t.loss > 0.02 ? `Your body burns about <b>${n(t.burn)}</b> kcal a day. Eat <b>${n(t.kcal)}</b> and you lose about <b>${Math.round(t.loss * 100) / 100} kg</b> a week.` : `Your body burns about <b>${n(t.burn)}</b> kcal a day. Eat that much and your weight stays the same.`;
  $('#infood').textContent = 'In food, that is about';
  for (const [k, n, w] of [['#nr', f.roti, f.roti === 1 ? 'roti' : 'rotis'], ['#nd', s(f.dal, 'katori'), 'of dal'], ['#nc', s(f.chai, 'cup'), 'of chai']]) $(k).innerHTML = `${n}<br>${w}`;
}
function says(open) { unfold.setAttribute('aria-expanded', open); unfold.firstElementChild.textContent = open ? 'Close it again' : 'See what it is made of'; }
unfold.onclick = () => { buzz(8); says(gauge.toggle()); };

// ---------- step 3 ----------
const MOVES = [['walk', 'Walking'], ['home', 'Home'], ['gym', 'Gym']], DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function habitSays() {
  const walk = me.move === 'walk', n = me.days.size;
  $('#daysfold').classList.toggle('shut', walk); $('#daysfold').inert = walk; $('#s-habits').classList.toggle('walk', walk);
  $('#dayname').textContent = me.move === 'home' ? 'Workout days' : 'Gym days';
  $('#dayn').to(n); $('#dayu').textContent = n === 1 ? 'day a week' : 'days a week';
  put($('#prot'), `Your protein target is ${plan().p} g a day${walk ? '' : ', more than without workouts, to help you keep your muscle'}.`);
}
$('#diet').setup('What you eat', ['Veg', 'Veg + egg', 'Non-veg', 'Jain'], 0);
$('#move').setup('How you like to move', MOVES.map((m) => m[1]), 2, (i) => { me.move = MOVES[i][0]; habitSays(); });
$('#week').innerHTML = DAYS.map((d, i) => `<button type="button" data-d="${i}" aria-pressed="${me.days.has(i)}" aria-label="${d}"><i></i><span>${d.slice(0, 3)}</span></button>`).join('');
$('#week').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const d = Number(b.dataset.d), on = !me.days.has(d); me.days[on ? 'add' : 'delete'](d); b.setAttribute('aria-pressed', on); buzz(5); habitSays(); };
$('#crash').onclick = (e) => { const b = e.currentTarget; b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); buzz(5); };
$('#start').onclick = () => { buzz(12); line.to(1); $('#end').textContent = 'That is the whole setup. The app opens on Today from here.'; $('#end').classList.add('on'); later(4200, () => $('#end').classList.remove('on')); };

go(location.hash.slice(1) || 'welcome');
document.fonts?.ready.then(() => phone.classList.add('ready'));
