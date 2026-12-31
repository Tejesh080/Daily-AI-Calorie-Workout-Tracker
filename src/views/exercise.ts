// The page of one exercise (docs/superpowers/specs/2026-12-28-train-better-design.md): how it is done, with the 3D man; what you did with it before;
// your note; and what else works the same muscles. Opened from Train, from a workout ("How to") and from the Strength card, so there is one place for it.
import { S, act, isArmed, openSheet, renderSheet, save, sheet, sheetClosers, sheetView, showMore } from '../app';
import { factsOf, type Gear } from '../data/moves';
import { commonOf } from '../data/names';
import { LIB } from '../data/workouts';
import { refuse } from '../feedback';
import { moveHistory, type MoveDay } from '../history';
import { exThumb, showsAs } from '../illustrations';
import { muscleGroups } from '../muscles';
import { isNative } from '../native';
import { alternatives, exOf, isBodyweight, planOf } from '../session';
import { NOTE_MAX, cleanNote, moveOf } from '../state';
import { dayLabel, dayWord, esc, hasKey, niceBack, parseDate, today } from '../util';
import { videoSrc } from '../video';
import { manStage } from './moveman';
import { goSvg } from './exlist';
import { seg, statBlock } from './statblock';
import { trainDay } from './traindays';

/** Days shown at first, so that the note and the other exercises are near, and how many more with each tap. */
const FIRST = 5,
  STEP = 20;
let key = '',
  shown = FIRST,
  /** Which of its two parts is on show: how it is done, or what was done with it. */
  on: 'how' | 'sets' = 'how',
  /** The video is playing. It closes with the page, or it would start again with its sound. */
  video = false,
  /** The exercises looked at before this one, from page to page. */
  trail: string[] = [];

/** The page of a workout or a kind it was opened from: Back leads there. */
let cameFrom: { act: string; to: string } | null = null;
export function openExercise(k: string, part: typeof on = 'how') {
  if (sheet !== 'exercise') cameFrom = sheet === 'workout' ? { act: 'wkagain', to: 'the workout' } : sheet === 'kind' ? { act: 'wkback', to: 'the workouts' } : null;
  [key, shown, video, trail, on] = [k, FIRST, false, [], part];
  openSheet('exercise');
}

export const noteOf = (k: string): string => (S.prefs.notes && hasKey(S.prefs.notes, k) ? S.prefs.notes[k] : '');
export function setNote(k: string, text: string) {
  const { [k]: _was, ...rest } = S.prefs.notes ?? {},
    t = cleanNote(text),
    notes = t ? { ...rest, [k]: t } : rest;
  if (Object.keys(notes).length) S.prefs.notes = notes;
  else delete S.prefs.notes;
}

const and = (xs: string[]) => xs.join(', ').replace(/, ([^,]+)$/, ' and $1');
const GEAR_WORD: Record<Gear, string> = { dumbbells: 'dumbbells', barbell: 'a barbell', bench: 'a bench', cable: 'a cable machine', machine: 'a machine', bar: 'a bar to hang from', band: 'a band', kettlebell: 'a kettlebell', chair: 'a chair' };
/** "Works your thighs and hips. Needs a barbell and a bench." */
const worksLine = (k: string) => {
  const gear = factsOf(k).gear.map((g) => GEAR_WORD[g]);
  return `Works your ${and(LIB[k].m.toLowerCase().split(', '))}. ${gear.length ? `Needs ${and(gear)}` : 'Needs no equipment'}.`;
};

/** What is known of one without a how-to: the muscles, when it is a common one, or the ones its sets count for, read from the name they gave it. */
const ownLine = (k: string) => {
  const gs = Object.keys(muscleGroups(exOf(k).m)).map((g) => g.toLowerCase());
  return commonOf(k) ? `Works your ${and(exOf(k).m.toLowerCase().split(', '))}.` : gs.length ? `Its sets count for your ${and(gs)}.` : '';
};

/** The workout that is open and has this exercise, when it can still be swapped there. */
const inWorkout = (k: string) => {
  const s = S.active ? S.lifts[S.active] : null;
  return s && planOf(s).some((x) => x[0] === k) ? s : null;
};
const doneSets = (k: string) => (inWorkout(k)?.ex[k] ?? []).filter((x) => x.ok).length;
/** Up to three exercises for the same muscles that are not in the workout already. */
const instead = (k: string) => {
  const have = new Set((S.active && S.lifts[S.active] ? planOf(S.lifts[S.active]) : []).map((x) => x[0]));
  return alternatives(k, moveOf(S.prefs) === 'home' ? ['chair'] : null).filter((x) => !have.has(x)).slice(0, 3);
};


