import { aiReady } from '../ai';
import { anyPhoto, deletePhotos } from '../photos';
import { remindCard, remindersOn, switchRow } from './remind';
import { SET_ICON } from './seticons';
import { coach } from '../coach';
import { coverUrl } from '../kinds';
import { S, act, adopted, arm, beforeSettings, inner, leavers, movers, putBack, replaced, renderHead, closeSheet, drawTab, flushSave, forms, go, isArmed, openSheet, partOf, render, replaceState, reportError, save, sheet, sheetClosers, sheetView, tab, toast, view, type Tab } from '../app';
import { clearPhone } from '../clear';
import { ACTIVITY, DIETS, PACES, TARGET_RANGE, calcTargets, calculatedTargets, checkCustomTargets, dietOf, kcalFloor, profileTargets, slowAtFloor, type Diet, type Profile, type Sex, type Targets } from '../nutrients';
import { MOVES, backupSummary, defaultState, isValidBackup, migrate, moveOf, workoutDays, type BackupSummary, type Move, type State } from '../state';
import { cmFromBoxes, cmToFtIn, heightUnit, splitFeet } from '../height';
import { canVibrate, haptic, iosTab, isNative, onIos, saveText, setHaptics } from '../native';
import { canReport, crashWanted, letCrashReports } from '../crash';
import { DIALS, dial } from './dial';
import { oneMore, tableHtml, tableStart } from './welcometable';
import { welcomeFx } from '../opening';
import { comeFrom, slideOn } from '../effects';
import { rollDigits, settle, tw, twAttr } from '../motion';
import { CAL_C, numEms } from './todaybits';
import { setTargets } from '../checkin';
import { saveDailyGoals, waterBox } from '../goals';
import { WATER_GOAL_HELP, mlText, waterGoal } from '../water';
import { stepGoal } from '../steps';
import { $, DAYS, addDays, backSvg, esc, fmt, mail, nice, num, today, withUnits, tickSvg } from '../util';
import { APP_NAME } from '../brand';
import { statBlock, statGrid } from './statblock';
import { goSvg } from './menudish';
import { pill, refuse, wrongBox } from '../feedback';
import { cookiesCome } from './homecard';
import { followMove, inProgress, planForMove } from '../logic';
import { healthHere, healthLine, healthPage } from './healthconnect';
import { KG_BOX, avg7, kgIssue, wEntries } from '../trend';
import { accountsHere, onOtherLog, onSyncStatus, savedUser, signedInHere, statusLine, syncEmail, syncNow, syncRunning, syncStatus, wentElsewhere } from '../sync/hook';
import { asideWaits } from '../sync/aside';
import { noteThen, takeThen } from '../comeback';
import { openAi, wanted } from './pro';

declare const __APP_VERSION__: string;
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

/** The sex picked. Null at welcome until a button is tapped: a default would quietly set the calorie target. */
let sexPick: Sex | null = null;
let dietPick: Diet | null = null;
let movePick: Move | null = null;
/** Whether they do workouts, as chosen on the welcome or saved. Before anything is chosen, no: the target then goes up with the choice, never down. */
const trains = () => (S?.profile ? moveOf(S.prefs) !== 'walk' : movePick === 'home' || movePick === 'gym');
/** How the person likes to move: walking, home workouts or the gym (product plan, 21 December 2026). */
export const MOVE_LABEL: Record<Move, string> = { walk: 'Walking', home: 'Home workouts', gym: 'Gym' };
const moveSeg = (on: Move | null | undefined) =>
  `<div class="full"><small id="movel">How do you like to move?</small><div class="seg moves${on ? '' : ' open'}" role="group" aria-labelledby="movel" style="margin-top:4px">${MOVES.map((m) => `<button type="button" data-act="pmove" data-k="${m}" aria-pressed="${m === on}">${MOVE_LABEL[m]}</button>`).join('')}</div></div>`;
/** The days card's title for home and gym; walking needs no days. */
const daysTitle = (m: Move | null) => (m === 'home' ? 'Workout days' : 'Gym days');

/** The reason the welcome form cannot go on without a sex, or null once one is chosen. */
export const sexMissing = () => (sexPick ? null : 'Choose male or female');
/** The sex choice. At welcome it says why it is asked, once, under the buttons. */
const sexSeg = (why = false) =>
  `<div class="full"><small id="sexl">Sex</small><div class="seg${sexPick ? '' : ' open'}" role="group" aria-labelledby="sexl" style="margin-top:4px">${(['m', 'f'] as Sex[])
    .map((s) => `<button type="button" data-act="psex" data-k="${s}" aria-pressed="${s === sexPick}">${s === 'm' ? 'Male' : 'Female'}</button>`)
    .join('')}</div>${why ? '<small class="note" style="display:block;margin-top:4px">Your calorie target depends on it</small>' : ''}</div>`;
/** Presses one choice of a group and lets the others go. A question not answered yet (`open`) becomes a switch then. */
function pressOnly(el: HTMLElement, k: string) {
  haptic('tap');
  const g = el.parentElement!;
  g.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
  g.classList.remove('open');
}
const dietSeg = (on: Diet | null | undefined) =>
  `<div class="full"><small id="dietl">Diet</small><div class="seg eats${on ? '' : ' open'}" role="group" aria-labelledby="dietl" style="margin-top:4px">${DIETS.map((d) => `<button type="button" data-act="pdiet" data-k="${d.v}" aria-pressed="${d.v === on}">${d.label}</button>`).join('')}</div></div>`;
/** The height field: one cm box that holds the real value, and a cm / ft+in switch. In ft+in the cm box is hidden and follows the ft and in boxes. */
function heightField(p: Partial<Profile>, slide = false) {
  const ftin = heightUnit(S?.prefs) === 'ftin';
  const fi = p.heightCm ? cmToFtIn(p.heightCm) : null;
  const unit = (k: string, label: string) => `<button type="button" data-act="hunit" data-k="${k}" aria-pressed="${(k === 'ftin') === ftin}">${label}</button>`;
  const eg = (v: number) => (slide ? '–' : `e.g. ${v}`);
  const cm = `<label><span class="sr">Height in cm</span><input name="height" type="number" inputmode="decimal" step="any" ${ftin ? '' : 'min="120" max="230" required'} value="${p.heightCm ?? ''}" placeholder="${eg(175)}"></label>`,
    fti = `<label>ft<input id="hft" type="number" inputmode="decimal" step="any" min="4" max="7" ${ftin ? 'required' : 'disabled'} value="${fi?.ft ?? ''}" placeholder="${eg(5)}"></label><label>in<input id="hin" type="number" inputmode="decimal" step="any" min="0" max="11.9" ${ftin ? '' : 'disabled'} value="${fi && fi.inch ? fi.inch : ''}" placeholder="${eg(9)}"></label>`;
  return `<div class="full hgt" data-unit="${ftin ? 'ftin' : 'cm'}"><div class="row sb"><small id="hgtl">Height</small><div class="seg hseg" role="group" aria-labelledby="hgtl">${unit('cm', 'cm')}${unit('ftin', 'ft + in')}</div></div>
  <div class="hcm" ${ftin ? 'hidden' : ''}>${slide ? dial(DIALS.height, cm) : cm}</div>
  <div class="hfi${slide ? '' : ' wrapc'}" ${ftin ? '' : 'hidden'}>${slide ? dial(DIALS.inch, `<div class="fti">${fti}</div>`) : fti}</div></div>`;
}
/** `weight`: what the weight box asks for. The one typed at the welcome is the start; the weight of now comes from the weigh-ins. */
const bodyFields = (p: Partial<Profile>, weight: string) => `<label>Age<input name="age" type="number" inputmode="numeric" min="18" max="100" required value="${p.age ?? ''}" placeholder="e.g. 30"></label>
  <label>${weight} (kg)<input name="start" ${KG_BOX} required value="${p.startKg ?? ''}" placeholder="e.g. 90"></label>
  ${heightField(p)}`;
/** The same questions on the welcome, each a number over a ruler (src/views/dial.ts). A dash stands there until one was chosen. */
const bodyDials = () =>
  dial(DIALS.age, '<label><span>Age</span><input name="age" type="number" inputmode="numeric" min="18" max="100" required placeholder="–"></label>') +
  dial(DIALS.start, `<label><span>Current weight (kg)</span><input name="start" ${KG_BOX} required placeholder="–"></label>`) +
  heightField({}, true);
const goalDial = () => dial(DIALS.goal, `<label><span>Goal weight (kg)</span><input name="goal" ${KG_BOX} required placeholder="–"></label>`);
const goalField = (p: Partial<Profile>) =>
  `<label>Goal weight (kg)<input name="goal" ${KG_BOX} required value="${p.goalKg ?? ''}" placeholder="e.g. 80"></label>`;
/**
 * Activity as one tappable row per level (the labels are long) and pace as a button group; hidden inputs carry the values.
 * At the welcome no level is chosen: the answer moves the target by hundreds of calories, so it must be the person's own.
 */
export const planFields = (p: Partial<Profile>) => {
  const a = p.activity ?? '',
    pc = p.pace ?? 0.5;
  return `<div class="full"><small id="actl">Your normal week</small><input type="hidden" name="activity" value="${a}">
  <div class="picks" role="group" aria-labelledby="actl" style="margin-top:4px">${ACTIVITY.map((x) => `<button type="button" class="chip" data-act="pactivity" data-k="${x.v}" aria-pressed="${x.v === a}">${x.label}</button>`).join('')}</div></div>
  <div class="full"><small id="pacel">Weight to lose a week</small><input type="hidden" name="pace" value="${pc}">
  <div class="seg" id="pacegrp" role="group" aria-labelledby="pacel" aria-describedby="pacenote" style="margin-top:4px">${PACES.map((x) => `<button type="button" data-act="ppace" data-k="${x}" aria-pressed="${x === pc}">${x} kg</button>`).join('')}</div></div>
  <p class="note full" id="pacenote">0.5&nbsp;kg a week is a good pace. 1&nbsp;kg a week is hard to keep up.</p>`;
};

