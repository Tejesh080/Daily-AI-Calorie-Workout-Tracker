import { APP_NAME } from '../brand';
import { S, type Head, act, drawn, forms, go, partOf, renderHead, save, tab, view } from '../app';
import { statusLine, stillComing, syncStatus, wentElsewhere } from '../sync/hook';
import { opened } from '../opening';
import { MOVES, SLOTS, defaultState } from '../state';
import { MAX_KG, MIN_KG, KG_BOX, kgIssue } from '../trend';
import { type Diet, type Profile, type Sex, type Targets, ACTIVITY, DIETS, PACES, calcTargets, calculatedTargets, slowAtFloor, val } from '../nutrients';
import { type PlanMeal, planFor, scalePlanDay } from '../data/plan';
import { cmFromBoxes, heightUnit } from '../height';
import { planForMove } from '../logic';
import { splitName } from '../menu';
import { coverUrl } from '../kinds';
import { reduced, rollDigits, settle } from '../motion';
import { comeFrom, putDown, settleIn } from '../effects';
import { haptic } from '../native';
import { refuse, unsay, waiting } from '../feedback';
import { letCrashReports } from '../crash';
import { $, addDays, backSvg, clamp, esc, fmt, nice, num, sum, today, withUnits } from '../util';
import { picUrl, smallUrl } from './dishpic';
import { switchRow } from './remind';
import { seg } from './statblock';
import { lcdOf, scaleOf, tube } from './things';
import { numEms } from './todaybits';
import { onTurn, turnRow } from './wheel';
import { MOVE_LABEL, REPORTS, bodyIssue, dayChips, daysTitle, fromFeet, goalIssue, inAccount, lowestGoal, noGoal, nothingPicked, pickBackup, picked, readProfile, trainDays, trains, whose } from './settings';

// The way in: the start page, eight questions with one thing on each, and the daily target they come to (Molten Sun, 31 December 2026; the owner on the
// glass that is laid on an answer: "super cool and nice", and on a summary with a spectrum of colours: "cringe"). It is drawn once: the answers live in the page,
// and a step comes and goes without a redraw. The choices themselves are the ones of Settings (src/views/settings.ts).

const ASKED = ['', 'Are you male or female?', 'How old are you?', 'How tall are you?', 'What do you weigh now?', 'What would you like to weigh?', 'What is your normal week?', 'What do you eat?', 'How do you like to move?', 'Your daily target'];
/** The last question, and the page with the target after it. */
const LAST = 8, TARGET = 9; // prettier-ignore
let step = 1;
/** Off until the person turns it on: error reports are asked once, beside the target. */
let crash = false;
partOf.welcome = () => String(step);

/** The header of a step: the question itself, and its place among the questions. Before the first one lies only the way in, so nothing leads back from it. */
export const welcomeHead = (n: number): Head =>
  !n
    ? { title: APP_NAME }
    : { title: ASKED[n], sub: n > LAST ? '' : `${n} of ${LAST}`, lead: true, extra: n > 1 ? `<button type="button" class="x back" data-act="wstep" data-k="${n - 1}">${backSvg}<span class="sr">Back</span></button>` : '' };

// ---------- the start page ----------
/** What the start page is waiting for, or why nobody is signed in: it stays there, where a message would be gone in a moment. */
export const hello = { wait: '', why: '' };
const G =
  '<svg class="glogo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>';
/** The way in: an account with Google, and nothing else. */
const helloBox = () =>
  `<div class="stack12 wzhello">${
    hello.wait
      ? `<div role="status">${waiting(hello.wait)}</div>`
      : `${hello.why ? `<p class="warn" role="alert">${esc(hello.why)}</p>` : ''}<button type="button" class="btn wide gbtn" data-act="signin">${G}Continue with Google</button>
   <p class="note">Your account keeps a copy of what you write down, and turns on AI logging.</p>`
  }</div>`;
