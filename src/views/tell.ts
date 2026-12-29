import { AiError, aiReady, askWorkout, fitSaid, wakeAi } from '../ai';
import { act, closeSheet, drawSheet, forms, newDay, openSheet, partOf, renderSheet, save, sheet, sheetClosers, sheetDay, sheetView, toast } from '../app';
import { pill, refuse } from '../feedback';
import { saysWorkout } from '../data/names';
import { EDIT_DAYS_BACK } from '../entryedit';
import { forDayLabel, pickedDay } from '../foodlog';
import { aura } from '../glass';
import { inProgress } from '../logic';
import { muscleGroups } from '../muscles';
import { joinNames } from '../names';
import { haptic } from '../native';
import { exOf, isBodyweight, programme, setsText } from '../session';
import type { SetRow } from '../state';
import { daySaid, inKilos, lastKg, likelyDay, looksOff, missing, saveTold, tellIssue, tellRows, tellSaid, type TellMove, type TellOther } from '../tell';
import { $, addDays, esc, fmt, num, today } from '../util';
import { openPro } from './pro';
import { sportIcon } from './sporticons';
import { exThumb } from '../illustrations';
import { showDone } from './train';
import { openTrain } from './traindays';

// "Tell it your workout" on Train: what was done, typed or said to the keyboard, comes back as exercises with their sets. Nothing is saved
// before it was looked at, and what was not said is asked for, never guessed (owner, 28 December 2026).

const T = {
  mode: 'ask' as 'ask' | 'thinking' | 'check' | 'error',
  date: '',
  /** The day is picked from the calendar, neither today nor yesterday. */
  other: false,
  /** The person chose the day: by tapping one, or by opening this on an earlier day. Then the words do not. */
  picked: false,
  text: '',
  fix: '',
  fixes: [] as string[],
  moves: [] as TellMove[],
  others: [] as TellOther[],
  /** The exercise that is open to be changed, or -1. */
  open: -1,
  /** The workout of the plan it was, or null. */
  day: null as string | null,
  note: '',
  msg: '',
  code: '' as AiError['code'] | '',
  sample: false,
};
let run = 0;
newDay.push((was, left) => (T.date = sheetDay(T.date, was, left)));
const EXAMPLES = ['Squats 50 kg 4 sets of 6, leg press 100 kg 3 sets of 12', '3 sets of 15 push-ups and a 1 minute plank', 'Deadlift 80 kg 5, 5, 4, then 20 min on the bike'];

/** Neither today nor yesterday, which have a button each. */
const farDay = (d: string) => d < addDays(today(), -1);

export function openTell(date = today()) {
  run++;
  Object.assign(T, { mode: 'ask', date, other: farDay(date), picked: date !== today(), text: '', fix: '', fixes: [], moves: [], others: [], open: -1, day: null, note: '', msg: '', code: '' });
  openSheet('tell');
  wakeAi();
  setTimeout(() => $<HTMLTextAreaElement>('#tlt')?.focus(), 120);
}

const minus = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>',
  plus = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>',
  chev = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  send = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';

function dayPart() {
  const t = today(),
    y = addDays(t, -1),
    chip = (k: string, name: string, on: boolean) => `<button type="button" class="chip" data-act="tellday" data-k="${k}" aria-pressed="${on}">${name}</button>`;
  return `<div id="tlday"><div class="chips wrapc" role="group" aria-label="Day">${chip('0', 'Today', !T.other && T.date === t)}${chip('1', 'Yesterday', !T.other && T.date === y)}${chip('2', 'Other day', T.other)}</div>${T.other ? `<label class="tlother">Date<input id="tldate" type="date" value="${esc(T.date)}" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}"></label>` : ''}</div>`;
}

const askBody = () => `${dayPart()}
  <label class="sr" for="tlt">What did you do?</label>
  <textarea id="tlt" class="aitext" maxlength="500" rows="4" placeholder="Type or say what you did">${esc(T.text)}</textarea>
  <div class="chips aiex" role="group" aria-label="Examples">${EXAMPLES.map((e, i) => `<button class="chip" data-act="tellex" data-k="${i}">${esc(e)}</button>`).join('')}</div>
  <button class="btn wide aigo" data-act="tellask">Read my workout</button>
  <p class="note" style="margin-top:12px">Say the exercise, the weight and the reps, in any order.</p>
  <p class="note" style="margin-top:10px">Only your words go to the AI, never your name or body weight.</p>`;