/** The profile form in Settings. Diet is not in it: it is saved on tap, apart from the targets (`pdiet`). */
function profileFields(p: Profile) {
  sexPick = p.sex ?? sexPick;
  return sexSeg() + bodyFields(p, 'Start weight') + goalField(p) + planFields(p);
}
/** The profile at the weight of now, which the targets go by: the average of the latest week with a weigh-in, or the start weight before the first. */
function atNow(p: Profile): Profile {
  const es = wEntries(S.weights, today());
  return { ...p, startKg: es.length ? avg7(es, es[es.length - 1][0])! : p.startKg };
}
/** The profile fields, for tests. */
export const profileFormHtml = profileFields;

/** What is missing or cannot be right in the boxes about the person, in the order they stand in, or ''. */
function bodyIssue(d: FormData, weight: string): string {
  const age = num(d.get('age')),
    h = num(d.get('height'));
  if (!sexPick) return sexMissing()!;
  if (age == null) return 'Enter your age';
  if (age < 18) return 'Cals and Reps is for adults aged 18 and over.';
  if (age > 100) return 'Enter your age in years, up to 100';
  const kg = kgIssue(num(d.get('start')), `your ${weight} weight,`);
  if (kg) return kg;
  if (h == null || h < 120 || h > 230) return heightUnit(S.prefs) === 'ftin' ? 'Enter your height in feet and inches' : 'Enter your height in cm, between 120 and 230';
  return '';
}

/** The choices or the box a reason from bodyIssue() or readProfile() is about, where the box itself does not show it: its number is in range, but not beside the others. */
const spotOf = (why: string): string | undefined =>
  why === sexMissing() ? '[aria-labelledby="sexl"]' : /normal week/.test(why) ? '[aria-labelledby="actl"]' : /goal/.test(why) ? '[name="goal"]' : /what you eat/.test(why) ? '[aria-labelledby="dietl"]' : /like to move/.test(why) ? '[aria-labelledby="movel"]' : undefined;

/** The profile in a form, or the reason it isn't complete. The diet is left to the caller (targets don't depend on it). */
export function readProfile(f: HTMLFormElement, preview = false): Profile | string {
  const d = new FormData(f),
    from = f.dataset.form === 'welcome' ? 'current' : 'start';
  const age = num(d.get('age'))!,
    h = num(d.get('height'))!,
    s = num(d.get('start'))!,
    g = num(d.get('goal')),
    activity = num(d.get('activity')),
    missing = bodyIssue(d, from);
  if (missing || !sexPick) return missing;
  // Before a goal is typed, the live preview invites one instead of showing what reads like an error.
  if (preview && g == null) return activity == null ? 'Enter a goal weight and choose your normal week to see your daily target' : 'Enter a goal weight to see your daily target';
  if (g == null || kgIssue(g)) return kgIssue(g, 'a goal weight');
  if (g >= s) return `Set a goal weight below your ${from} weight`;
  if (g / (h / 100) ** 2 < 18.5) return 'That goal is below a healthy weight for your height. Choose a higher one.';
  if (activity == null) return preview ? 'Choose your normal week to see your daily target' : 'Choose your normal week, from mostly sitting to hard workouts';
  return { sex: sexPick, age, heightCm: h, startKg: s, goalKg: g, activity, pace: num(d.get('pace')) ?? 0.5 };
}

const grams = (v: number) => String(Math.round(+v || 0));

/** The targets in use, on the slab. In the list of Settings it is the way to the profile they come from (`go`). */
const targetSlab = (inUse: Targets, go = false) => {
  const inside = `<p class="hnum num"><span class="big" style="--w:${numEms(fmt(inUse.kcal))}">${fmt(inUse.kcal)}</span><small> calories a day</small></p>${statGrid([statBlock(grams(inUse.protein), 'g', 'protein'), statBlock(grams(inUse.carbs), 'g', 'carbs'), statBlock(grams(inUse.fat), 'g', 'fat')], 3)}`;
  return go
    ? `<h2 class="sr">Your targets now</h2><a class="card hero tslab" href="#settings?profile"><span class="ct">Your targets now${goSvg}</span>${inside}</a>`
    : `<div class="hero tslab"><h2>Your targets now</h2>${inside}</div>`;
};

/**
 * Under the profile in Settings: the targets in use, large, then in one sentence what saving the profile makes of
 * them. Your own targets are kept when the profile is saved, and can be swapped for the profile's on purpose.
 */
export function targetPreview(form: Profile | string, inUse: Targets) {
  const now = targetSlab(inUse);
  if (typeof form === 'string') return `${now}<p class="note">${esc(form)}</p>`;
  const p = atNow(form),
    train = trains(),
    t = calcTargets(p, train),
    kept = !!profileTargets(inUse, p, train).custom,
    these = `${fmt(t.kcal)} calories and ${t.protein}&nbsp;g protein.`;
  const saving = kept
    ? `<b class="inuse">Saving your profile keeps them.</b> From your profile they would be ${these}`
    : inUse.kcal !== t.kcal || inUse.protein !== t.protein
      ? `<b class="inuse">Saving your profile changes them to ${these}</b>`
      : '';
  return `${now}${saving ? `<p class="note">${saving}</p>` : ''}${targetNote(p, `At ${+p.startKg.toFixed(1)} kg, your`)}${
    kept ? `<button type="button" class="ghost wide" data-act="userecalc" style="margin-top:12px">${isArmed('userecalc') ? 'Tap again to replace your own targets' : `Use ${fmt(t.kcal)} calories from my profile`}</button>` : ''
  }`;
}
/**
 * How the target comes about, and what pace it gives. On the welcome (`first`) it says what carbs and protein are by the
 * food they are in, for someone who never counted either; in Settings, where the protein comes from.
 */
export function targetNote(p: Profile, your = 'Your', first = false) {
  const t = calcTargets(p, trains());
  // At the calorie floor the deficit can fall short of the pace asked for: say what it really gives.
  const slow = slowAtFloor(p, t.kcal);
  const pace =
    slow == null
      ? `Eat ${fmt(t.kcal)} and you lose about ${p.pace} kg a week.`
      : slow
        ? `${fmt(t.kcal)} calories is the lowest Cals and Reps suggests, so expect about ${slow} kg a week. More steps or a more active routine will speed that up.`
        : `At ${fmt(t.kcal)} calories your weight may barely move. Walking more is the way to speed it up.`;
  const why = first ? 'Carbs are your roti, rice and sugar. Protein, from dal, curd and paneer, helps you keep your muscle.' : 'Protein helps you keep your muscle while you lose weight. With workouts the target is higher than with walking.';
  return `<p class="note">${withUnits(`${your} body uses about ${fmt(t.tdee)} calories a day${first ? '' : `, ${fmt(t.bmr)} of them at rest`}. ${pace} ${why}`)}</p>`;
}

const dayChips = (days: number[]) =>
  `<div class="chips wrapc tdays" role="group" aria-label="Days you train">${DAYS.map((d, i) => `<button type="button" class="chip" data-act="tday" data-k="${i}" aria-pressed="${days.includes(i)}">${d}</button>`).join('')}</div>`;

// ---------- welcome / onboarding ----------
const wDays = [0, 1, 3, 4];
/** What the switch for error reports says, on the welcome and in Settings. */
const REPORTS: [title: string, line: string] = ['Send error reports', 'What broke and which screens were open, never your food, weight or name'];
/** Off until the person turns it on: error reports are asked once, on the last step. */
let wCrash = false;
let wStep = 1;
/** Three times something is asked, then what comes of it. */
const W_TITLES = ['About you', 'Your goal', 'How you eat and move', 'Your daily target'];
/** The header for a welcome step: the step's name, with its place in the four steps as the small line. */
export const welcomeHead = (n: number) => (n ? { title: W_TITLES[n - 1] ?? W_TITLES[0], sub: `Step ${n} of 4` } : { title: APP_NAME, sub: 'Food, workouts and weight' });

/** What the button that saves a backup says: a phone hands the file to its share sheet, a browser downloads it. */
const saveWord = () => (isNative() || onIos() ? 'Save backup' : 'Download backup');
/** The button that opens a backup, on the welcome and in Settings, and the file box behind it. */
const pickBackup = (look: string, text: string) =>
  `<button type="button" class="${look}" data-act="pickfile" data-k="importf">${text}</button><input id="importf" type="file" accept="application/json,.json" hidden>`;
/** In a tab of an iPhone's browser, for someone who has logged there already: the account or a backup carries it over. */
const homeMove = () =>
  inAccount()
    ? `<p class="note">The browser may delete what is on this phone after a week without a visit. The app on your Home Screen keeps it. <button type="button" class="link" data-act="homehow">Show me how</button>${cookiesCome() ? '' : ' Sign in there with the same Google account.'}</p>`
    : `<p class="note">The browser may delete all of it after a week without a visit. <button type="button" class="link" data-act="signin">Sign in with Google</button> first: your account keeps it, and the app on your Home Screen has it too.</p>`;