/** Says on the start page what is going on; the rest of the welcome stays as it is. False when it is not on show. */
export function sayHello(wait: string, why = ''): boolean {
  Object.assign(hello, { wait, why });
  const el = tab === 'welcome' && step === 0 ? $('.wzhello') : null;
  if (el) el.outerHTML = helloBox();
  return !!el;
}
/**
 * Under the first question. Signed in there, it says who that is and how far the account's data has come, and lets
 * the person take the other of two Google accounts.
 */
const wzBack = () =>
  !inAccount()
    ? '<div class="note wzback" hidden></div>'
    : `<div class="note wzback">${wentElsewhere.yes ? '<b>Everything was deleted on another phone with this account, so it is gone here too.</b>' : ''}<span>Signed in${whose() && ` as <b>${whose()}</b>`}</span><span id="syncst">${statusLine(syncStatus())}</span><button type="button" class="link" data-act="wzout">Sign out</button></div>`;
/** The welcome itself is drawn once, so this line is drawn again by itself. */
export function drawBack() {
  const el = document.querySelector('.wzback');
  if (el) el.outerHTML = wzBack();
}

/** A bowl of dal, a roti and a cup of chai, with the calories the app has for them (tests/welcome.test.ts looks them up). */
export const TABLE = [['khatti-dal', 'Dal', 126], ['roti', 'Roti', 73], ['chai', 'Chai', 55]] as const; // prettier-ignore
const LAID = sum(TABLE, (x) => x[2]);
const table = () => `<p class="hnum num askcal"><span class="big" style="--w:${numEms(String(LAID))}">${LAID}</span><small>calories</small></p>
  <div class="wtable">${TABLE.map(([pic, name, kcal]) => `<span class="${pic}"><img src="${esc(smallUrl(pic))}" alt="" draggable="false"><i>${name} <b>${kcal}</b></i></span>`).join('')}</div>`;