const thinkingBody = () => `<div class="aithink" role="status" aria-live="polite"><p class="aiquote">“${esc(T.fix.trim() || T.text)}”</p>
  ${pill('Reading your workout')}
  ${[72, 54, 64].map((w) => `<div class="skel"><i style="width:44px"></i><span><i style="width:${w}%"></i><i style="width:${w - 22}%"></i></span></div>`).join('')}</div>`;

const errorBody = () => `<div class="aierr"><p class="warn" role="alert">${esc(T.msg)}</p>
  <div class="row" style="margin-top:12px">${['limit', 'pro', 'off'].includes(T.code) ? '' : '<button class="btn" data-act="tellask">Try again</button>'}<button class="ghost" data-act="tellback">Change the words</button></div></div>`;

const setsOf = (m: TellMove) => (m.sets.length ? setsText(m.sets, m.timed) : 'No sets');
const kept = () => T.moves.filter((m) => m.keep);
/** Whether what gets saved is a workout, as Progress counts them. A walk or a sport alone is none, and the button must not say it is. */
const isGym = () => {
  const os = T.others.filter((o) => o.keep);
  return !!kept().length || !os.length || os.some((o) => saysWorkout(o.name));
};
const nSets = () => kept().reduce((a, m) => a + m.sets.length, 0);
const nOf = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What the exercises came to: the sets, what was lifted and the muscles that got most of it. */
function sumHtml() {
  const ms = kept(),
    os = T.others.filter((o) => o.keep),
    kg = ms.reduce((a, m) => a + (m.timed ? 0 : m.sets.reduce((b, x) => b + (+x.kg || 0) * (+x.r || 0), 0)), 0),
    by = new Map<string, number>();
  for (const m of ms) for (const [g, f] of Object.entries(muscleGroups(exOf(m.k).m))) by.set(g, (by.get(g) ?? 0) + (f as number) * m.sets.length);
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([g]) => `<b>${esc(g.toLowerCase())}</b>`),
    parts = [kg ? `<b>${fmt(kg)}&nbsp;kg</b> in total` : '', top.length ? `mostly ${top.join(' and ')}` : ''].filter(Boolean).join(', '),
    // A walk without its minutes cannot be saved, a lift without its weight can.
    late = os.filter((o) => !o.min).length,
    ask = ms.filter(missing).length + late,
    walks = os.filter((o) => !saysWorkout(o.name)).length,
    what = [nOf(ms.length, 'exercise'), walks ? (walks === 1 ? '1 walk or sport' : `${walks} walks and sport`) : ''].filter(Boolean),
    says = ask ? `${ask === 1 ? 'One thing is' : `${ask} things are`} missing. Add ${ask === 1 ? 'it' : 'them'} below${late ? '' : ', or save without'}.` : parts && parts[0].toUpperCase() + parts.slice(1);
  return `<div class="akt"><h3>This workout</h3><small class="num">${esc(joinNames(what))}</small></div>
  <div class="akmain"><p class="hnum num"><span class="big">${nSets()}</span><small> set${nSets() === 1 ? '' : 's'}</small></p></div>
  ${says && `<p class="akmacl num tlsum">${says}</p>`}`;
}

/** Which workout of the plan it was, so that the next one moves on. */
function dayHtml() {
  const p = programme();
  if (!kept().length) return '';
  const days = [...p.order].sort((a, b) => Number(b === T.day) - Number(a === T.day)),
    chip = (k: string, name: string, on: boolean) => `<button type="button" class="chip" data-act="tellwhich" data-k="${esc(k)}" aria-pressed="${on}">${esc(name)}</button>`,
    none = chip('', 'Not from my plan', !T.day);
  return `<h3 class="eh">Which workout was it?</h3><div class="chips aiex" role="group" aria-label="Which workout was it?">${T.day ? '' : none}${days.map((d) => chip(d, p.s[d].n, d === T.day)).join('')}${T.day ? none : ''}</div>`;
}

/** What is asked or doubted about an exercise, under its name. */
function askHtml(m: TellMove, i: number) {
  if (!m.keep) return '';
  const what = missing(m),
    last = what === 'kg' ? lastKg(m.k) : null;
  if (what)
    return `<div class="tlq"><p id="tlq${i}">You didn’t say the ${what === 'kg' ? 'weight. How much was it?' : m.timed ? 'time. How many seconds was it?' : 'reps. How many was it?'}</p><div class="row"><input data-tl="${i}|all|${what}" type="text" inputmode="decimal" autocomplete="off" maxlength="7" placeholder="${what === 'kg' ? 'kg' : m.timed ? 'Seconds' : 'Reps'}" aria-labelledby="tlq${i}">${last ? `<button type="button" class="ghost" data-act="telllast" data-k="${i}">Same as last time, ${last}&nbsp;kg</button>` : ''}</div></div>`;
  if (m.unit) return `<div class="tlq"><p>Was that ${m.worked} kg or ${m.worked} pounds?</p><div class="row">${(['kg', 'pounds'] as const).map((u) => `<button type="button" class="ghost" data-act="tellunit" data-k="${i}|${u}">${m.worked}&nbsp;${u}</button>`).join('')}</div></div>`;
  const off = looksOff(m) || (m.worked ? `${m.worked} kg is not in your words. Is it right?` : '');
  return off ? `<p class="tlq">${esc(off)}</p>` : '';
}