export function vWelcome() {
  // Nothing chosen yet, also when someone else starts after "Delete all my data".
  sexPick = dietPick = movePick = null;
  wDays.splice(0, wDays.length, 0, 1, 3, 4);
  wCrash = false;
  // Google first (owner, 28 December 2026: "only one option to sign in"). Whoever is signed in already starts with the questions.
  const first = !inAccount() || !!hello.wait;
  wStep = first ? 0 : 1;
  const back = (n: number) => `<button type="button" class="ghost" data-act="wstep" data-k="${n}">Back</button>`;
  const next = (n: number) => `<button type="button" class="btn" data-act="wstep" data-k="${n}" style="flex:1">Continue</button>`;
  // Each step takes the focus itself when it opens (`wizardStep()`), and says its name to a screen reader.
  const ws = (n: number, name: string) => `<div class="ws s${n}" role="group" aria-label="${name}" tabindex="-1">`;
  tableStart();
  const art = `${tableHtml()}
   <h2 class="wzt big">See the calories in your dal, roti and chai.</h2>
   <p class="kc">Write down what you eat and train. It’s free, and once you’re in it works without internet.</p>`;
  // A plate goes on the bar for every step, as it is loaded in a gym.
  const bar = `<div class="wbar"><i class="sl"></i>${[4, 3, 2, 1].map((n) => `<i class="wp p${n}${n <= wStep ? ' on' : ''}" data-n="${n}"></i>`).join('')}<i class="mid"></i>${[1, 2, 3, 4].map((n) => `<i class="wp p${n}${n <= wStep ? ' on' : ''}" data-n="${n}"></i>`).join('')}<i class="sl"></i></div>`;
  return `<section class="wrap"><form data-form="welcome" class="wz" data-step="${wStep}" novalidate>
  <div class="wzh" aria-hidden="true">${bar}</div>
  <p class="sr" id="wzc" aria-live="polite">${wStep ? 'Step 1 of 4' : ''}</p>
  ${first ? `${ws(0, APP_NAME)}${art}${helloBox()}</div>` : ''}
  ${ws(1, W_TITLES[0])}
   ${wzBack()}<div class="card form">${sexSeg(true)}</div>
   <div class="card wdials">${bodyDials()}</div>
   <p class="note wdhow">Slide a ruler, or tap its number to type.</p>
   <div class="row wzfile">${pickBackup('link', 'Restore a backup')}</div>
   <div class="row wzn">${next(2)}</div>
  </div>
  ${ws(2, W_TITLES[1])}
   <div class="card wdials goal">${goalDial()}<p class="note" id="wlose"></p></div>
   <div class="card form">${planFields({})}</div>
   <div class="row wzn">${back(1)}${next(3)}</div>
  </div>
  ${ws(3, W_TITLES[2])}
   <div class="card form">${dietSeg(dietPick)}</div>
   <div class="card form">${moveSeg(movePick)}</div>
   <div class="card" id="wdays"${movePick === 'home' || movePick === 'gym' ? '' : ' hidden'}><h2>${daysTitle(movePick)}</h2><p class="note">Pick the days you can train.</p>${dayChips(wDays)}</div>
   <div class="row wzn">${back(2)}${next(4)}</div>
  </div>
  ${ws(4, W_TITLES[3])}
   <div class="card hero wtarget" id="tprev"></div>
   <div class="card srows">${switchRow('wcrash', wCrash, ...REPORTS, ' type="button"')}</div>
   <p class="note">General fitness guidance, not medical advice. If you are pregnant, have a medical condition or have had an eating disorder, talk to your doctor first.</p>
   <div class="row wzn">${back(3)}<button class="btn" style="flex:1">Start</button></div>
  </div></form></section>`;
}

/** Where the calories of a target come from, as arcs of the ring: 4 kcal from a gram of protein or carbs, 9 from fat. */
export function macroArcs(t: { protein: number; carbs: number; fat: number }): { c: 'pro' | 'carb' | 'fat'; len: number; turn: number }[] {
  const GAP = 3,
    parts = ([['pro', t.protein * 4], ['carb', t.carbs * 4], ['fat', t.fat * 9]] as ['pro' | 'carb' | 'fat', number][]).filter(([, k]) => k > 0),
    all = parts.reduce((a, [, k]) => a + k, 0),
    room = CAL_C - GAP * parts.length;
  let at = 0;
  return parts.map(([c, k]) => {
    const len = (k / all) * room,
      turn = (at / CAL_C) * 360;
    at += len + GAP;
    return { c, len, turn };
  });
}

/**
 * The target at the end of the welcome, as Today's calorie card: the ring draws in, showing how much of the day comes from
 * protein, carbs and fat, and the number rolls up.
 */
export function welcomeReveal(p: Profile) {
  const t = calcTargets(p, trains());
  const arcs = macroArcs(t).map(({ c, len, turn }) => `<circle class="m ${c}" cx="56" cy="56" r="46" transform="rotate(${turn.toFixed(1)} 56 56)" stroke-dasharray="${len.toFixed(2)} ${CAL_C}" ${twAttr('wr' + c)} style="${tw('wr' + c, 'stroke-dashoffset', '0', len.toFixed(2))}"/>`);
  const ring = `<span class="cring" aria-hidden="true"><svg viewBox="0 0 112 112">${arcs.join('')}</svg></span>`;
  return `<div class="wrh"><span class="hl"><span class="hnum num"><span class="big" style="--w:${numEms(fmt(t.kcal))}" aria-hidden="true">${rollDigits('wk', fmt(t.kcal))}</span><span class="sr">${fmt(t.kcal)}</span><small> kcal a day</small></span></span>${ring}</div>
  <div class="wmac">${statGrid([statBlock(String(t.protein), 'g', 'protein'), statBlock(String(t.carbs), 'g', 'carbs'), statBlock(String(t.fat), 'g', 'fat')], 3)}</div>`;
}

/** Runs what moves on the welcome, if its code came (src/welcomefx.ts). Without it everything stands as it ends. */
const fx = (run: (m: Awaited<ReturnType<typeof welcomeFx>>) => void) => void welcomeFx().then(run, () => {});

/** The goal dial starts a tenth under the weight just given, and turns no further than a goal may be. */
function goalReach(f: HTMLFormElement) {
  const el = f.querySelector<HTMLElement>('[data-dial=goal]'),
    d = new FormData(f),
    kg = num(d.get('start')),
    h = num(d.get('height'));
  if (!el || kg == null || h == null) return;
  const lo = Math.ceil(18.5 * (h / 100) ** 2 * 2) / 2,
    hi = Math.max(lo, kg - 0.5);
  Object.assign(el.dataset, { lo: String(lo), hi: String(hi), at: String(Math.min(hi, Math.max(lo, Math.round(kg * 0.9)))) });
}
/** Under the goal: how much there is to lose and how long that takes, by the pace the calories really give. */
export function loseWords(f: HTMLFormElement): string {
  const d = new FormData(f),
    [from, to] = [num(d.get('start')), num(d.get('goal'))];
  if (from == null || to == null || to >= from) return '';
  const kg = +(from - to).toFixed(1),
    p = readProfile(f, true);
  if (typeof p === 'string') return `${kg}&nbsp;kg to lose`;
  const pace = slowAtFloor(p, calcTargets(p, trains()).kcal) ?? p.pace;
  if (!pace) return `${kg}&nbsp;kg to lose`;
  const weeks = Math.max(1, Math.round(kg / pace));
  return `${kg}&nbsp;kg to lose, about ${weeks}&nbsp;${weeks === 1 ? 'week' : 'weeks'}`;
}
const sayLose = (f: HTMLFormElement) => {
  const el = f.querySelector('#wlose');
  if (el) el.innerHTML = loseWords(f);
};

/** Moves the welcome form between its four steps without re-rendering, so typed values stay. */
export function wizardStep(f: HTMLFormElement, n: number) {
  const was = wStep;
  f.dataset.step = String(n);
  wStep = n;
  renderHead();
  const plates = [...f.querySelectorAll<HTMLElement>('.wbar .wp')];
  plates.forEach((d) => d.classList.toggle('on', Number(d.dataset.n) <= n));
  if (n > was) slideOn(plates.filter((d) => d.classList.contains('p' + n)));
  const c = $('#wzc');
  if (c) c.textContent = n ? `Step ${n} of 4` : '';
  if (n === 2) {
    goalReach(f);
    sayLose(f);
  }
  const t = $('#tprev');
  if (n === 4 && t) {
    showPreview(t, f);
    fx((m) => m.reveal(t));
  }
  if (n && n < 3) fx((m) => m.dials(f));
  window.scrollTo(0, 0);
  // The focus goes to the step itself: on its first button it drew a ring that looked like a choice already made ("Veg"),
  // and in a number the keyboard came up over the ruler that sets it.
  const step = f.querySelector<HTMLElement>(`.ws.s${n}`);
  step?.focus({ preventScroll: true });
  if (step && was) comeFrom(step.querySelectorAll(':scope>.card,:scope>.note'), n > was ? 1 : -1);
}