/** The best set of each day as a line, the newest day on the right: is it going up? */
function setsChart(days: MoveDay[], unit: string) {
  const pts = days.filter((d) => d.v > 0).slice(0, 30).reverse();
  if (pts.length < 3) return '';
  const W = 320,
    H = 116,
    P = 9,
    at = pts.map((d) => parseDate(d.date).getTime()),
    vs = pts.map((d) => d.v),
    lo = Math.min(...vs),
    hi = Math.max(...vs),
    x = (i: number) => (P + ((at[i] - at[0]) / Math.max(1, at[at.length - 1] - at[0])) * (W - 2 * P)).toFixed(1),
    y = (v: number) => (hi === lo ? H / 2 : H - P - ((v - lo) / (hi - lo)) * (H - 2 * P)).toFixed(1),
    last = pts.length - 1,
    top = pts.findIndex((d) => d.best);
  const line = `M${pts.map((d, i) => `${x(i)} ${y(d.v)}`).join('L')}`,
    say = (v: number) => `${Math.round(v)}&nbsp;${unit}`;
  return `<div class="exch"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path class="ln" d="${line}"/><path class="lt" d="${line}"/>${top >= 0 && top !== last ? `<circle class="top" cx="${x(top)}" cy="${y(vs[top])}" r="5"/>` : ''}<circle class="end" cx="${x(last)}" cy="${y(vs[last])}" r="5.5"/></svg>
  <p class="w8f" aria-hidden="true"><span>${niceBack(pts[0].date)}, ${say(vs[0])}</span><span>${niceBack(pts[last].date)}, ${say(vs[last])}</span></p></div>`;
}

function historyPart(k: string) {
  const { unit, days } = moveHistory(k);
  if (!days.length) return '<p class="empty">Your sets show here after your first workout with it.</p>';
  const best = days.find((d) => d.best)!,
    word = { kg: isBodyweight(k) ? 'Most weight added' : 'Heaviest you could lift once', reps: 'Most reps in one set', s: 'Longest you held it' }[unit],
    num = (v: number) => (unit === 'kg' ? `${v.toFixed(0)}&nbsp;kg` : ''),
    words = { kg: 'kg', reps: 'reps', s: 'seconds' }[unit];
  const top = `<div class="exbest"><h3>${word}</h3>${statBlock(String(Math.round(best.v)), words, `${best.text.replace(/ /g, '&nbsp;')}, ${dayWord(best.date)}`)}${setsChart(days, unit)}</div>`;
  const rows = days
    .slice(0, shown)
    .map(
      (d) =>
        `<li><button class="row sb pastw lh" data-act="pastw" data-k="${esc(d.id)}"><span class="lhd">${dayLabel(d.date)}${d.best ? ' <small class="best">Best</small>' : ''}</span><span class="lhe">${unit === 'kg' && d.v ? `<span class="lhs num">${d.text.replace(/ /g, '&nbsp;')}</span><b class="num">${num(d.v)}</b>` : `<b class="num">${d.text.replace(/ /g, '&nbsp;')}</b>`}${goSvg}<span class="sr">. Open workout</span></span></button></li>`,
    )
    .join('');
  const more = days.length > shown ? `<button class="ghost wide" data-act="exolder" style="margin-top:10px">Show older (${days.length - shown} more)</button>` : '';
  return `${top}<h3>Every time</h3><ul class="list exdays">${rows}</ul>${more}`;
}

/** The way from its page to logging it: into the open workout, or a new one with it. */
function logButton(k: string) {
  const s = S.active ? S.lifts[S.active] : null,
    d = trainDay(),
    says = inWorkout(k) ? 'Go to it in your workout' : s ? 'Add it to your workout' : d === today() ? 'Log this exercise' : `Log it for ${dayWord(d)}`;
  return `<div class="fput"><button class="btn wide" data-act="exlog" data-k="${esc(k)}">${says}</button></div>`;
}