function setsHtml(m: TellMove, i: number) {
  const n = exOf(m.k).n;
  return `<div class="tlsets"><div class="tlstep"><span class="num">${nOf(m.sets.length, 'set')}</span><button type="button" class="ghost" data-act="tellset" data-k="${i}|-1" aria-label="One set fewer of ${esc(n)}"${m.sets.length > 1 ? '' : ' disabled'}>${minus}</button><button type="button" class="ghost" data-act="tellset" data-k="${i}|1" aria-label="One set more of ${esc(n)}"${m.sets.length < 20 ? '' : ' disabled'}>${plus}</button></div>
  <div class="sets"><div class="set seth"><span></span><span>${m.timed || isBodyweight(m.k) || m.k.startsWith('u:') ? 'kg, if any' : 'kg'}</span><span>${m.timed ? 'Seconds' : 'Reps'}</span></div>${m.sets
    .map((x, j) => `<div class="set"><span class="num">${j + 1}</span><input aria-label="Set ${j + 1} weight" type="text" inputmode="decimal" autocomplete="off" maxlength="7" value="${x.kg}" data-tl="${i}|${j}|kg"><input aria-label="Set ${j + 1} ${m.timed ? 'seconds' : 'reps'}" type="text" inputmode="numeric" autocomplete="off" maxlength="5" value="${x.r}" data-tl="${i}|${j}|r"></div>`)
    .join('')}</div><button type="button" class="link" data-act="tellkeep" data-k="${i}">Leave this out</button></div>`;
}

function moveRow(m: TellMove, i: number) {
  const n = exOf(m.k).n,
    open = T.open === i && m.keep;
  return `<li class="akrow${m.keep ? '' : ' off'}" id="tlr${i}"><button class="akhd" data-act="tellopenrow" data-k="${i}" aria-expanded="${open}">${exThumb(m.k, n)}<span class="akn"><b>${esc(n)}</b><small class="num" id="tls${i}">${m.keep ? esc(setsOf(m)) : 'Left out. Tap to put it back'}</small></span><span class="akk num"><b id="tln${i}">${m.sets.length}</b><small>set${m.sets.length === 1 ? '' : 's'}</small><i class="akch">${chev}</i></span></button><div id="tla${i}">${askHtml(m, i)}</div>${open ? setsHtml(m, i) : ''}</li>`;
}
const otherSays = (o: TellOther) => (o.keep && !o.min ? '<span class="tlq">How long was it?</span>' : saysWorkout(o.name) ? 'Logged in minutes' : 'Walk or sport');
const otherRow = (o: TellOther, i: number) => `<li class="akrow${o.keep ? '' : ' off'}"><div class="akhd tlact">${sportIcon(o.name)}<span class="akn"><b>${esc(o.name)}</b><small id="tlo${i}">${otherSays(o)}</small></span><label class="tlmin"><span class="sr">Minutes of ${esc(o.name.toLowerCase())}</span><input data-tl="${i}|act|min" type="text" inputmode="numeric" autocomplete="off" maxlength="3" value="${o.min}"${o.keep ? '' : ' disabled'}><small>min</small></label></div><button type="button" class="link tlout" data-act="tellact" data-k="${i}">${o.keep ? 'Leave this out' : 'Put it back'}</button></li>`;