/** What is still to choose of how somebody eats and moves, or ''. */
const habitIssue = () => (!dietPick ? 'Choose what you eat: veg, veg + egg, non-veg or Jain' : !movePick ? 'Choose how you like to move: walking, home workouts or gym' : '');
/** Goes to a step of the welcome. Forward only once what this step asks for is there; back always. */
function toStep(f: HTMLFormElement, to: number) {
  const from = wStep;
  if (from && to > from) {
    const why = from === 1 ? bodyIssue(new FormData(f), 'current') : from === 3 ? habitIssue() : readProfile(f);
    if (why && typeof why === 'string') {
      const spot = spotOf(why);
      return refuse(why, spot ? f.querySelector<HTMLElement>(spot) : wrongBox(f.querySelector(`.s${from}`)));
    }
  }
  wizardStep(f, to);
}
/** Which step of the welcome is showing. */
export const welcomeStep = () => wStep;
/** The phone's back button at the welcome does what its own Back button does. */
export function welcomeBack() {
  const f = $<HTMLFormElement>('form[data-form="welcome"]');
  if (f && canGoBack()) toStep(f, wStep - 1);
}
/** Whether there is a step before this one. Before the first question lies only the way in, and that is behind the person. */
export const canGoBack = () => wStep > 1;

view(
  'welcome',
  vWelcome,
  () => {
    const f = $<HTMLFormElement>('form[data-form="welcome"]');
    if (f && wStep) fx((m) => m.dials(f));
  },
  () => welcomeHead(wStep),
);

/** What the welcome shows of the target: what is still to answer, then the target as a small calorie card. */
export const welcomePreview = (p: Profile | string) => (typeof p === 'string' ? `<p class="note">${esc(p)}</p>` : welcomeReveal(p) + targetNote(p, 'Your', true));

/** Puts the target preview into its box; Settings compares it with the targets in use, the welcome has none yet. */
function showPreview(el: HTMLElement, f: HTMLFormElement) {
  const p = readProfile(f, true);
  el.innerHTML = f.dataset.form === 'welcome' ? welcomePreview(p) : targetPreview(p, S.targets);
  settle(el);
}

/**
 * Saves the profile form. The diet is saved on its own tap. The welcome logs the start weight as the first weigh-in, so
 * putting a mistyped one right in the first week corrects both. Later, or beside other weigh-ins, what was weighed that
 * day stays: a new start weight says nothing about it.
 */
function keepProfile(p: Profile) {
  const [first, more] = wEntries(S.weights);
  if (first && !more && first[1] === S.profile?.startKg && first[0] >= addDays(today(), -7)) S.weights[first[0]] = p.startKg;
  S.profile = { ...p, diet: S.profile?.diet };
}

/** What goes into the saved state when the welcome form is done. */
export function applyWelcome(p: Profile, diet: Diet, crash: boolean) {
  S.profile = { ...p, diet };
  S.prefs = { ...S.prefs, gymDays: wDays.slice(), crash, ...(movePick ? { move: movePick } : {}) };
  S.targets = calculatedTargets(p, trains());
  if (movePick) planForMove(movePick);
  S.weights[today()] ??= p.startKg;
}

// ---------- back up and sync ----------
/** Sign-in and sync load on first use, not with the app. */
const account = () => import('../sync/account');

const offered = accountsHere;
/** Signed in, also in the first seconds after a start, while the code for the account is still being loaded. */
const inAccount = () => syncRunning() || signedInHere();
const whose = () => mail(syncEmail() || savedUser().email || '');

/** What the opening screen is waiting for, or why nobody is signed in: it stays there, where a message would be gone in a moment. */
const hello = { wait: '', why: '' };
const G =
  '<svg class="glogo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>';
/** The way in: an account with Google, and nothing else. */
const helloBox = () =>
  `<div class="stack12 wzhello">${
    hello.wait
      ? `<div role="status">${pill(hello.wait)}</div>`
      : `${hello.why ? `<p class="warn" role="alert">${esc(hello.why)}</p>` : ''}<button type="button" class="btn wide gbtn" data-act="signin">${G}Continue with Google</button>
   <p class="note">Your account keeps a copy of what you write down, and turns on AI logging.</p>`
  }</div>`;
/** Says on the opening screen what is going on; the rest of the welcome stays as it is. False when it is not on show. */
function sayHello(wait: string, why = ''): boolean {
  Object.assign(hello, { wait, why });
  const el = tab === 'welcome' && wStep === 0 ? $('.wzhello') : null;
  if (el) el.outerHTML = helloBox();
  return !!el;
}

/**
 * Under the first step of the welcome. Signed in there, it says who that is and how far the account's data has come, and lets
 * the person take the other of two Google accounts.
 */
const wzBack = () =>
  !inAccount()
    ? '<div class="note wzback" hidden></div>'
    : `<div class="note wzback">${wentElsewhere.yes ? '<b>Everything was deleted on another phone with this account, so it is gone here too.</b>' : ''}<span>Signed in${whose() && ` as <b>${whose()}</b>`}</span><span id="syncst">${statusLine(syncStatus())}</span><button type="button" class="link" data-act="wzout">Sign out</button></div>`;
/** The welcome itself is drawn once, so this line is drawn again by itself. */
function drawBack() {
  const el = document.querySelector('.wzback');
  if (el) el.outerHTML = wzBack();
}

const ACCOUNT = 'Back up and sync';
/** Signed out: the line of the list that opens what an account is for (signInSheet()). */
const signRow = () =>
  offered() && !inAccount()
    ? `<button type="button" class="setrow" data-act="signin">${SET_ICON.account}<span><b>${ACCOUNT}</b><small>Sign in with Google to keep a copy of your data</small></span>${goSvg}</button>`
    : '';
/** Signed in: whose account it is, how far syncing is, and the two ways out. */
const accountPart = (): Part => ({
  k: 'account', title: ACCOUNT, line: syncStatus()?.state === 'full' ? 'Your account is full' : syncEmail() || savedUser().email || 'Signed in',
  html: () => `<div class="card"><p class="syncwho"><b>${whose() || 'Signed in'}</b><small id="syncst">${statusLine(syncStatus())}</small></p>
  <div class="row"><button class="ghost" data-act="syncnow">Sync now</button><button class="ghost" data-act="signout">Sign out</button></div></div>
  <div class="row del"><button class="ghost danger" data-act="delacct">${isArmed('delacct') ? 'Tap again to delete your account' : 'Delete account'}</button></div>
  <p class="note" style="margin-top:8px">Deleting your account removes everything in it within 7 days, backups included. This phone keeps its own copy.</p>`,
}); // prettier-ignore
// The status line changes after every sync: only its own text is updated, so a form being typed in is left alone.
onSyncStatus(() => {
  const el = typeof document !== 'undefined' ? document.getElementById('syncst') : null;
  if (el) el.textContent = statusLine(syncStatus());
});

/**
 * Before Google opens: what goes into the account, where it is kept, why and how to stop, and a button that agrees to
 * it (asked for by Google Play, and by India's data law from 2027). It comes before every sign-in, not only the first
 * on a phone, because a family may share one. The policy says the same at length (docs/privacy-policy.md).
 */
export const signInSheet = () => ({
  title: 'Before you sign in',
  body: `<p class="note">Your account keeps a copy of what is in the app, and updates it as you log:</p>
  <ul class="plist"><li>Your food log, weight, measurements, workouts and the notes on them, water and steps</li><li>Your profile, targets, settings, own foods, favourites and training plan${S.mealplan || S.shop.items.length ? ', and the meal plan and shopping list of an earlier version' : ''}</li><li>Your name, email address and profile picture, from Google</li></ul>
  <p class="note">It is kept on our server in Mumbai, only to back up your data and bring it to your other phones. No ads, and nothing is sold.</p>
  <p class="note" style="margin-top:10px">You can stop at any time in Settings. Sign out, or delete your account with everything in it.</p>
  <p class="note" style="margin-top:10px"><a class="about-link" href="privacy.html">Privacy policy</a></p>
  <div class="stack12" style="margin-top:12px"><button class="btn wide" data-act="signinok">Agree and sign in</button><button class="ghost wide" data-act="closesheet">Not now</button></div>`,
});
sheetView('signin', signInSheet);

/** Google has said yes. Settings shows the account at once, and a new phone hears that its data is on its way. */
function signedIn() {
  if (isNative()) haptic('success'); // the website has started afresh, and a browser buzzes only after a tap
  render(true);
  drawBack();
  if (!sayHello('Getting what is in your account')) toast(S.profile ? 'Signed in. Your data is syncing.' : 'Signed in. Getting what is in your account.');
}
/** Nobody is signed in, and this is why. */
function notSignedIn(why: string) {
  if (sayHello('', why === CANCELLED ? NOBODY : why)) return haptic('warning');
  refuse(why);
}
const CANCELLED = 'Sign-in cancelled';
/** On the start page. Google says "cancelled" as well to somebody it does not let in, who has just chosen an account: without a word the buttons looked dead. */
const NOBODY = 'Google closed without signing you in. Try again, or choose another Google account.';
/**
 * The first sync is over. A new phone (`had` nothing of its own) shows Today by now, with what came down (showPulled() in
 * src/sync/account.ts); with nothing in the account the welcome stays, to be filled in.
 */