function insteadPart(k: string) {
  const ks = instead(k);
  if (!ks.length) return '';
  const swap = !!inWorkout(k),
    done = doneSets(k);
  return `<h3>Do this instead</h3><ul class="exl exalt">${ks
    .map((x) => {
      const n = esc(LIB[x].n);
      return `<li><button class="exo" data-act="exalt" data-k="${x}">${exThumb(x, LIB[x].n)}<span>${n}<span class="sr">. Open</span></span></button>${
        swap ? `<button class="ghost${isArmed(`exswap|${x}`) ? ' danger' : ''}" data-act="exswap" data-k="${esc(k)}|${x}">${isArmed(`exswap|${x}`) ? `Tap again to swap and delete ${done === 1 ? '1 done set' : `${done} done sets`}` : `Swap to this<span class="sr">: ${n}</span>`}</button>` : ''
      }</li>`;
    })
    .join('')}</ul>`;
}

export function exerciseSheet(k: string, part = on) {
  const lib = hasKey(LIB, k),
    e = lib || k.startsWith('u:') ? exOf(k) : { n: 'Exercise', m: '', v: '', c: [] },
    like = showsAs(k, e.n),
    src = video ? videoSrc(e.v, isNative()) : '';
  const film = !e.v
    ? ''
    : src
      ? `<div class="player"><iframe src="${src}" title="${esc(e.n)} technique video" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><button class="link" data-act="vstop">Close video</button>`
      : `<button class="ghost wide exvid" data-act="vplay">${navigator.onLine ? 'Watch a video' : 'Offline: no video now'}<span class="sr">: ${esc(e.n)}</span></button>`;
  const says = lib ? '' : ownLine(k),
    about = lib ? `<p class="exabout">${worksLine(k)}</p>` : `${like ? `<p class="exabout exlike">The picture shows ${esc(LIB[like].n)}, which moves in much the same way.</p>` : ''}${says ? `<p class="exabout">${says}</p>` : ''}`;
  return {
    title: esc(e.n),
    ...(trail.length ? { back: { act: 'exback', to: esc(exOf(trail[trail.length - 1]).n) } } : cameFrom ? { back: cameFrom } : {}),
    body: `<div class="expage">${seg('expart', [['how', 'How to'], ['sets', 'Your sets']], part, 'Part of the page')}${
      part === 'sets'
        ? historyPart(k)
        : `${manStage(k, e.n)}${about}${e.c.length ? `<h3>How to</h3><ol class="cues">${e.c.map((c) => `<li>${c}</li>`).join('')}</ol>` : ''}${film}<h3 id="exnh">Your note</h3><textarea id="exnote" data-exnote="${esc(k)}" maxlength="${NOTE_MAX}" rows="2" aria-labelledby="exnh" placeholder="e.g. Seat on 4, slow on the way down">${esc(noteOf(k))}</textarea>${insteadPart(k)}`
    }</div>`,
    ...((lib || k.startsWith('u:')) && { foot: logButton(k) }),
  };
}
sheetView('exercise', () => exerciseSheet(key));
sheetClosers.push((was) => void (was === 'exercise' && ((video = false), (trail = []))));

act({
  exshow: (k) => openExercise(k),
  expart(k) {
    on = k === 'sets' ? 'sets' : 'how';
    video = false;
    renderSheet();
  },
  exalt(k) {
    trail.push(key);
    [key, shown, video] = [k, FIRST, false];
    renderSheet();
    top();
  },
  exback() {
    [key, shown, video] = [trail.pop() ?? key, FIRST, false];
    renderSheet();
    top();
  },
  exolder() {
    shown += STEP;
    video = false; // drawn again, it would start from the beginning
    showMore('.lh', renderSheet);
  },
  vplay() {
    if (!navigator.onLine) return refuse('You’re offline. The video plays once you have a connection');
    video = true;
    renderSheet();
  },
  vstop() {
    video = false;
    renderSheet();
  },
});
const top = () => {
  const b = document.querySelector('.sheet-b');
  if (b) b.scrollTop = 0;
};
// Kept as it is typed: a page that is closed, or drawn again, has nothing left to lose.
if (typeof document !== 'undefined')
  document.addEventListener('input', (e) => {
    const box = e.target as HTMLTextAreaElement;
    if (box.dataset?.exnote == null) return;
    setNote(box.dataset.exnote, box.value);
    save();
  });