const saveHtml = () => {
  const min = T.others.reduce((a, o) => a + (o.keep ? +o.min || 0 : 0), 0);
  return `<span>${isGym() ? 'Save workout' : 'Save'}</span>${nSets() ? `<span class="num">${nOf(nSets(), 'set').replace(' ', '&nbsp;')}</span>` : min ? `<span class="num">${min}&nbsp;min</span>` : ''}`;
};
const nothing = () => !T.moves.length && !T.others.length;
function checkBody() {
  const fix = `<form class="akfix" data-form="tellfix" novalidate><label for="tlfix">${nothing() ? 'What did you do?' : 'Not right? Tell the AI what to change'}</label><div class="akask"><input id="tlfix" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="${nothing() ? 'e.g. Bench 40 kg, 3 sets of 8' : kept().length ? 'e.g. The pulldown was 40 kg' : 'e.g. It was 45 minutes'}" value="${esc(T.fix)}"><button class="akgo" aria-label="Ask again">${send}</button></div></form>`;
  if (nothing()) return `<p class="note aknote">${esc(T.note || 'No exercise was found in that.')}</p>${fix}`;
  return `${kept().length ? `<section class="card akbill" id="tlsum" aria-label="This workout">${sumHtml()}</section>` : ''}
  ${T.note ? `<p class="note aknote">${esc(T.note)}</p>` : ''}<div id="tlwhich">${dayHtml()}</div>
  <ul class="aklist tlist" aria-label="Exercises, tap one to change it">${T.moves.map(moveRow).join('')}${T.others.map(otherRow).join('')}</ul>${fix}
  <h3 class="eh">Day</h3>${dayPart()}
  <div class="akfoot"><button class="btn wide akadd" id="tladd" data-act="tellsave">${saveHtml()}</button></div>`;
}

export function tellSheet() {
  aura(T.mode === 'thinking');
  const title = { ask: 'What did you do?', thinking: 'What did you do?', check: isGym() ? 'Check your workout' : 'Check what you did', error: 'That didn’t work' }[T.mode];
  // The day stands at the end of the check screen: one that is not today is said at the top as well.
  return { title, sub: (T.mode === 'check' && !nothing() && forDayLabel(T.date || today(), today())) || undefined, body: { ask: askBody, thinking: thinkingBody, check: checkBody, error: errorBody }[T.mode]() };
}
partOf.tell = () => T.mode;
sheetView('tell', tellSheet);

/** Words for a workout where the server's are about food: there is no search to fall back on here. */
const inTrain = (code: AiError['code'], msg: string) =>
  code === 'network' ? 'You’re offline. Your words stay here, so try again with a connection.' : code === 'server' ? 'The AI didn’t answer. Try again.' : msg.replace(/\s*Search works[^.]*\.?/, '').replace(', or search instead', '');

async function ask() {
  const fix = T.fix.trim();
  if (!T.text.trim() && !fix) return refuse('Type what you did', '#tlt');
  const mine = ++run,
    again = !!fix && !nothing(),
    said = fitSaid(T.text, ...T.fixes, fix);
  haptic('tap');
  T.mode = 'thinking';
  renderSheet();
  try {
    const r = await askWorkout(said, again ? tellSaid(T.moves, T.others) : '');
    if (mine !== run || sheet !== 'tell') return;
    const rows = tellRows(r, said),
      named = T.picked ? null : daySaid(said);
    if (named) Object.assign(T, { date: named, other: farDay(named) });
    Object.assign(T, { ...rows, mode: 'check', open: rows.moves.length === 1 ? 0 : -1, note: r.note, day: again && T.day ? T.day : likelyDay(rows.moves), fixes: fix ? [...T.fixes, fix] : T.fixes, fix: '' });
    haptic('success');
  } catch (e) {
    if (mine !== run || sheet !== 'tell') return;
    const x = e instanceof AiError ? e : new AiError('server', '');
    Object.assign(T, { mode: 'error', code: x.code, msg: inTrain(x.code, x.message) });
    haptic('warning');
  }
  renderSheet();
}

/** Draws what follows from a number that was typed, and leaves the box alone. */
function follow(i: number, asked = true) {
  const m = T.moves[i],
    set = (id: string, html: string) => {
      const el = document.getElementById(id);
      if (el && el.innerHTML !== html) el.innerHTML = html;
    };
  set('tlsum', sumHtml());
  set('tladd', saveHtml());
  T.others.forEach((o, n) => set(`tlo${n}`, otherSays(o)));
  if (!m) return;
  set(`tls${i}`, esc(setsOf(m)));
  set(`tln${i}`, String(m.sets.length));
  if (asked) set(`tla${i}`, askHtml(m, i));
}
/** Its weight was given or confirmed by the person: nothing is left to doubt. */
const settled = (m: TellMove) => void Object.assign(m, { worked: 0, unit: false });
const at = (k: string) => T.moves[+k.split('|')[0]];