function caughtUp(had: boolean) {
  // The log that was here may have been another account's, and left (putAside() in src/sync/account.ts).
  had &&= !!S.profile;
  // Also when the start page was not on show: after signing out it would say for ever that it is getting the data.
  hello.wait = '';
  if (had) return;
  const f = $<HTMLFormElement>('form[data-form="welcome"]'),
    late = syncStatus()?.state !== 'synced';
  // The questions come next. With a bad signal too: once the account's own answers come, they take the place of these.
  if (!S.profile && f && wStep === 0) wizardStep(f, 1);
  drawBack();
  if (late) return refuse(`Couldn’t get ${S.profile ? 'all of ' : ''}your data yet. It tries again by itself.`);
  // The questions have who is signed in over them: a message would lie on their boxes.
  if (S.profile) toast('Everything in your account is now on this phone');
}
/** Back from Google on the website, where the page was left for Google's and has started afresh. */
export async function backFromGoogle(note: Parameters<typeof import('../sync/account').finishSignIn>[1] = null) {
  const had = !!S.profile;
  if (!sayHello('Signing you in')) toast('Signing you in');
  const r = await account()
    .then((m) => m.finishSignIn(signedIn, note))
    .catch((e: unknown) => (reportError(e), 'Couldn’t sign in with Google. Try again.'));
  if (r === 'redirect') return;
  if (r !== 'ok') return takeThen(), notSignedIn(r);
  caughtUp(had);
  carryOn();
}
/** Signed in on the way to logging a meal: that is open again, unless something else is by now. */
function carryOn() {
  const t = takeThen();
  if (!t || !S.profile || sheet) return;
  if (t.slot) void openAi('describe', t.slot, t.date);
}
/** The app on an iPhone's Home Screen opens for the first time, and Safari left it the sign-in (src/sync/handover.ts). */
export async function fromSafari(code: string) {
  sayHello('Bringing your account over from Safari');
  const r = await account()
    .then((m) => m.takeOver(code, signedIn))
    .catch((e: unknown) => (reportError(e), 'gone'));
  if (r !== 'ok') return void sayHello('', r === 'gone' ? '' : r);
  caughtUp(false);
}

/** Why signing out stopped: the account does not hold everything yet. Null while nothing is wrong. */
let stays: string | null = null;
/**
 * Signing out leads back to the start page, and nothing of the person can be opened on this phone until they sign in again
 * (owner, 27 December 2026: "I can access everything even after logging out"; until then the first of two buttons kept it
 * all open). It takes nothing away that the account does not hold: then the sheet says why, and the person stays signed in.
 */
sheetView('signout', () => ({
  title: 'Sign out',
  body: stays
    ? `<p class="warn" role="alert">${esc(stays)}</p><p class="note">Nothing was removed, and you’re still signed in.</p><div class="stack12" style="margin-top:12px"><button class="btn wide" data-act="signoutclear">Try again</button><button class="ghost wide" data-act="closesheet">Stay signed in</button></div>`
    : `<p class="note">This phone goes back to the start page. Everything you logged stays in your account, and is here again when you sign in.${anyPhoto() ? ' Photos of your meals are only on this phone. They wait here for 30 days.' : ''}</p><div class="stack12" style="margin-top:12px"><button class="btn wide" data-act="signoutclear">Sign out</button><button class="ghost wide" data-act="closesheet">Stay signed in</button></div>`,
}));

/**
 * Somebody signs in on a phone with the log of another account, signed out without clearing it. Closed without an answer it is
 * the first button: that one can be undone by signing in again, and a mixed log cannot.
 */
let answer: ((a: 'add' | 'aside') => void) | null = null;
onOtherLog(() => new Promise((r) => {
  answer = r;
  openSheet('whose');
}));
sheetView('whose', () => ({
  title: 'Whose log is this?',
  body: `<p class="note">The log on this phone belongs to another account. It is not in yours.</p><div class="stack12" style="margin-top:12px"><button class="btn wide" data-act="whoseaside">Open my own log</button><button class="ghost wide" data-act="whoseadd">Add it to my account</button></div>
  <p class="note" style="margin-top:12px">With your own, the other log leaves this phone and is back when its account signs in here. Add it only if both accounts are yours: it then goes to your other phones too.</p>`,
}));
function whoIs(a: 'add' | 'aside') {
  const r = answer;
  answer = null;
  if (sheet === 'whose') closeSheet();
  r?.(a);
}
sheetClosers.push((closed) => closed === 'whose' && whoIs('aside'));
// Back from Google's page with the browser's Back: some browsers show this page as it was left, still "Opening Google".
if (typeof addEventListener === 'function') addEventListener('pageshow', (e) => {
  if (e.persisted && hello.wait) sayHello('');
});

let leaving = false;
async function doSignOut() {
  if (leaving) return;
  if (inProgress()) return refuse('A workout is in progress. Finish or delete it first, then sign out.');
  leaving = true;
  toast('Saving the last changes to your account');
  try {
    const r = await (await account()).signOut(true);
    // The account was deleted elsewhere. It says so itself, and everything stays on this phone.
    if (r === 'gone') return closeSheet(), render(true);
    if (r !== 'ok') {
      stays = r;
      haptic('warning');
      return openSheet('signout');
    }
  } finally {
    leaving = false;
  }
  closeSheet();
  unsaved.clear();
  Object.assign(hello, { wait: '', why: '' });
  go('welcome');
  toast('Signed out');
}

// ---------- settings ----------
/** One of the person's own targets, with the limits it is checked by. */
const targetBox = (k: keyof typeof TARGET_RANGE, label: string) =>
  `<label>${label}<input name="${k}" type="number" inputmode="numeric" min="${k === 'kcal' ? kcalFloor(S.profile?.sex ?? 'm') : TARGET_RANGE[k][0]}" max="${TARGET_RANGE[k][1]}" value="${S.targets[k]}"></label>`;

/** Where the person's data is. Signed in, there is a copy in the account, so nothing has to be backed up by hand. */
export const dataNote = () =>
  `<p class="note">${
    inAccount()
      ? 'Your log, weight and workouts are on this phone, with a copy in your account.'
      : `Your log, weight and workouts stay on this phone. ${offered() ? 'Sign in with Google or save a backup' : 'Back up'} before you change phones or ${isNative() ? 'uninstall' : onIos() && !iosTab() ? 'delete the app' : 'clear browser data'}.`
  }${isNative() ? '' : ' The website counts anonymous page views, nothing from your log.'}</p>`;

/** Settings is a short list; each line says what it is set to and opens to a page of its own ("#settings?data"). It was one page six screens long. */
interface Part {
  k: string;
  title: string;
  line: string;
  /** The form in it, when something typed there has to be saved. */
  form?: string;
  html: () => string;
}
/** The forms with something typed and not saved, while another part of Settings or another screen is open. */
const unsaved = new Map<string, HTMLFormElement>();
const keepForms = () => document.querySelectorAll<HTMLFormElement>('#view form[data-typed]').forEach((f) => unsaved.set(f.dataset.form!, f));
movers.push(keepForms);
leavers.push((left) => left === 'settings' && keepForms());
replaced.push(() => unsaved.clear());

