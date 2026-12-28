// The page of one exercise (docs/superpowers/specs/2026-12-28-train-better-design.md): how it is done, with the 3D man; what you did with it before;
// your note; and what else works the same muscles. Opened from Train, from a workout ("How to") and from the Strength card, so there is one place for it.
import { S, act, isArmed, openSheet, renderSheet, save, sheetClosers, sheetView, showMore } from '../app';
import { factsOf, type Gear } from '../data/moves';
import { LIB } from '../data/workouts';
import { refuse } from '../feedback';
import { moveHistory } from '../history';
import { exThumb, showsAs } from '../illustrations';
import { isNative } from '../native';
import { alternatives, exOf, planOf } from '../session';
import { moveOf } from '../state';
import { dayLabel, dayWord, esc, hasKey } from '../util';
import { videoSrc } from '../video';
import { manStage } from './moveman';
import { sparkRow } from './sparkrow';

/** Days shown at first, so that the note and the other exercises are near, and how many more with each tap. */
const FIRST = 5,
  STEP = 20;
/** The most letters of a note. */
export const NOTE_MAX = 200;
let key = '',
  shown = FIRST,
  /** The video is playing. It closes with the page, or it would start again with its sound. */
  video = false,
  /** The exercises looked at before this one, from page to page. */
  trail: string[] = [];

export function openExercise(k: string) {
  [key, shown, video, trail] = [k, FIRST, false, []];
  openSheet('exercise');
}

export const noteOf = (k: string): string => (S.prefs.notes && hasKey(S.prefs.notes, k) ? S.prefs.notes[k] : '');
export function setNote(k: string, text: string) {
  const { [k]: _was, ...rest } = S.prefs.notes ?? {},
    t = text.trim().slice(0, NOTE_MAX),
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

const chev = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

function historyPart(k: string) {
  const { unit, days } = moveHistory(k);
  if (!days.length) return '<h3>What you did</h3><p class="note">Your sets show here after your first workout with it.</p>';
  const best = days.find((d) => d.best)!,
    word = { kg: 'Heaviest you could lift once', reps: 'Most reps in one set', s: 'Longest you held it' }[unit],
    num = (v: number) => (unit === 'kg' ? `${v.toFixed(0)}&nbsp;kg` : ''),
    line = days.filter((d) => d.v > 0).slice(0, 12).map((d) => d.v).reverse();
  const top = sparkRow({ name: word, num: String(Math.round(best.v)), unit, vs: line.length > 2 ? line : [best.v], note: `${best.text.replace(/ /g, '&nbsp;')}, ${dayWord(best.date)}` });
  const rows = days
    .slice(0, shown)
    .map(
      (d) =>
        `<li><button class="row sb pastw lh" data-act="pastw" data-k="${esc(d.id)}"><span class="lhd">${dayLabel(d.date)}${d.best ? ' <small class="best">Best</small>' : ''}</span><span class="lhe">${unit === 'kg' && d.v ? `<span class="lhs num">${d.text.replace(/ /g, '&nbsp;')}</span><b class="num">${num(d.v)}</b>` : `<b class="num">${d.text.replace(/ /g, '&nbsp;')}</b>`}${chev}<span class="sr">. Open workout</span></span></button></li>`,
    )
    .join('');
  const more = days.length > shown ? `<button class="ghost wide" data-act="exolder" style="margin-top:10px">Show older (${days.length - shown} more)</button>` : '';
  return `<h3>What you did</h3>${top}<ul class="list exdays">${rows}</ul>${more}`;
}

function insteadPart(k: string) {
  const ks = instead(k);
  if (!ks.length) return '';
  const swap = !!inWorkout(k),
    done = doneSets(k);
  return `<h3>Do this instead</h3><ul class="exl exalt">${ks
    .map((x) => {
      const n = esc(LIB[x].n);
      return `<li><button class="exo" data-act="exalt" data-k="${x}">${exThumb(x, LIB[x].n, LIB[x].m)}<span>${n}<span class="sr">. Open</span></span></button>${
        swap ? `<button class="ghost${isArmed(`exswap|${x}`) ? ' danger' : ''}" data-act="exswap" data-k="${esc(k)}|${x}">${isArmed(`exswap|${x}`) ? `Tap again to swap and delete ${done === 1 ? '1 done set' : `${done} done sets`}` : `Swap to this<span class="sr">: ${n}</span>`}</button>` : ''
      }</li>`;
    })
    .join('')}</ul>`;
}

export function exerciseSheet(k: string) {
  const lib = hasKey(LIB, k),
    e = lib || k.startsWith('u:') ? exOf(k) : { n: 'Exercise', m: '', v: '', c: [] },
    like = showsAs(k, e.n, e.m),
    src = video ? videoSrc(e.v, isNative()) : '',
    on = navigator.onLine;
  const film = !e.v
    ? ''
    : src
      ? `<div class="player"><iframe src="${src}" title="${esc(e.n)} technique video" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><button class="link" data-act="vstop">Close video</button>`
      : `<button class="ghost wide exvid" data-act="vplay">${on ? 'Watch a video' : 'Offline: no video now'}<span class="sr">: ${esc(e.n)}</span></button>`;
  const about = lib ? `<p class="exabout">${worksLine(k)}</p>` : like ? `<p class="exabout">The picture shows ${esc(LIB[like].n)}, which moves in much the same way.</p>` : '';
  return {
    title: esc(e.n),
    ...(trail.length ? { back: { act: 'exback', to: esc(exOf(trail[trail.length - 1]).n) } } : {}),
    body: `<div class="expage">${manStage(k, e.n, e.m)}${about}${e.c.length ? `<h3>How to</h3><ol class="cues">${e.c.map((c) => `<li>${c}</li>`).join('')}</ol>` : ''}${film}${historyPart(k)}<h3 id="exnh">Your note</h3><textarea id="exnote" data-exnote="${esc(k)}" maxlength="${NOTE_MAX}" rows="2" aria-labelledby="exnh" placeholder="e.g. Seat on 4, slow on the way down">${esc(noteOf(k))}</textarea>${insteadPart(k)}</div>`,
  };
}
sheetView('exercise', () => exerciseSheet(key));
sheetClosers.push((was) => void (was === 'exercise' && ((video = false), (trail = []))));

act({
  exshow: (k) => openExercise(k),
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