act({
  tellopen: (k) => (aiReady() ? openTell(k || today()) : openPro({ tell: 1, date: k || today() }, 'workout')),
  tellex(k) {
    T.text = EXAMPLES[+k];
    renderSheet();
    $<HTMLTextAreaElement>('#tlt')?.focus();
  },
  tellday(k) {
    T.other = k === '2';
    T.picked = true;
    if (!T.other) T.date = addDays(today(), -k);
    haptic('tap');
    // On the check screen the day stands at the top as well.
    if (T.mode === 'check') renderSheet();
    else drawSheet('tell', '#tlday')();
  },
  tellask: () => void ask(),
  tellback() {
    T.mode = nothing() ? 'ask' : 'check';
    renderSheet();
  },
  tellwhich(k) {
    T.day = k || null;
    haptic('tap');
    drawSheet('tell', '#tlwhich')();
  },
  tellopenrow(k) {
    const m = at(k);
    if (!m) return;
    if (!m.keep) m.keep = true;
    else T.open = T.open === +k ? -1 : +k;
    renderSheet();
  },
  tellkeep(k) {
    const m = at(k);
    if (!m) return;
    m.keep = false;
    T.open = -1;
    haptic('tap');
    renderSheet();
  },
  tellact(k) {
    const o = T.others[+k];
    if (!o) return;
    o.keep = !o.keep;
    haptic('tap');
    renderSheet();
  },
  /** One set more or fewer. One taken off comes back with its numbers. */
  tellset(k) {
    const m = at(k);
    if (!m) return;
    if (k.endsWith('-1')) {
      if (m.sets.length < 2) return;
      m.gone.push(m.sets.pop()!);
    } else if (m.sets.length < 20) m.sets.push(m.gone.pop() ?? ({ ...m.sets[m.sets.length - 1] } as SetRow));
    haptic('tap');
    renderSheet();
  },
  telllast(k) {
    const m = at(k),
      kg = m && lastKg(m.k);
    if (!m || !kg) return;
    m.sets.forEach((x) => (x.kg = kg));
    settled(m);
    haptic('tap');
    renderSheet();
  },
  /** Kilos or pounds, where the words could mean either. */
  tellunit(k) {
    const m = at(k);
    if (!m?.unit) return;
    if (k.endsWith('pounds')) for (const x of [...m.sets, ...m.gone]) if (x.kg === m.worked) x.kg = inKilos(m.worked);
    settled(m);
    haptic('tap');
    renderSheet();
  },
  tellsave() {
    const wrong = tellIssue(T.moves, T.others),
      act = T.others.findIndex((o) => o.keep && !(+o.min >= 1 && +o.min <= 600));
    if (wrong) return refuse(wrong, act >= 0 && wrong.startsWith('Type how many') ? `[data-tl="${act}|act|min"]` : undefined);
    if (kept().length && inProgress() && T.day === inProgress()!.day && T.date === today()) return refuse('That workout is in progress. Finish it first, or choose “Not from my plan”.');
    const { session, acts } = saveTold(T.moves, T.others, T.date || today(), T.day);
    save();
    haptic('success');
    const day = T.date || today();
    Object.assign(T, { mode: 'ask', text: '', moves: [], others: [] });
    closeSheet();
    openTrain('day', day); // where it can be seen
    if (session) return showDone(session.id);
    toast(`${acts.map((a) => a.name).join(', ')} logged`);
  },
});
forms({
  tellfix() {
    if (!T.fix.trim()) return refuse(nothing() ? 'Type what you did' : 'Type what to change', '#tlfix');
    void ask();
  },
});

/** The way back to a workout whose sheet was closed before it was saved. */
function offerAgain() {
  const undo = () => {
    closeSheet();
    if (sheet) offerAgain();
    else openSheet('tell');
  };
  toast(`${isGym() ? 'Your workout' : 'What you did'} was not saved`, { undo, button: 'Open again' });
}
if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'tlt') T.text = t.value;
    else if (t.id === 'tlfix') T.fix = t.value;
    else if (t.id === 'tldate') T.date = pickedDay(t.value, today()) || T.date;
    if (!t.dataset?.tl) return;
    const [i, j, f] = t.dataset.tl.split('|'),
      n = num(t.value),
      v: number | '' = n == null || n <= 0 ? '' : f === 'kg' ? Math.round(n * 100) / 100 : Math.round(n) || '';
    if (j === 'act') {
      if (T.others[+i]) T.others[+i].min = v;
      return follow(-1);
    }
    const m = T.moves[+i];
    if (!m) return;
    for (const x of j === 'all' ? m.sets : [m.sets[+j]]) if (x) x[f as 'kg' | 'r'] = v;
    if (f === 'kg') settled(m); // typed by the person: right
    follow(+i, j !== 'all'); // the question stays while it is being answered
  });
  sheetClosers.push((closed) => {
    if (closed !== 'tell') return;
    if (T.mode === 'thinking') T.mode = nothing() ? 'ask' : 'check';
    if (nothing() ? T.text.trim() : T.mode === 'check' || T.mode === 'error') offerAgain();
  });
}