const tall = (cm: number) => {
  const f = heightUnit(S.prefs) === 'ftin' && cmToFtIn(cm);
  return f ? `${f.ft} ft${f.inch ? ` ${f.inch} in` : ''}` : `${cm} cm`;
};
/** Who shows the exercises. It follows Female or Male from the start, until somebody chooses here (owner, 29 December 2026). */
function coachCard() {
  const now = coach();
  return `<div class="card coachc"><h2>Coach</h2><p class="note">Shows you the exercises. Your calories stay as they are.</p><div class="coachs" role="group" aria-label="Coach">${(['f', 'm'] as const).map((w) => `<button class="wc wtile" style="--g:var(--g-lower)" data-act="coachset" data-k="${w}" aria-pressed="${now === w}"><img src="${esc(coverUrl('t-lower', w))}" alt="" decoding="async"><span class="wtx"><b>${w === 'f' ? 'Woman' : 'Man'}</b></span><i class="coachk" aria-hidden="true">${tickSvg}</i></button>`).join('')}</div></div>`;
}
const onOff = (on: boolean) => (on ? 'on' : 'off');
/** What the app itself is set to: "2 reminders, vibration on"; on the website, which has no reminders, "Vibration on, error reports off". */
export function appLine(phone = isNative()) {
  const n = remindersOn(),
    buzz = `ibration ${onOff(S.prefs.haptics !== false)}`;
  if (phone) return `${n ? `${n} reminder${n === 1 ? '' : 's'}` : 'No reminders'}, v${buzz}`;
  return `${canVibrate() ? `V${buzz}, e` : 'E'}rror reports ${onOff(crashWanted(S))}`;
}
function parts(): Part[] {
  const p = S.profile!,
    T = S.targets,
    move = moveOf(S.prefs),
    days = workoutDays(S.prefs).length;
  return [
    {
      k: 'profile', title: 'Profile and targets', form: 'profile', line: `${p.age} years, ${tall(p.heightCm)}, goal ${p.goalKg} kg`,
      html: () => `<form data-form="profile" class="card form" novalidate>${profileFields(p)}
  <div class="full" id="tprev">${targetPreview(p, T)}</div><button class="ghost savebtn full">Save profile</button></form>`,
    },
    {
      k: 'targets', title: 'Your own targets', form: 'targets', line: T.custom ? 'In use' : 'Not in use',
      html: () => `<form data-form="targets" class="card form" novalidate><p class="note full">Type your own numbers, for example from your dietitian.</p>
  ${targetBox('kcal', 'Calories (kcal)')}${targetBox('protein', 'Protein (g)')}${targetBox('carbs', 'Carbs (g)')}${targetBox('fat', 'Fat (g)')}${targetBox('fibre', 'Fibre (g)')}
  <button class="ghost savebtn full">Save targets</button>${T.custom ? '<p class="note full">Using your own targets.</p>' : ''}</form>`,
    },
    {
      k: 'goals', title: 'Daily goals', form: 'goals', line: `${mlText(waterGoal(S.prefs))} of water, ${fmt(stepGoal(S.prefs))} steps`,
      html: () => `<form data-form="goals" class="card form" novalidate>
  <label>Water (L)<input name="water" type="number" inputmode="decimal" step="0.25" value="${waterBox(S.prefs)}"></label>
  <label>Steps<input name="steps" type="number" inputmode="numeric" step="500" value="${stepGoal(S.prefs)}"></label>
  <button class="ghost savebtn full">Save goals</button></form>`,
    },
    {
      k: 'habits', title: 'Meals and training', line: `${DIETS.find((d) => d.v === dietOf(p))!.label}, ${MOVE_LABEL[move].toLowerCase()}${move === 'walk' ? '' : `, ${days} day${days === 1 ? '' : 's'} a week`}`,
      html: () => `<div class="card"><div style="margin-bottom:10px">${dietSeg(dietOf(p))}</div><div style="margin-bottom:10px">${moveSeg(moveOf(S.prefs))}</div>
  ${moveOf(S.prefs) === 'walk' ? '' : `<p class="note" style="margin:12px 0 4px">${daysTitle(moveOf(S.prefs))}</p>${dayChips(S.prefs.gymDays)}`}</div>${coachCard()}`,
    },
    ...(offered() && inAccount() ? [accountPart()] : []),
    ...(healthHere() ? [{ k: 'health', title: 'Health Connect', line: healthLine(), html: healthPage }] : []),
    {
      k: 'app', title: onIos() ? 'App' : 'App and reminders', line: appLine(),
      html: () => `<div class="card">${onIos() ? '' : '<h2>App</h2>'}
  ${canVibrate() ? switchRow('haptoggle', S.prefs.haptics !== false, 'Vibration', 'A short buzz when you log or tick a set') : ''}
  ${aiReady() || anyPhoto() ? switchRow('phototoggle', S.prefs.photos !== false, 'Keep meal photos', 'A small copy stays with each meal you log from a photo, on this phone only') : ''}
  ${S.prefs.photos === false && anyPhoto() ? `<div class="row del"><button class="ghost danger" data-act="photosdel">${isArmed('photosdel') ? 'Tap again to delete them' : 'Delete the photos kept so far'}</button></div>` : ''}
  ${switchRow('crashtoggle', crashWanted(S), ...REPORTS)}</div>
  ${onIos() ? '' : remindCard()}`,
    },
    {
      k: 'data', title: 'Your data', line: inAccount() ? 'On this phone and in your account' : iosTab() ? 'In this browser only. How to keep it safe' : 'On this phone. Back up, restore, import',
      html: () => `<div class="card dset"><h2>Backup</h2>${dataNote()}${anyPhoto() ? '<p class="note">Your meal photos are kept on this phone only. They aren’t in the backup file.</p>' : ''}
  ${iosTab() ? homeMove() : ''}
  <button class="ghost wide" data-act="export">${saveWord()}</button>${pickBackup('ghost wide', 'Restore backup')}</div>
  <div class="card dset"><h2>Export and import</h2>
  <button class="ghost wide" data-act="exportcsv">Export food log</button><p class="note">A file for Excel or Google Sheets.</p>
  <button class="ghost wide" data-act="pickfile" data-k="importcsv">Import from another app</button><p class="note">Strong, Hevy or MyFitnessPal exports.</p><input id="importcsv" type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" hidden></div>
  <div id="wipe"><div class="row del"><button class="ghost danger" data-act="wipe">${isArmed('wipe') ? 'Tap again to delete everything' : 'Delete all my data'}</button></div>
  ${isArmed('wipe') ? `<p class="warn">This can’t be undone.${inAccount() ? ' It also deletes everything in your account and on your other phones.' : ''}${asideWaits() ? ' So does a log of another account that waits on this phone for its owner.' : ''} Save a backup first if you might want it back.</p>` : ''}</div>`,
    },
    {
      k: 'about', title: 'About', line: `Version ${VERSION}, privacy, credits`,
      html: () => `<div class="card"><p class="note about-v">Cals and Reps ${esc(VERSION)}</p>
  <p class="note"><button class="link" data-act="pro">AI logging: ${inAccount() ? 'on for your account' : 'how to turn it on'}</button></p>
  <p class="note">General fitness information. Not medical advice or a medical device. <a class="about-link" href="privacy.html">Privacy policy</a></p></div>
  <div class="card"><h2>Food data and credits</h2>
  <dl class="credits"><div><dt>US food data</dt><dd>USDA FoodData Central: SR Legacy and FNDDS 2021 to 2023, public domain</dd></div>
  <div><dt>Indian recipes</dt><dd>Indian Nutrient Databank by Vijayakumar, Dubasi, Awasthi and Jaacks (<a class="about-link" href="https://doi.org/10.1016/j.cdnut.2024.103790" target="_blank" rel="noopener">their paper, 2024</a>, <a class="about-link" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), with a few dishes corrected</dd></div>
  <div><dt>Indian food tables</dt><dd>Indian Food Composition Tables 2017 (ICMR-NIN)</dd></div>
  <div><dt>Nutrient targets</dt><dd>ICMR-NIN Nutrient Requirements for Indians, 2020</dd></div>
  <div><dt>Barcodes</dt><dd>Open Food Facts (Open Database Licence)</dd></div>
  <div><dt>Barcode reader in Safari</dt><dd>zxing-wasm, <a class="about-link" href="licences.html">its licences</a></dd></div>
  <div><dt>Food pictures</dt><dd>Made with AI. They show an example of the food, not what is on your plate</dd></div>
  <div><dt>Technique videos</dt><dd>Played from YouTube, they belong to their creators</dd></div>
  <div><dt>Drawings of sports</dt><dd>Phosphor Icons, <a class="about-link" href="licences.html">their licence</a></dd></div>
  <div><dt>Typefaces</dt><dd>Google Sans Flex, the figures of Red Hat Display and the rupee sign of Figtree, <a class="about-link" href="licences.html">their licence</a></dd></div></dl></div>`,
    },
  ]; // prettier-ignore
}
const partNow = () => parts().find((x) => x.k === inner());
const setRow = (x: Part) => `<a class="setrow" href="#settings?${x.k}">${SET_ICON[x.k] ?? ''}<span><b>${x.title}</b><small>${x.form && unsaved.has(x.form) ? 'Changed, not saved yet' : x.k === 'account' ? mail(x.line) : esc(withUnits(x.line))}</small></span>${goSvg}</a>`;
function settingsList() {
  const all = parts();
  return `${targetSlab(S.targets, true)}
  <div class="card setlist">${all.slice(0, 4).map(setRow).join('')}</div>
  <div class="card setlist">${signRow()}${all.slice(4).map(setRow).join('')}</div>`;
}
export const vSettings = () => `<section class="wrap">${partNow()?.html() ?? settingsList()}</section>`;
/** The list and every part of it, one after the other, for tests. */
export const settingsAll = () => `<section class="wrap">${settingsList()}${parts().map((x) => x.html()).join('')}</section>`;
/** A profile form kept through a redraw (keepTyped()) still shows its own sex and works out from the targets of now. */
function keptProfile() {
  const f = $<HTMLFormElement>('#view form[data-form=profile][data-typed]'),
    t = $('#tprev');
  if (!f || !t) return;
  sexPick = (f.querySelector<HTMLElement>('[data-act=psex][aria-pressed=true]')?.dataset.k as Sex) ?? sexPick;
  showPreview(t, f);
}
/** What a screen is called on the way back to it. */
const SCREEN: Partial<Record<Tab, string>> = { today: 'Today', meals: 'Meals', train: 'Train', progress: 'Progress', dishes: 'Dishes' };
/** Settings stands beside the tabs, so its header leads back to the screen it was opened from, where the gear was. */
export const settingsHead = () => {
  const from = beforeSettings(),
    part = partNow();
  if (part) return { title: part.title, extra: `<a class="pill glass back" href="#settings">${backSvg}<span class="sr">Back to </span>Settings</a>` };
  return { title: 'Settings', extra: `<a class="pill glass back" href="#${from}">${backSvg}<span class="sr">Back to </span>${SCREEN[from] ?? 'Today'}</a>` };
};
/** After Settings is drawn: what was typed and not saved goes back into its form, and the keyboard goes with the part. */
let partWas = '';
function settingsDrawn() {
  const v = $('#view')!,
    here = [...unsaved.values()].filter((f) => v.querySelector(`form[data-form="${f.dataset.form}"]`));
  putBack(v, here);
  for (const f of here) unsaved.delete(f.dataset.form!);
  keptProfile();
  const now = partNow()?.k ?? '';
  if (now === partWas) return;
  const h = now ? $('#ttitle') : $(`.setrow[href="#settings?${partWas}"]`);
  if (now && h) h.tabIndex = -1;
  h?.focus({ preventScroll: true });
  partWas = now;
}
leavers.push(() => (partWas = ''));
view('settings', vSettings, settingsDrawn, settingsHead);
partOf.settings = () => partNow()?.k ?? '';

// ---------- restore a backup ----------
/** The backup just picked, already through migrate(), kept until the person says yes or closes the sheet. */
let restoring: State | null = null;
sheetClosers.push(() => (restoring = null));

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** "It has food on 62 days, 18 workouts and 35 weigh-ins, logged up to 3 Dec." */
function backupLine(b: BackupSummary) {
  const food = b.foodDays ? `food on ${count(b.foodDays, 'day')}` : 'no food';
  const lifts = b.workouts ? count(b.workouts, 'workout') : 'no workouts';
  // A non-breaking hyphen keeps "weigh-ins" on one line.
  const kg = b.weighIns ? count(b.weighIns, 'weigh\u2011in') : 'no weigh\u2011ins';
  const upTo = b.lastDay ? `, logged up to ${nice(b.lastDay, b.lastDay.slice(0, 4) !== today().slice(0, 4))}` : '';
  return `It has ${food}, ${lifts} and ${kg}${upTo}.`;
}