/** The three are laid on the table one after the other, and the calories go up with each. */
function lay() {
  const all = [...document.querySelectorAll<HTMLElement>('.wtable>span')],
    big = $('.askcal .big');
  if (!big || reduced() || !all.length || typeof all[0].animate !== 'function') return;
  let so = 0;
  big.textContent = '0';
  all.forEach((el, i) => {
    const wait = i * 230;
    el.animate([{ opacity: 0, transform: 'translateY(-26px) scale(1.12)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: wait, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' });
    setTimeout(() => (big.textContent = String((so += TABLE[i][2]))), wait + 150);
  });
}

// ---------- the questions ----------
const POSES = import.meta.glob<string>('../welcome/*.webp', { eager: true, query: '?url', import: 'default' });
type Pose = 'stand' | 'sit' | 'walk' | 'squat' | 'run';
const pose = (p: Pose, who: Sex = picked().sex ?? 'm') => `src="${esc(POSES[`../welcome/${who}-${p}.webp`] ?? '')}" alt="" draggable="false"`;
/** What a normal week looks like, in the order of ACTIVITY. */
const WEEK: [name: string, more: string, look: Pose][] = [
  ['Mostly sitting', 'little exercise', 'sit'],
  ['On your feet', 'or 1 or 2 workouts a week', 'walk'],
  ['3 to 5 workouts', 'a week', 'squat'],
  ['6 or 7 hard workouts', 'a week', 'run'],
];
const EATEN: Record<Diet, string> = { veg: 'Palak paneer', egg: 'Egg curry', nonveg: 'Tandoori chicken', jain: 'Khaman dhokla' };
const MOVED = { walk: 'w-walk', home: 'w-lunge', gym: 'w-squat' };

/** A button that is a choice. Nothing is chosen beforehand: a default would quietly set the target. */
const pick = (what: string, k: string | number, inside: string) => `<button type="button" data-act="${what}" data-k="${k}" aria-pressed="false">${inside}</button>`;
/** A number to type or to turn: as wide as what is in it, on glass where it is the answer. */
const box = (attrs: string, v: string, unit = '') => `<label class="sbox" style="--w:${numEms(v || '0')}"><input ${attrs} value="${v}" autocomplete="off">${unit && `<span>${unit}</span>`}</label>`;
const near = (by: number) => `<i data-by="${by}" aria-hidden="true"></i>`;

/** Where the wheels start. The numbers are the person's own as soon as one is typed or turned. */
const FROM: Record<Sex, { height: number; start: number }> = { m: { height: 170, start: 80 }, f: { height: 157, start: 68 } };
/** The boxes somebody has typed in or turned: only the others are still ours to fill. */
const own = new Set<string>();

/** Everything between the header and the button of a step. */
const inside: Record<number, () => string> = {
  0: () => `${table()}<h2 class="wzt">See the calories in your dal, roti and chai.</h2><p class="kc">It’s free, and once you’re in it works without internet.</p>${helloBox()}`,
  1: () => `<p class="kc">Your calorie target depends on it</p><div class="askt" role="group" aria-label="Sex">${(['m', 'f'] as const).map((s) => pick('psex', s, `<img ${pose('stand', s)}><b>${s === 'm' ? 'Male' : 'Female'}</b>`)).join('')}</div>`,
  2: () => `<div class="askn"><div class="asky">${near(-2)}${near(-1)}<span class="askg">${box('name="age" type="number" inputmode="numeric" min="18" max="100" required aria-label="Age in years"', '30')}</span>${near(1)}${near(2)}</div><p>years</p></div>${turnRow('welcome:age', 'Younger', 'Older')}`,
  3: () => {
    const ftin = heightUnit(S?.prefs) === 'ftin';
    return `<div class="hgt askh">${seg('hunit', [['cm', 'cm'], ['ftin', 'ft + in']], ftin ? 'ftin' : 'cm', 'Unit of your height').replace('class="seg', 'class="seg hseg')}
    <div class="askw"><i class="askl"></i><img class="askm" ${pose('stand')}><div class="askg"><div class="hcm"${ftin ? ' hidden' : ''}>${box(`name="height" type="number" inputmode="decimal" step="any"${ftin ? '' : ' min="120" max="230" required'} aria-label="Height in cm"`, '170', 'cm')}</div>
    <div class="hfi"${ftin ? '' : ' hidden'}>${box(`id="hft" type="number" inputmode="decimal" step="any" min="4" max="7" ${ftin ? 'required' : 'disabled'} aria-label="Height, feet"`, '5', 'ft')}${box(`id="hin" type="number" inputmode="decimal" step="any" min="0" max="11.9"${ftin ? '' : ' disabled'} aria-label="Height, inches"`, '7', 'in')}</div><p class="asku"></p></div></div></div>${turnRow('welcome:height', 'Shorter', 'Taller')}`;
  },
  4: () => `<div class="wscale">${scaleOf(80)}</div><div class="wnum">${box(`name="start" ${KG_BOX} required aria-label="Current weight in kg"`, '80', 'kg')}</div>${turnRow('welcome:start', 'Less weight', 'More weight')}`,
  5: () => `<div class="wscale">${scaleOf(72)}</div><div class="wnum">${box(`name="goal" ${KG_BOX} required aria-label="Goal weight in kg"`, '72', 'kg')}<p id="wlose" aria-live="polite"></p></div>${turnRow('welcome:goal', 'Less weight', 'More weight')}`,
  6: () => `<img class="askm asks" ${pose('stand')}><input type="hidden" name="activity" value=""><div class="askr" role="group" aria-label="Your normal week">${WEEK.map(([name, more], i) => pick('pactivity', ACTIVITY[i].v, `<span><b>${name}</b><small>${more}</small></span>`)).join('')}</div>`,
  7: () => `<div class="askt four" role="group" aria-label="What you eat">${DIETS.map((d) => pick('pdiet', d.v, `<img src="${esc(picUrl(EATEN[d.v]) ?? '')}" alt="" draggable="false"><b>${d.label}</b>`)).join('')}</div>`,
  8: () => `<div class="askc" role="group" aria-label="How you like to move">${MOVES.map((m) => pick('pmove', m, `<img data-w="${m}" src="${esc(coverUrl(MOVED[m], picked().sex ?? 'm'))}" alt="" draggable="false"><b>${MOVE_LABEL[m]}</b>`)).join('')}</div>
   <div id="wdays" hidden><h2>${daysTitle(null)}</h2><p class="note">Pick the days you can train.</p>${dayChips(trainDays)}</div>`,
  9: () => `<div id="tprev"></div><small class="wpl" id="pacel">Weight to lose each week</small><input type="hidden" name="pace" value="0.5">
   <div class="seg" id="pacegrp" role="group" aria-labelledby="pacel" aria-describedby="wwhen">${PACES.map((x) => `<button type="button" data-act="ppace" data-k="${x}" aria-pressed="${x === 0.5}">${x} kg</button>`).join('')}</div>
   <p class="note" id="wwhen" aria-live="polite"></p>
   <div class="srows">${switchRow('wcrash', crash, ...REPORTS, ' type="button"')}</div>
   <p class="note">General fitness guidance, not medical advice. If you are pregnant, have a medical condition or have had an eating disorder, talk to your doctor first.</p>`,
};

export function vWelcome() {
  nothingPicked();
  own.clear();
  crash = false;
  fed = null;
  // Google first (owner, 28 December 2026: "only one option to sign in"). Whoever is signed in already starts with the questions.
  const first = !inAccount() || !!hello.wait;
  step = first ? 0 : 1;
  // Each step takes the focus itself when it opens (`wizardStep()`), and says its name to a screen reader.
  const page = (n: number) => `<div class="ws s${n}${n === step ? ' on' : ''}" role="group" aria-label="${n ? ASKED[n] : APP_NAME}" tabindex="-1">${inside[n]()}${
    !n ? '' : `<div class="row wzn${n >= LAST ? ' wzfoot' : ''}">${n > LAST ? '<button class="btn">Start</button>' : `<button type="button" class="${chosen(n) ? 'btn' : 'ghost'}" data-act="wstep" data-k="${n + 1}">Continue</button>`}</div>`
  }${n === 1 ? `${wzBack()}<div class="row wzfile">${pickBackup('link', 'Restore a backup')}</div>` : ''}</div>`;
  return `<section class="wrap"><form data-form="welcome" class="wz" data-step="${step}" novalidate><p class="sr" id="wzc" aria-live="polite">${step ? said(step) : ''}</p>${ASKED.map((_, n) => (n || first ? page(n) : '')).join('')}</form></section>`;
}
const said = (n: number) => (n > LAST ? '' : `Question ${n} of ${LAST}`);

/** Whether a step has its answer. A number always has one. */
const chosen = (n: number, f?: HTMLFormElement) => {
  const { sex, diet, move } = picked();
  return n === 1 ? !!sex : n === 6 ? !!f?.querySelector<HTMLInputElement>('[name=activity]')?.value : n === 7 ? !!diet : n === 8 ? !!move : true;
};

// ---------- what a step shows of its answer ----------
const input = (f: HTMLFormElement, name: string) => f.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
const wide = (b: HTMLInputElement) => b.closest<HTMLElement>('.sbox')?.style.setProperty('--w', String(numEms(b.value || '0')));
const put = (f: HTMLFormElement, name: string, v: number | string) => void (input(f, name).value = String(v));

const inFeet = (f: HTMLFormElement) => f.querySelector<HTMLElement>('.hfi')?.hidden === false;
/** Puts a height in whole inches into its boxes, and into the box that holds the real one. */
function tall(f: HTMLFormElement, inches: number) {
  const [ft, inch] = [String(Math.floor(inches / 12)), String(inches % 12)];
  $<HTMLInputElement>('#hft', f)!.value = ft;
  $<HTMLInputElement>('#hin', f)!.value = inch;
  put(f, 'height', cmFromBoxes(ft, inch));
}
/** Draws what goes with the answer: the numbers beside it, how tall the figure stands, the display of the scale, the target. */
const show: Record<number, (f: HTMLFormElement) => void> = {
  2(f) {
    const n = num(input(f, 'age').value);
    f.querySelectorAll<HTMLElement>('.asky [data-by]').forEach((i) => {
      const v = n == null ? 0 : Math.round(n) + +i.dataset.by!;
      i.textContent = v >= 18 && v <= 100 ? String(v) : '';
    });
  },
  3(f) {
    const ftin = inFeet(f);
    // Our own number to start from is a whole one in feet too.
    if (ftin && !own.has('height')) tall(f, Math.round((num(input(f, 'height').value) ?? 170) / 2.54));
    const cm = clamp(num(input(f, 'height').value) ?? 170, 120, 230),
      all = Math.round(cm / 2.54),
      other = $('.asku', f);
    f.querySelector<HTMLElement>('.askw')?.style.setProperty('--k', (cm / 230).toFixed(4));
    // With the boxes empty there is no height to say in the other unit.
    if (other) other.textContent = num(input(f, 'height').value) == null ? '' : ftin ? `${Math.round(cm)} cm` : `${Math.floor(all / 12)} ft ${all % 12} in`;
  },
  4: (f) => scale(f, 'start'),
  5(f) {
    scale(f, 'goal');
    const goal = num(input(f, 'goal').value),
      none = noGoal(new FormData(f)), // said at once: the box stays empty then, and nothing else would say why
      less = goal == null || kgIssue(goal) || none ? 0 : (num(input(f, 'start').value) ?? 0) - goal, // an empty box is no 80 kg to lose
      line = $('#wlose', f);
    if (line) line.textContent = none ? withUnits(none) : less > 0 ? `${+less.toFixed(1)} kg to lose` : '';
  },
  6(f) {
    const i = ACTIVITY.findIndex((a) => String(a.v) === input(f, 'activity').value);
    stand(f.querySelector<HTMLImageElement>('.asks'), WEEK[i]?.[2] ?? 'stand');
  },
  9: showTarget,
};
function scale(f: HTMLFormElement, name: string) {
  const lcd = input(f, name).closest('.ws')?.querySelector('.lcd');
  const kg = num(input(f, name).value);
  if (lcd) lcd.innerHTML = kg == null ? '' : lcdOf(clamp(kg, 0, 999.9)); // an empty box weighs nothing, not 0.0 kg
}
/** The figure takes another pose. */
function stand(img: HTMLImageElement | null, p: Pose) {
  const src = POSES[`../welcome/${picked().sex ?? 'm'}-${p}.webp`];
  if (!img || !src || img.getAttribute('src') === src) return;
  img.setAttribute('src', src);
  settleIn(img);
}
/** Told by the form about every answer, typed, turned or tapped (src/views/settings.ts). `at`: the box it came from. */
export function answered(f: HTMLFormElement, at?: HTMLElement) {
  const b = at as HTMLInputElement | undefined,
    name = b?.name || (b?.id === 'hft' || b?.id === 'hin' ? 'height' : '');
  if (name) own.add(name);
  if (b?.id === 'hft') fromFeet(f, b); // "5.3" there is 5 ft 3, as in Settings
  show[step]?.(f);
  f.querySelectorAll<HTMLInputElement>('.ws.on .sbox input').forEach(wide);
  ready(f);
}
/** The button of a step is quiet until there is an answer. A tap then says what is missing. */
function ready(f: HTMLFormElement) {
  const b = f.querySelector<HTMLElement>('.ws.on .wzn [data-act=wstep]');
  if (b) b.className = chosen(step, f) ? 'btn' : 'ghost';
}
/** What a step starts with, as long as the person has not said otherwise: a height and a weight for the sex, and a goal a tenth lighter that is still healthy. */
function begin(f: HTMLFormElement, n: number) {
  const { sex } = picked(),
    from = FROM[sex ?? 'm'];
  if (n === 3 && !own.has('height')) put(f, 'height', from.height);
  if (n === 4 && !own.has('start')) put(f, 'start', from.start);
  if (n === 5) {
    const kg = num(input(f, 'start').value) ?? from.start,
      cm = num(input(f, 'height').value) ?? from.height,
      low = lowestGoal(cm);
    // Never a weight to lose where none is healthy: the box stays empty.
    if (!own.has('goal') || (num(input(f, 'goal').value) ?? kg) >= kg) put(f, 'goal', low >= kg ? '' : Math.max(low, Math.min(Math.ceil(kg) - 1, Math.max(Math.ceil(18.5 * (cm / 100) ** 2), Math.round(kg * 0.9)))));
  }
  if (n === 1 || n === 3) f.querySelectorAll<HTMLImageElement>('.askh .askm').forEach((i) => i.setAttribute('src', POSES[`../welcome/${sex ?? 'm'}-stand.webp`] ?? ''));
  if (n === 8) f.querySelectorAll<HTMLImageElement>('.askc img').forEach((i) => i.setAttribute('src', coverUrl(MOVED[i.dataset.w as keyof typeof MOVED], sex ?? 'm')));
}

/** The wheel and its two buttons: a year, a centimetre or an inch, half a kilo. */
onTurn('welcome', (k, dir) => {
  const f = $<HTMLFormElement>('form[data-form="welcome"]');
  if (!f) return false;
  const inches = k === 'height' && inFeet(f),
    b = inches ? $<HTMLInputElement>('#hin', f)! : input(f, k),
    by = k === 'start' || k === 'goal' ? 0.5 : 1,
    start = num(input(f, 'start').value) ?? MAX_KG,
    [low, high] = inches ? [48, 90] : k === 'age' ? [18, 100] : k === 'height' ? [120, 230] : [MIN_KG, k === 'goal' ? Math.ceil(start / by) * by - by : MAX_KG],
    was = inches ? (num($<HTMLInputElement>('#hft', f)!.value) ?? 0) * 12 + (num(b.value) ?? 0) : (num(b.value) ?? low),
    empty = k === 'goal' && num(b.value) == null, // no number to go on from: either way it starts just under the weight of now
    now = empty ? high : clamp(dir > 0 ? Math.floor(was / by) * by + by : Math.ceil(was / by) * by - by, low, high);
  if (!empty && (now === was || (dir > 0 ? now < was : now > was))) return false;
  unsay(); // what was wrong with the number is being put right, also where the wheel turns the other box (inches)
  if (inches) tall(f, now);
  else b.value = String(now);
  b.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
});

// ---------- the daily target ----------
/** Four of the app's own dishes that make up one day: the first day of the plans, sized for this target, that comes nearest to it and has a picture of each. */
let fed: { diet: Diet; day: PlanMeal[] } | null = null;
export function dayOf(diet: Diet, kcal: number): PlanMeal[] {
  const off = (d: PlanMeal[]) => Math.abs(sum(d, (m) => Math.round(val(m.v, 'kcal'))) - kcal);
  const mine = fed?.diet === diet ? scalePlanDay(fed.day, kcal) : null;
  if (mine && off(mine) <= kcal * 0.015) return mine;
  let best: PlanMeal[] | null = null;
  for (const raw of planFor(diet)) {
    if (new Set(raw.map((m) => picUrl(splitName(m.name)[0]))).size < SLOTS.length || raw.some((m) => !picUrl(splitName(m.name)[0]))) continue;
    const day = scalePlanDay(raw, kcal);
    if (!best || off(day) < off(best)) [best, fed] = [day, { diet, day: raw }];
  }
  return best ?? [];
}
const PARTS = [['protein', 'Protein', 'pro', 'dal, curd, paneer', 0.3 / 4], ['carbs', 'Carbs', 'carb', 'roti, rice, sugar', 0.6 / 4], ['fat', 'Fat', 'fat', 'ghee, oil, nuts', 0.35 / 9]] as const; // prettier-ignore
/** The target, a day of food that comes to it, and what it is made of, with the foods it is in for somebody who never counted either. */
export function targetPage(t: Pick<Targets, 'kcal' | 'protein' | 'carbs' | 'fat'>, diet: Diet): string {
  const day = dayOf(diet, t.kcal),
    kcal = (m: PlanMeal) => Math.round(val(m.v, 'kcal'));
  return `<p class="hnum num askcal"><span class="big" style="--w:${numEms(fmt(t.kcal))}" aria-hidden="true">${rollDigits('wk', fmt(t.kcal))}</span><span class="sr">${fmt(t.kcal)}</span><small>calories a day</small></p>
  ${day.length ? `<p class="wpl">A day could be</p><div class="wday" role="img" aria-label="${esc(day.map((m) => `${m.name}, ${kcal(m)} calories`).join('; '))}">${day.map((m) => `<span><img src="${esc(picUrl(splitName(m.name)[0]) ?? '')}" width="240" height="240" alt="" draggable="false"><b>${kcal(m)}</b></span>`).join('')}</div>` : ''}
  <div class="wparts">${PARTS.map(([k, name, c, from, most]) => `<div>${tube(`wp${c}`, clamp(t[k] / (t.kcal * most), 0.1, 0.94), c)}<span>${name}</span><b>${t[k]}&nbsp;<small>g</small></b><small>${from}</small></div>`).join('')}</div>`;
}
/** What the target comes to, by the pace that is left at the lowest target: never a promise, and honest where it is slow. */
export function targetWhen(p: Profile, day = today()): string {
  const t = calcTargets(p, trains()),
    slow = slowAtFloor(p, t.kcal),
    uses = `Your body uses about ${fmt(t.tdee)} calories a day.`,
    on = addDays(day, Math.round(((p.startKg - p.goalKg) / (slow || p.pace)) * 7)),
    around = on <= addDays(day, 730) ? ` At this pace you’re at ${+p.goalKg.toFixed(1)} kg around ${nice(on, on.slice(0, 4) !== day.slice(0, 4))}.` : '';
  return withUnits(
    slow == null
      ? `${uses}${around}${p.pace >= 1 ? ' 1 kg a week is hard to keep up.' : ''}`
      : slow
        ? `${fmt(t.kcal)} calories is the lowest Cals and Reps suggests, so expect about ${slow} kg a week. More steps or a more active routine will speed that up.`
        : `At ${fmt(t.kcal)} calories your weight may barely move. Walking more is the way to speed it up.`,
  );
}
function showTarget(f: HTMLFormElement) {
  const p = readProfile(f),
    el = $('#tprev', f);
  if (typeof p === 'string' || !el) return;
  const t = calcTargets(p, trains()),
    shown = [...el.querySelectorAll<HTMLImageElement>('.wday img')].map((i) => i.getAttribute('src'));
  el.innerHTML = targetPage(t, picked().diet ?? 'veg');
  settle(el);
  el.querySelectorAll<HTMLImageElement>('.wday img').forEach((i, n) => i.getAttribute('src') !== shown[n] && putDown(i));
  const when = $('#wwhen', f);
  if (when) when.innerHTML = targetWhen(p);
}

// ---------- from one to the next ----------
/** Moves the welcome to another step without re-rendering, so typed values stay. */
export function wizardStep(f: HTMLFormElement, n: number) {
  const back = n < step;
  f.dataset.step = String(n);
  step = n;
  begin(f, n);
  f.querySelectorAll('.ws').forEach((x) => x.classList.toggle('on', x.classList.contains(`s${n}`)));
  renderHead();
  answered(f);
  // The room of this question, and its wheel, which has a size only now.
  drawn.forEach((d) => d());
  const c = $('#wzc'),
    on = f.querySelector<HTMLElement>('.ws.on');
  if (c) c.textContent = n ? said(n) : '';
  window.scrollTo(0, 0);
  if (on && !reduced()) comeFrom([$('#ttitle')!, ...on.children].filter(Boolean), back ? -1 : 1);
  // The step itself takes the focus: on its first button it drew a ring that looked like a choice already made ("Veg").
  on?.focus({ preventScroll: true });
}

/** What is still missing or wrong in a step, and the box or the choices it is about. */
function missing(f: HTMLFormElement, n: number): [why: string, at: string] | null {
  const d = new FormData(f),
    { diet, move } = picked(),
    s = `.s${n}`;
  const why =
    n === 5 ? goalIssue(d, 'current')
    : n < 5 ? bodyIssue(d, 'current', n)
    : n === 6 && !d.get('activity') ? 'Choose your normal week, from mostly sitting to hard workouts'
    : n === 7 && !diet ? 'Choose what you eat: veg, veg and egg, non-veg or Jain'
    : n === 8 && !move ? 'Choose how you like to move: walking, home workouts or gym'
    : ''; // prettier-ignore
  return why ? [why, [2, 3, 4, 5].includes(n) ? `${s} [required]` : `${s} [role=group]`] : null;
}
/** Goes to a step of the welcome. Forward only once what this step asks for is there; back always. */
function toStep(f: HTMLFormElement, to: number) {
  for (let n = step; n && n < to; n++) {
    const no = missing(f, n);
    if (!no) continue;
    if (n !== step) wizardStep(f, n);
    return refuse(no[0], f.querySelector<HTMLElement>(no[1]));
  }
  wizardStep(f, clamp(to, 0, TARGET));
}
/** Which step of the welcome is showing. */
export const welcomeStep = () => step;
/** The phone's back button at the welcome does what its own Back button does. */
export function welcomeBack() {
  const f = $<HTMLFormElement>('form[data-form="welcome"]');
  if (f && canGoBack()) toStep(f, step - 1);
}
/** Whether there is a step before this one. Before the first question lies only the way in, and that is behind the person. */
export const canGoBack = () => step > 1;

view('welcome', vWelcome, () => {
  const f = $<HTMLFormElement>('form[data-form="welcome"]');
  if (f && step) answered(f);
  if (!step) opened(lay);
}, () => welcomeHead(step));

/** What goes into the saved state when the welcome is done. */
export function applyWelcome(p: Profile, diet: Diet, reports: boolean) {
  const { move } = picked();
  // Answered while the account is still on its way: what has come of it stays, or it would go up over the account's own.
  const some = stillComing(),
    chose = some && !!S.prefs.move,
    aims = some && JSON.stringify(S.targets) !== JSON.stringify(defaultState().targets),
    plan = some && !!S.prog;
  S.profile = { ...p, diet };
  S.prefs = { ...S.prefs, crash: reports, ...(!chose && { gymDays: trainDays.slice(), ...(move ? { move } : {}) }) };
  if (!aims) S.targets = calculatedTargets(p, trains());
  if (move && !chose && !plan) planForMove(move);
  S.weights[today()] ??= p.startKg;
}

act({
  wstep(k) {
    const f = $<HTMLFormElement>('form[data-form="welcome"]');
    if (f) toStep(f, +k);
  },
  wcrash(_k, el) {
    crash = !crash;
    el.setAttribute('aria-pressed', String(crash));
    haptic('tap');
  },
});
forms({
  // Go on the keyboard is the same as Continue.
  welcome(f) {
    if (step <= LAST) return step ? toStep(f, step + 1) : undefined;
    const p = readProfile(f),
      { diet } = picked();
    if (typeof p === 'string') return refuse(p);
    if (!diet) return toStep(f, TARGET);
    applyWelcome(p, diet, crash);
    letCrashReports(crash);
    save();
    haptic('success');
    wentElsewhere.yes = false;
    go('today');
  },
});
