// A workout, a walk or a sport that is over: its row in a list, its card on its day, and the sheet to look at it, fix it, do it again or delete it.
import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, openSheet, render, save, sheetView, toast } from '../app';
import { burnOf, burnText } from '../burn';
import { isTimed } from '../data/workouts';
import { EDIT_DAYS_BACK } from '../entryedit';
import { refuse } from '../feedback';
import { pickedDay } from '../foodlog';
import { deleteSession, inProgress, isGymSession, reopenSession, sessionName, updateActivity } from '../logic';
import { haptic } from '../native';
import { exOf, planOf, sessionSummary, timeOf, timeText } from '../session';
import type { Session } from '../state';
import { addDays, dayLabel, esc, fmt, today } from '../util';
import { exThumb } from '../illustrations';
import { bodyMap, doneSets, litBy } from './bodymap';
import { goSvg } from './exlist';
import { facts, sportIcon } from './sporticons';
import { numEms } from './todaybits';
import { setsLine } from './train';
import { showWorkout } from './traindays';

let past: string | null = null;
/** Roughly what a workout burned, where no watch measured it (src/burn.ts). */
const guess = (s: Session) => (s.kcal ? '' : burnText(burnOf(s), true));
/** Kilometres to the nearest hundred metres: a phone's own count reads 4.199999999999999. */
const km = (x: number) => `${Math.round(x * 10) / 10}&nbsp;km`;
/** "5.2 km, 310 kcal" of a workout that came with them. What was burned is only shown: it never raises the calorie target. */
const wentAndBurned = (s: Session, burned = '') => [s.km && km(s.km), s.kcal && `${fmt(s.kcal)}&nbsp;kcal${burned}`].filter(Boolean).join(', ');
const count = (n: number, one: string) => `${fmt(n)} ${one}${n === 1 ? '' : 's'}`;
const doneOf = (s: Session) => Object.values(s.ex).flat().filter((x) => x.ok).length;

/** A row that opens it: its name, and how much it was. In a list of many days the day stands under the name (`dated`). */
export function sessRow(s: Session, dated = true): string {
  const took = timeOf([s]);
  // How long it took says more than a total of kilos, and a bodyweight workout has none.
  const more = isGymSession(s) ? (took ? `${took.about ? 'about ' : ''}${took.min} min` : '') : wentAndBurned(s),
    right = `${isGymSession(s) ? count(doneOf(s), 'set') : `${s.min ?? 0} min`}${more && `<br><small>${more}</small>`}`;
  // What it burned stands on its day, where there is room for it.
  const under = [dated && dayLabel(s.date), !dated && guess(s), !dated && s.hc && 'counted by your phone'].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase());
  const pic = isGymSession(s) ? bodyMap(litBy(doneSets(s))) : sportIcon(sessionName(s));
  return `<li><button class="row sb pastw" data-act="pastw" data-k="${esc(s.id)}">${pic}<span class="pwt"><b>${esc(sessionName(s))}</b>${under && `<br><small>${under}</small>`}</span><span class="pwr"><span>${right}</span>${goSvg}</span><span class="sr">. See or fix it</span></button></li>`;
}

/** The exercises that were done in it, each with its sets on a line. One that is what the workout is called says only its sets (`title`). */
const setRows = (s: Session, title = '') =>
  planOf(s)
    .map(([k, , range]) => {
      const done = (s.ex[k] ?? []).filter((x) => x.ok);
      return done.length ? `<li class="pwx">${exThumb(k, exOf(k).n)}<span>${exOf(k).n === title ? '' : `<b>${esc(exOf(k).n)}</b>`}<span class="num">${setsLine(done, isTimed(range))}</span></span></li>` : '';
    })
    .join('');

/** A past gym workout's sets: three stats on top, then each exercise's name and its sets on a line. */
export function pastSets(s: Session) {
  const out = sessionSummary(s, [], planOf(s), s.t1 ?? Date.now()),
    took = timeOf([s]);
  const stats = [
    ['sets', String(out.sets), out.sets === 1 ? 'set' : 'sets'],
    ...(took ? [['min', String(took.min), `${took.min === 1 ? 'minute' : 'minutes'}${took.about ? ', about' : ''}`]] : []),
    ...(out.volume > 0 ? [['kg', fmt(out.volume), 'kg in total']] : []),
  ];
  return `<div class="dstats bare" style="--n:${stats.length};--w:${Math.max(...stats.map(([, v]) => numEms(v)))}">${stats.map(([, v, l]) => `<div><b class="num">${v}</b><small>${l}</small></div>`).join('')}</div>
    <div class="card"><ul class="list pwl">${setRows(s) || '<li class="empty">No sets were ticked.</li>'}</ul></div>`;
}
const againBtn = (s: Session) => `<button class="ghost" data-act="again" data-k="${esc(s.id)}">Do it again<span class="sr">: ${esc(sessionName(s))}</span></button>`;