sheetView('restore', () => {
  const b = backupSummary(restoring ?? defaultState()),
    // From the welcome there is nothing on this phone yet that it could replace.
    fresh = !S.profile;
  return {
    title: 'Restore this backup?',
    body: `<p>${esc(backupLine(b))}${fresh ? '' : ` Restoring it replaces everything on this phone${b.lastDay ? ', including anything logged since then' : ''}.`}</p>${signedInHere() ? '<p class="warn">You’re signed in, so it also replaces everything in your account and on your other phones.</p>' : ''}
    <div class="row" style="margin-top:16px"><button class="btn" data-act="restoreok">Restore backup</button><button class="ghost" data-act="closesheet">${fresh ? 'Not now' : 'Keep what I have'}</button></div>`,
  };
});

// ---------- error reports ----------
/** The answer to whether this phone may send error reports, from the question or the switch: it counts at once. */
function answerReports(yes: boolean) {
  asked = false;
  S.prefs.crash = yes;
  letCrashReports(yes);
  save();
}
/** The question is on the screen, and closing it is an answer. */
let asked = false;
/**
 * The question for who was never asked: they started before the welcome asked, or restored a backup on a new phone. It
 * comes once, with the first screen, and never over a workout. A sheet that is only closed is a no.
 */
export function askReports(can = canReport()) {
  if (!can || !S.profile || S.prefs.crash !== undefined || S.active || sheet || tab !== 'today') return;
  asked = true;
  openSheet('reports');
}
/** Takes the question away without an answer, so that it is asked at another start: the app itself wants the screen. */
export function reportsLater() {
  asked = false;
  if (sheet === 'reports') closeSheet();
}
adopted.push(() => S.prefs.crash !== undefined && reportsLater());
sheetView('reports', () => ({
  title: 'Send error reports?',
  body: `<p>If something in the app fails, a report tells us what broke and which screens you had open, so we can fix it. It never holds your food, weight or name, and you can change this in Settings.</p>
    <p class="note" style="margin-top:10px"><a class="about-link" href="privacy.html">Privacy policy</a></p>
    <div class="row" style="margin-top:16px"><button class="btn" data-act="reports" data-k="yes">Send reports</button><button class="btn" data-act="reports" data-k="no">Don’t send</button></div>`,
}));
sheetClosers.push((closed) => {
  if (closed === 'reports' && asked) answerReports(false);
});
act({
  reports(k) {
    answerReports(k === 'yes');
    haptic('tap');
    closeSheet();
  },
});

/** A file whose weights have no unit, waiting for the person to say which it is. */
let asking: { text: string; weight: number; name: string } | null = null;
sheetClosers.push(() => (asking = null));
sheetView('importunit', () => ({
  title: 'Kilograms or pounds?',
  body: `<p>Your file does not say which unit its weights are in. The heaviest is <b>${esc(String(asking?.weight ?? ''))}</b>, for ${esc(asking?.name ?? '')}.</p>
    <div class="row" style="margin-top:16px"><button class="btn" data-act="importas" data-k="kg">Kilograms</button><button class="btn" data-act="importas" data-k="lb">Pounds</button></div>`,
}));
act({
  importas(k) {
    const text = asking?.text;
    closeSheet();
    if (text) void importFile(text, k === 'lb' ? 'lb' : 'kg').catch(() => refuse('Couldn’t read that file'));
  },
});

// ---------- live target preview ----------
/** The save button of a Settings form turns solid once something in the form has changed. */
function markDirty(f: HTMLFormElement | null) {
  if (f && ['profile', 'targets', 'goals'].includes(f.dataset.form ?? '')) f.querySelector('.savebtn')?.classList.add('dirty');
}
document.addEventListener('input', (e) => {
  const t = e.target as HTMLElement;
  const f = t.closest('form');
  markDirty(f);
  // The ft and in boxes keep the cm box up to date, so reading the profile and saving never change.
  if (f && (t.id === 'hft' || t.id === 'hin')) f.querySelector<HTMLInputElement>('input[name=height]')!.value = cmFromBoxes($<HTMLInputElement>('#hft', f)!.value, $<HTMLInputElement>('#hin', f)!.value);
  if (f?.dataset.form === 'welcome') sayLose(f); // the target itself is drawn as its step opens
  if (f?.dataset.form === 'profile') {
    const el = $('#tprev');
    if (el) showPreview(el, f);
  }
});

/** Sets a plan choice: the hidden input, the pressed button, then the same preview update typing gives. */
function pickPlan(el: HTMLElement, name: string, k: string) {
  const f = el.closest('form');
  if (!f) return;
  haptic('tap');
  el.parentElement!.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
  const h = f.querySelector<HTMLInputElement>(`input[type=hidden][name=${name}]`);
  if (h) h.value = k;
  f.dispatchEvent(new Event('input', { bubbles: true }));
}