/** The same on the day itself, where a tap on an exercise opens its page. */
const dayRows = (s: Session, title = '') =>
  planOf(s)
    .map(([k, , range]) => {
      const done = (s.ex[k] ?? []).filter((x) => x.ok),
        n = exOf(k).n;
      return done.length ? `<li><button class="pwx pwb" data-act="exshow" data-k="${esc(k)}">${exThumb(k, n)}<span>${n === title ? `<span class="sr">${esc(n)}: </span>` : `<b>${esc(n)}</b>`}<span class="num">${setsLine(done, isTimed(range))}</span></span>${goSvg}</button></li>` : '';
    })
    .join('') || '<li class="empty">No sets were ticked.</li>';
/** What a workout was called, with the way to change it on the same row (`doing`). */
const dayHead = (s: Session, tag: 'h2' | 'h3', doing: string, under = '') =>
  `<div class="dwh"><div><${tag}>${esc(sessionName(s))}</${tag}>${under && `<small class="num">${under}</small>`}</div><button class="ghost" data-act="${doing}" data-k="${esc(s.id)}">Edit<span class="sr"> ${esc(sessionName(s))}</span></button></div>`;

/** The only gym workout of a day, with everything that was done in it. */
export function sessCard(s: Session): string {
  const lit = litBy(doneSets(s));
  return `<div class="card dcard">${dayHead(s, 'h2', 'pastfix')}<div class="nxt">${facts({ sets: count(doneOf(s), 'set'), time: timeText([s]).replace(/ /g, '&nbsp;'), fire: burnText(burnOf(s), true).replace(/ /g, '&nbsp;') })}${lit.size ? bodyMap(lit) : ''}</div><ul class="list pwl">${dayRows(s, sessionName(s))}</ul>
  <div class="row">${againBtn(s)}</div></div>`;
}
/** One of several of a day: its own part of the card. Until 30 December 2026 everything done stood in one list, and “Edit” was asked for by name under it. */
export const sessPart = (s: Session): string =>
  `<div class="dwk">${dayHead(s, 'h3', 'pastw', [count(doneOf(s), 'set'), timeText([s])].filter(Boolean).map((x) => x.replace(/ /g, '&nbsp;')).join(', '))}<ul class="list pwl">${dayRows(s, sessionName(s))}</ul></div>`;

/** A logged activity can be fixed in place: what it was, for how long and on which day. */
function activityForm(s: Session) {
  const t = today();
  return `<form id="pastform" data-form="actedit" class="form" novalidate><label class="full">What did you do?<input name="name" maxlength="40" required autocomplete="off" value="${esc(s.name ?? '')}"></label>
  <label>Minutes<input name="min" type="text" inputmode="numeric" maxlength="3" required autocomplete="off" value="${s.min ?? ''}"></label>
  <label>Day<input name="date" type="date" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" value="${esc(s.date)}" required></label>
  </form>`;
}

sheetView('pastw', () => {
  const s = past ? S.lifts[past] : null;
  if (!s) return { title: 'Workout', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  const gym = isGymSession(s);
  return {
    title: esc(sessionName(s)),
    sub: `${dayLabel(s.date)}${gym ? '' : `, ${s.min ?? 0}&nbsp;min`}${wentAndBurned(s) && `, ${wentAndBurned(s, ' burned')}`}${guess(s) && `, ${guess(s)} burned`}${s.hc ? ', from Health Connect' : ''}`,
    ...(gym && { side: bodyMap(litBy(doneSets(s))) }),
    body: `${gym ? pastSets(s) : activityForm(s)}
    ${gym && !inProgress() ? `<div class="row" style="margin-top:10px">${againBtn(s)}</div>` : ''}
    ${gym && inProgress() ? '<p class="note" style="margin-top:10px">Finish the workout in progress before opening this one.</p>' : ''}
    <div class="row del"><button class="ghost danger" data-act="pastdel">${isArmed('pastdel') ? 'Tap again to delete' : gym ? 'Delete this workout' : 'Delete'}</button></div>`,
    foot: `<div class="fput">${gym ? '<button class="btn wide" data-act="pastfix">Edit workout</button>' : '<button class="btn wide" form="pastform">Save changes</button>'}</div>`,
  };
});

forms({
  actedit(f) {
    if (!past) return closeSheet();
    const d = new FormData(f);
    const date = pickedDay(String(d.get('date') || ''), today());
    if (!date) return refuse('Pick a day in the last year, up to today', '[name="date"]');
    if (!updateActivity(past, String(d.get('name') || ''), Number(String(d.get('min') || '').trim()), date)) return refuse('Give it a name and the minutes, from 1 to 600');
    save();
    closeSheet();
    render(true);
    haptic('success');
    toast(`${sessionName(S.lifts[past])} updated`);
  },
});

act({
  pastw(k) {
    past = k;
    disarm('pastdel');
    openSheet('pastw');
  },
  pastfix(k) {
    const id = k || past;
    if (!id || !reopenSession(id)) return refuse('Finish the workout in progress first');
    save();
    showWorkout();
  },
  pastdel() {
    if (!past || !arm('pastdel', drawSheet('pastw', '[data-act="pastdel"]'))) return;
    const name = S.lifts[past] ? sessionName(S.lifts[past]) : 'Workout';
    deleteSession(past);
    save();
    closeSheet();
    render(true);
    toast(`${name} deleted`);
  },
});