act({
  pdiet(k, el) {
    const d = DIETS.find((x) => x.v === k);
    if (!d) return;
    pressOnly(el, k);
    if (!S.profile) {
      dietPick = d.v;
      return;
    }
    // Diet only changes which dishes Meals shows, so it is kept at once and the targets are left as they are.
    S.profile.diet = d.v;
    save();
    toast(`Meals now shows ${d.v === 'jain' ? d.label : d.label.toLowerCase()} dishes`);
  },
  signin() {
    const w = wanted();
    noteThen({ hash: location.hash || '#today', ...w });
    openSheet('signin');
    // What the next tap needs is on its way while the sheet is read.
    void account().catch(() => {});
    if (!isNative() && !$('link[data-g]')) document.head.insertAdjacentHTML('beforeend', '<link data-g rel="preconnect" href="https://accounts.google.com">');
  },
  async signinok() {
    const had = !!S.profile;
    closeSheet();
    if (!sayHello('Opening Google')) toast('Opening Google');
    const r = await account()
      .then((m) => m.signIn(signedIn))
      .catch((e: unknown) => (reportError(e), 'Couldn’t sign in with Google. Try again.'));
    if (r === 'redirect') return;
    if (r !== 'ok') return takeThen(), notSignedIn(r);
    caughtUp(had);
    carryOn();
  },
  syncnow() {
    // Another window of the website has signed in, and this one has not begun yet.
    if (syncRunning()) void syncNow();
    else void account().then((m) => m.resumeSync());
  },
  /** On the welcome nothing is on this phone yet that would have to be kept or removed. */
  async wzout() {
    const r = await (await account()).signOut(false);
    if (r !== 'ok') return refuse(r);
    haptic('tap');
    // Back to the way in, with nothing typed: it may have been somebody else.
    document.body.dataset.tab = '';
    render(true);
    toast('Signed out');
  },
  signout() {
    stays = null;
    openSheet('signout');
  },
  whoseaside: () => whoIs('aside'),
  whoseadd: () => whoIs('add'),
  signoutclear: () => void doSignOut(),
  async delacct() {
    if (!arm('delacct', drawTab('settings', '[data-act="delacct"]'))) return;
    const r = await (await account()).deleteAccount();
    if (r !== 'ok') return refuse(r);
    render(true);
    toast('Account deleted. This phone keeps its copy.');
  },
  pmove(k, el) {
    if (!MOVES.includes(k as Move)) return;
    const m = k as Move;
    pressOnly(el, k);
    if (!S.profile) {
      // On the welcome: walking needs no days; home and gym pick theirs.
      movePick = m;
      const days = document.getElementById('wdays');
      if (days) {
        days.hidden = m === 'walk';
        days.querySelector('h2')!.textContent = daysTitle(m);
      }
      return;
    }
    S.prefs.move = m;
    planForMove(m);
    const protein = followMove();
    save();
    render(true);
    toast(`Train is now set up for ${m === 'gym' ? 'the gym' : MOVE_LABEL[m].toLowerCase()}${protein ? `, and your protein target is ${protein} g` : ''}`);
  },
  pactivity(k, el) {
    pickPlan(el, 'activity', k);
  },
  ppace(k, el) {
    pickPlan(el, 'pace', k);
  },
  /** cm / ft and in. Only the boxes shown change; the cm box always holds the real height. */
  hunit(k, el) {
    const ftin = k === 'ftin';
    const f = el.closest('form')!;
    pressOnly(el, k);
    S.prefs.heightUnit = ftin ? 'ftin' : 'cm';
    save();
    const cm = f.querySelector<HTMLInputElement>('input[name=height]')!;
    const ft = f.querySelector<HTMLInputElement>('#hft')!;
    const inch = f.querySelector<HTMLInputElement>('#hin')!;
    if (ftin) {
      const fi = cmToFtIn(num(cm.value) ?? 0);
      ft.value = fi ? String(fi.ft) : '';
      inch.value = fi && fi.inch ? String(fi.inch) : '';
    }
    f.querySelector<HTMLElement>('.hcm')!.hidden = ftin;
    f.querySelector<HTMLElement>('.hfi')!.hidden = !ftin;
    ft.disabled = inch.disabled = !ftin;
    ft.required = ftin;
    for (const [a, v] of [['required', ''], ['min', '120'], ['max', '230']] as const) {
      if (ftin) cm.removeAttribute(a);
      else cm.setAttribute(a, v);
    }
    if (f.dataset.form === 'welcome') return fx((m) => m.dials(f));
    const t = $('#tprev');
    if (t) showPreview(t, f);
  },
  coachset(k) {
    if (k !== 'f' && k !== 'm') return;
    // The one that fits the profile needs no word of its own: it goes on following it.
    if (k === (S.profile?.sex ?? 'm')) delete S.prefs.coach;
    else S.prefs.coach = k;
    haptic('tap');
    save();
    render(true);
  },
  psex(k, el) {
    sexPick = k as Sex;
    pressOnly(el, k);
    el.closest('form')?.dispatchEvent(new Event('input', { bubbles: true })); // the same update as typing gives
  },
  /** Swaps your own targets for the ones the profile works out to, on purpose, and saves the profile with them. */
  userecalc(_k, el) {
    const f = el.closest('form');
    if (!f) return;
    const p = readProfile(f);
    if (typeof p === 'string') return refuse(p, spotOf(p) ? f.querySelector<HTMLElement>(spotOf(p)!) : wrongBox(f));
    const box = $('#tprev');
    if (!arm('userecalc', () => box && showPreview(box, f))) return;
    keepProfile(p);
    setTargets(S, calculatedTargets(atNow(p), trains()), today());
    delete f.dataset.typed; // saved
    save();
    render(true);
    toast(`Profile saved. Your target is now ${fmt(S.targets.kcal)} calories.`);
  },
  /** One more of a food on the start page. The first tap may be before the code that moves it is there. */
  onemore: (k) => void (welcomeFx().then((m) => oneMore(k, m.hop), () => oneMore(k))),
  wstep: (k, el) => toStep(el.closest('form') as HTMLFormElement, +k),
  wcrash(_k, el) {
    wCrash = !wCrash;
    haptic('tap');
    el.setAttribute('aria-pressed', String(wCrash));
  },
  tday(k, el) {
    const list = S.profile ? S.prefs.gymDays : wDays;
    const i = list.indexOf(+k);
    if (i >= 0) list.splice(i, 1);
    else list.push(+k);
    list.sort();
    el.setAttribute('aria-pressed', String(i < 0));
    haptic('tap');
    if (S.profile) save();
  },
  phototoggle() {
    if (S.prefs.photos === false) delete S.prefs.photos;
    else S.prefs.photos = false;
    haptic('tap');
    save();
    render(true);
  },
  photosdel() {
    if (!arm('photosdel', drawTab('settings', '[data-act="photosdel"]'))) return;
    deletePhotos();
    save();
    render(true);
    toast('Meal photos deleted');
  },
  crashtoggle() {
    answerReports(!crashWanted(S));
    haptic('tap');
    render(true);
  },
  haptoggle() {
    S.prefs.haptics = S.prefs.haptics === false;
    setHaptics(S.prefs.haptics);
    if (S.prefs.haptics) haptic('tap');
    save();
    render(true);
  },
  async export() {
    try {
      const r = await saveText(`cals-and-reps-backup-${today()}.json`, JSON.stringify(S, null, 1), 'application/json');
      if (r === 'downloaded') toast('Backup downloaded');
    } catch (e) {
      reportError(e);
      toast('Couldn’t save the backup. Try again.');
    }
  },
  async exportcsv() {
    const n = Object.values(S.days).reduce((a, d) => a + d.e.length, 0);
    if (!n) return refuse('Nothing logged yet');
    try {
      // The byte-order mark makes Excel read the file as UTF-8.
      const r = await saveText(`cals-and-reps-food-log-${today()}.csv`, '\ufeff' + (await import('../export')).foodLogCsv(S.days), 'text/csv');
      if (r === 'downloaded') toast('Food log downloaded');
    } catch (e) {
      reportError(e);
      toast('Couldn’t save the food log. Try again.');
    }
  },
  /** Opens a file picker from a real button: a label around a hidden input cannot be reached with a keyboard or a switch. */
  pickfile(k) {
    const i = document.getElementById(k);
    if (i instanceof HTMLInputElement && i.type === 'file') i.click();
  },
  /** "Restore backup" in the sheet: the backup the person was shown replaces this phone's data, as before. */
  async restoreok() {
    const next = restoring;
    closeSheet();
    if (!next) return;
    // Health Connect is allowed for one phone, so a backup neither connects this one nor disconnects it. Nor does
    // it say yes to error reports here: that is asked on each phone.
    if (S.prefs.health) next.prefs.health = true;
    else delete next.prefs.health;
    delete next.hc; // what the backup does not have of the last 30 days is offered once more
    if (S.prefs.crash !== undefined) next.prefs.crash = S.prefs.crash;
    else if (next.prefs.crash) delete next.prefs.crash;
    replaceState(next);
    await flushSave();
    haptic('success');
    toast('Backup restored');
    go('today');
  },
  wipe() {
    if (!arm('wipe', drawTab('settings', '#wipe'))) return;
    void clearPhone().then(() => {
      toast('All data deleted');
      go('welcome');
    });
  },
});

/** Adds the workouts or meals in another app's file, once the unit of its weights is known. */
async function importFile(text: string, unit?: 'kg' | 'lb') {
  // Loaded on first use: most people never import.
  const { applyImport, dropImport, keepable, newIn, readImport } = await import('../importcsv');
  const all = readImport(text, unit);
  if (!all) return refuse('That file is not a Strong, Hevy or MyFitnessPal export');
  if (all.ask) {
    asking = { text, ...all.ask };
    return openSheet('importunit');
  }
  const { r, old } = keepable(S, all, today());
  const what = r.kind === 'MyFitnessPal' ? 'meal' : 'workout';
  const fresh = newIn(S, r);
  const { added, skipped } = applyImport(S, r);
  if (!added && !skipped) return refuse(old ? 'Everything in that file is more than 13 months old' : `Couldn’t find any ${what}s in that file`);
  await flushSave();
  render(true);
  const undo = () => {
    dropImport(S, fresh);
    save();
    render(true);
  };
  // Food logs are kept for 13 months, so older meals would go at the next start: they are left out, and said to be.
  const left = old ? `. ${old} more than 13 months old left out` : '';
  if (added) haptic('success');
  if (added) toast(`Imported ${added} ${what}${added === 1 ? '' : 's'} from ${r.kind}${skipped ? `, ${skipped} already here` : ''}${left}`, { undo });
  else toast(`Nothing new: ${skipped} ${what}${skipped === 1 ? ' was' : 's were'} already here`);
}

document.addEventListener('change', async (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'hft') {
    // "5.9" is taken as 5 ft 9 in, and the boxes say so.
    const inch = $<HTMLInputElement>('#hin')!,
      two = splitFeet(t.value, inch.value);
    if (two) [t.value, inch.value] = [two.ft, two.inch];
    return;
  }
  if (t.id === 'importcsv' && t.files?.[0]) {
    const file = t.files[0];
    t.value = '';
    if (file.size >= 20_000_000) return refuse('That file is too large to be an export from one of these apps');
    try {
      await importFile(await file.text());
    } catch {
      refuse('Couldn’t read that file');
    }
    return;
  }
  if (t.id !== 'importf' || !t.files?.[0]) return;
  const file = t.files[0];
  t.value = '';
  try {
    const d = JSON.parse(await file.text());
    if (!isValidBackup(d)) throw new Error('bad');
    restoring = migrate(d);
  } catch {
    return refuse('That file is not a Cals and Reps backup');
  }
  // Nothing changes until the person has seen what the file holds and said yes (restoreok).
  openSheet('restore');
});

forms({
  welcome(f) {
    if (wStep < 4) return toStep(f, wStep + 1); // Go on the keyboard: Continue
    const p = readProfile(f);
    if (typeof p === 'string') return refuse(p, spotOf(p));
    if (!dietPick || !movePick) return refuse(habitIssue(), spotOf(habitIssue()));
    applyWelcome(p, dietPick, wCrash);
    letCrashReports(wCrash);
    save();
    haptic('success');
    wentElsewhere.yes = false;
    go('today');
  },
  profile(f) {
    const p = readProfile(f);
    if (typeof p === 'string') return refuse(p, spotOf(p));
    keepProfile(p);
    const before = S.targets;
    setTargets(S, profileTargets(before, atNow(p), trains()), today()); // your own targets (typed in or from a check-in) stay
    save();
    render(true);
    haptic('success');
    toast(S.targets.custom ? 'Profile saved. Your own targets are kept.' : S.targets.kcal !== before.kcal ? `Profile saved. Your target is now ${fmt(S.targets.kcal)} calories.` : S.targets.protein !== before.protein ? `Profile saved. Your protein target is now ${fmt(S.targets.protein)} g.` : 'Profile saved');
  },
  targets(f) {
    const d = new FormData(f);
    const g = (k: string) => {
      const v = num(d.get(k));
      return v == null ? null : Math.round(v);
    };
    const t = { kcal: g('kcal'), protein: g('protein'), carbs: g('carbs'), fat: g('fat'), fibre: g('fibre') };
    const problem = checkCustomTargets(t, S.profile?.sex ?? 'm');
    if (problem) return refuse(problem);
    setTargets(S, { kcal: t.kcal!, protein: t.protein!, carbs: t.carbs!, fat: t.fat!, fibre: t.fibre!, custom: true }, today());
    save();
    render(true);
    haptic('success');
    toast('Targets saved');
  },
  goals(f) {
    const d = new FormData(f);
    const problem = saveDailyGoals(S.prefs, String(d.get('water') || ''), String(d.get('steps') || ''));
    if (problem) return refuse(problem, `[name="${problem === WATER_GOAL_HELP ? 'water' : 'steps'}"]`);
    save();
    render(true);
    haptic('success');
    toast('Daily goals saved');
  },
});
