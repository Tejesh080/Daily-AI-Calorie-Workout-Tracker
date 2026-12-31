import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NOTE_MAX, cleanPrefs, defaultState, type Session, type SetRow } from '../src/state';
import { addDays, today } from '../src/util';
import type { Prescription } from '../src/data/workouts';
import { asideOf, CLOSEST, scaleOf } from '../src/moves/man';

// The page of an exercise: how it is done, with the 3D man, what was done with it before, a note, and what else works the same muscles.
const page = standIn();
vi.stubGlobal('navigator', { onLine: true });
const app = await import('../src/app');
const ex = await import('../src/views/exercise');
const { liftHistory, moveHistory } = await import('../src/history');
const { vTrain } = await import('../src/views/train');
const { CLOSER } = await import('../src/views/moveman');
const tap = (what: string, k = '') => app.ACT[what](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
const t = today();
const set = (kg: number | '', r: number | '', ok: 0 | 1 = 1): SetRow => ({ kg, r, ok });
const past = (id: string, ago: number, plan: Prescription[], sets: Session['ex']): Session => ({ id, day: 'x', date: addDays(t, -ago), t0: 1, t1: 2, done: 1, plan, ex: sets });
const SQ: Prescription = ['squat', 2, '5-8', 180];

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  app.closeSheet();
  page.clear();
  vi.stubGlobal('location', { hash: '#train' });
});

describe('what was done before with an exercise', () => {
  it('is said in kilos and reps, in reps, or in seconds, by what was done', () => {
    app.S.lifts = {
      a: past('a', 9, [SQ, ['plank', 1, '30 s', 45], ['pushup', 1, '10', 45]], { squat: [set(60, 8), set(60, 6)], plank: [set('', 45)], pushup: [set('', 15)] }),
      b: past('b', 2, [SQ], { squat: [set(70, 5), set(90, 5, 0)] }),
      now: { ...past('now', 0, [SQ], { squat: [set(100, 5)] }), done: 0 },
    };
    const sq = moveHistory('squat');
    expect(sq.unit).toBe('kg');
    expect(sq.days.map((d) => d.text)).toEqual(['70 kg × 5', '60 kg × 8']); // newest first; an open workout and a set without a tick don't count
    expect(sq.days.map((d) => d.best)).toEqual([true, false]);
    expect(moveHistory('plank').days[0]).toMatchObject({ text: '45 s', v: 45 });
    expect(moveHistory('pushup').days[0]).toMatchObject({ text: '15 reps', v: 15 });
    expect(moveHistory('bench').days).toEqual([]);
  });
  it('compares by the weight once one was lifted: a day of plain reps stands there and is never the best', () => {
    const P: Prescription[] = [['pullup', 1, '5-8', 90]];
    app.S.lifts = { a: past('a', 9, P, { pullup: [set('', 12)] }), b: past('b', 2, P, { pullup: [set(5, 6)] }) };
    const h = moveHistory('pullup');
    expect(h.unit).toBe('kg');
    expect(h.days.map((d) => [d.text, d.best])).toEqual([['5 kg × 6', true], ['12 reps', false]]);
    expect(h.days[1].v).toBe(0);
  });
  it('says of a pull-up with a weight what was added, not what could be lifted once', () => {
    const P: Prescription[] = [['fullpullup', 1, '5-8', 90]];
    app.S.lifts = { a: past('a', 9, P, { fullpullup: [set(5, 12)] }), b: past('b', 5, P, { fullpullup: [set(6, 1)] }), c: past('c', 2, P, { fullpullup: [set(5, 6)] }) };
    expect(moveHistory('fullpullup').days.map((d) => [d.text, d.v, d.best])).toEqual([['5 kg × 6', 5, false], ['6 kg × 1', 6, true], ['5 kg × 12', 5, false]]);
    expect(liftHistory('fullpullup').map((d) => [d.e1, d.pb])).toEqual([[5, false], [6, true], [5, false]]);
    const h = ex.exerciseSheet('fullpullup', 'sets').body;
    expect(h).toContain('Most weight added');
    expect(h).not.toContain('Heaviest you could lift once');
  });
  it('gives Best to the day it was reached, not to the days it was done again', () => {
    app.S.lifts = { a: past('a', 9, [SQ], { squat: [set(60, 8)] }), b: past('b', 2, [SQ], { squat: [set(60, 8)] }) };
    expect(moveHistory('squat').days.map((d) => d.best)).toEqual([false, true]);
  });
});

describe('the page of an exercise', () => {
  const body = (k: string) => ex.exerciseSheet(k, 'how').body,
    did = (k: string) => ex.exerciseSheet(k, 'sets').body;
  it('says what it works and needs, how to do it, and where the sets will show', () => {
    const h = body('squat');
    expect(ex.exerciseSheet('squat').title).toBe('Barbell back squat');
    expect(h).toMatch(/Works your [a-z, ]+( and [a-z ]+)?\. Needs [^.]*a barbell/);
    expect(h).toContain('<h3>How to</h3><ol class="cues"><li>');
    expect(h).not.toContain('Your sets show here');
    expect(did('squat')).toContain('Your sets show here after your first workout with it.');
    expect(body('pushup')).toContain('Needs no equipment.');
  });
  it('has the man on his stage for every exercise of the app, and two pictures where he can’t move', () => {
    // Less movement is on in the stand-in page: both poses, and no button that would do nothing.
    expect(body('squat')).toContain('class="manbox still" data-man="squat"');
    expect(body('squat')).toContain('<small>Start</small>');
    expect(body('squat')).toContain('<small>End</small>');
    expect(body('plank')).not.toContain('<small>End</small>'); // a hold has one pose
  });
  it('can bring him a little closer, only where he is, and the picture never lies over the button', () => {
    // “slightly provide option to zoom in a little bit” (owner, 29 December 2026).
    expect(body('squat')).toMatch(/<button class="ghost manzoom" data-act="manzoom" aria-label="Zoom in"><svg/);
    expect(CLOSER).toBeGreaterThan(1.4);
    expect(CLOSER).toBeLessThan(CLOSEST);
    const css = readFileSync('src/styles.css', 'utf8'),
      code = readFileSync('src/views/moveman.ts', 'utf8');
    expect(css).toMatch(/\.manbox \.manzoom\{[^}]*width:48px;min-height:48px/);
    expect(css).toContain('.mstage.near canvas,.manbox.near canvas{-webkit-mask-image'); // close up no straight edge cuts him
    expect(css).toContain('.manbox:not(.on) .manzoom,.manzoom.out .up{display:none}');
    expect(code).toContain("at.querySelector('.manzoom')!.before(man.canvas)"); // the first of the two buttons, so both are above him
    expect(body('squat').indexOf('manzoom')).toBeLessThan(body('squat').indexOf('managain'));
  });
  it('stands in a workout on a low stage as wide as the card, so that the first set is on the screen with him', () => {
    // 290 px of him pushed the first set off a phone of 360 by 760 (owner, 30 December 2026).
    const css = readFileSync('src/styles.css', 'utf8'),
      code = readFileSync('src/views/moveman.ts', 'utf8');
    // The workout says how high with --mh on .exstage (fitRoom()); the stage itself is as wide as what it stands in, and on no ground of its own.
    expect(css).toContain('.manbox{position:relative;overflow:hidden;--h:var(--mh,min(92vw,400px));width:100%;height:var(--h);');
    expect(css).not.toMatch(/\.(?:manbox|exstage|mstage)[^{}]*\{[^}]*#1[78]/);
    expect(css).toContain('.mp i{display:block;flex:none;position:relative;overflow:hidden;width:min(100%,var(--h))}'); // the still picture stands where he will, as large
    expect(code).toContain('man.size(Math.round(w * px), Math.round(h * px), w > h && !resting() ? Math.round(BUTTONS * px) : 0)'); // as many pixels as the stage has, or he is blurred or squeezed
    // What says “Show it again” in words on the page of the exercise would lie over him here: a sign, and the words for a screen reader.
    expect(body('squat')).toMatch(/data-act="managain" hidden><svg[^>]*>.*?<\/svg><span>Show it again<\/span><\/button>/);
    expect(css).toMatch(/\.manbox \.managain,\.manbox \.manzoom\{[^}]*width:48px;min-height:48px/);
  });
  it('uses all of a stage that is wider than high, and comes up to it from the size of the still picture', () => {
    // A push-up is long and low, a squat tall: the same stage of 328 by 150.
    const pushup = (spread: number) => scaleOf(328, 150, 10, 3, spread),
      squat = (spread: number) => scaleOf(328, 150, 4, 10, spread);
    expect(pushup(0)).toBeCloseTo(scaleOf(150, 150, 10, 3)); // as in the square picture that stood there
    expect(pushup(1) / pushup(0)).toBeCloseTo(328 / 150);
    expect(squat(1)).toBeCloseTo(squat(0));
    expect(scaleOf(328, 328, 10, 3)).toBeCloseTo((328 / 20) * 0.97); // the page of an exercise is a square, as before
    expect(scaleOf(100, 150, 10, 3)).toBeCloseTo((100 / 20) * 0.97);
    // The round buttons stand in the last 60 px: a long one ends before them, one that is not that wide stays in the middle.
    const long = scaleOf(328, 150, 10, 3, 1, 60),
      ends = (half: number, scale: number) => 328 / 2 - asideOf(328, half * scale, 60) + half * scale;
    expect(ends(10, long)).toBeCloseTo(328 - 60);
    expect(328 - ends(10, long) - 2 * 10 * long).toBeLessThan(328 - 2 * 10 * long); // and begins inside the picture
    expect(asideOf(328, 4 * scaleOf(328, 150, 4, 10, 1, 60), 60)).toBe(0);
    expect(asideOf(328, 164, 0)).toBe(0);
  });
  it('is not drawn where the stylesheet leaves him out, as in a workout on a short phone', () => {
    // At 320 by 568 the frames queued up for a stage nobody saw held the next tap for a minute (31 December 2026).
    expect(readFileSync('src/views/moveman.ts', 'utf8')).toContain('const draw = () => stage?.clientHeight !== 0 && man?.draw(t);');
  });
  it('comes closer with a tap on him too, and not when he is turned or the page is scrolled', () => {
    const code = readFileSync('src/views/moveman.ts', 'utf8');
    expect(code).toMatch(/if \(e\.type === 'pointerup' && !on && e\.timeStamp - since < TAP\) zoom\(\);/);
    expect(code).toContain("!(e.target as HTMLElement).closest('button')");
  });
  it('says so when the picture is of another exercise, and shows none when nothing is near', () => {
    const h = body('u:Goblet squat');
    expect(h).toMatch(/The picture shows [^.]+, which moves in much the same way\./);
    expect(body('u:Zercher')).not.toContain('manbox');
  });
  it('leaves the place of any other picture empty, in its own colour, until it is drawn again', async () => {
    // Train without a signal, on the website, opened for the first time: each cover had the browser's mark for a missing picture in its corner.
    const { pictureGone } = await import('../src/views/moveman');
    const gone = (alt: string, tagName = 'IMG') => {
      const x = { tagName, alt, style: {} as Record<string, string>, closest: () => null };
      pictureGone(x as unknown as EventTarget);
      return x.style.visibility;
    };
    expect(gone('')).toBe('hidden'); // a cover, a dish, a muscle: the words beside it say what it is
    expect(gone('Your meal photo')).toBeUndefined(); // this one says it itself
    expect(gone('', 'SCRIPT')).toBeUndefined();
    // It is heard for every picture, also one drawn later: the event does not bubble.
    expect(readFileSync('src/views/moveman.ts', 'utf8')).toContain("document.addEventListener('error', (e) => pictureGone(e.target), true)");
  });
  it('shows no broken picture without a signal: the stage goes, the words stay', async () => {
    const { pictureGone } = await import('../src/views/moveman');
    const added: string[] = [],
      box = { classList: { add: (c: string) => added.push(c) } },
      img = (inside: string) => ({ tagName: 'IMG', alt: '', style: {} as Record<string, string>, closest: (q: string) => (q === inside ? box : null) });
    pictureGone(img('.manbox') as unknown as EventTarget);
    expect(added).toEqual(['nopic']);
    const small = img('.exthumb');
    pictureGone(small as unknown as EventTarget);
    expect(small.style.visibility).toBe('hidden');
    pictureGone(null);
    expect(added).toHaveLength(1);
    // He may still come: with him on it the stage shows again. And no words about a picture that is not there.
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toContain('.manbox.nopic:not(.on),.manbox.nopic:not(.on)+.exlike{display:none}');
    expect(body('u:Goblet squat')).toContain('</div><p class="exabout exlike">The picture shows');
    expect(body('squat')).not.toContain('exlike');
  });
  it('shows the best with its day, and a line from the third day on', () => {
    const lifts = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`w${i}`, past(`w${i}`, i * 3, [SQ], { squat: [set(80 - i, 5)] })]));
    app.S.lifts = lifts(2);
    expect(did('squat')).toContain('Heaviest you could lift once');
    expect(did('squat')).toContain('80&nbsp;kg&nbsp;×&nbsp;5, today');
    expect(did('squat')).not.toContain('class="exch"');
    app.S.lifts = lifts(3);
    expect(did('squat')).toContain('<div class="exch"><svg');
    expect(did('squat').match(/data-act="pastw"/g)).toHaveLength(3);
  });
  it('shows 5 days, then 20 more with each tap', () => {
    app.S.lifts = Object.fromEntries(Array.from({ length: 45 }, (_, i) => [`w${i}`, past(`w${i}`, i, [SQ], { squat: [set(80, 5)] })]));
    ex.openExercise('squat', 'sets');
    expect(page.html().match(/data-act="pastw"/g)).toHaveLength(5);
    expect(page.html()).toContain('Show older (40 more)');
    tap('exolder');
    expect(page.html().match(/data-act="pastw"/g)).toHaveLength(25);
  });
  it('keeps a note as it is typed, and shows it as text', () => {
    ex.openExercise('squat');
    const draws = page.draws();
    page.type({ data: { exnote: 'squat' } }, '  <b>Seat on 4</b> ');
    expect(ex.noteOf('squat')).toBe('<b>Seat on 4</b>');
    expect(page.draws()).toBe(draws); // never drawn again while somebody types
    expect(body('squat')).toContain('&lt;b&gt;Seat on 4&lt;/b&gt;</textarea>');
    ex.setNote('squat', '  ');
    expect(app.S.prefs.notes).toBeUndefined();
    ex.setNote('squat', 'x'.repeat(500));
    expect(ex.noteOf('squat')).toHaveLength(NOTE_MAX);
  });
  it('opens another exercise from it and comes back', () => {
    ex.openExercise('squat');
    const next = page.html().match(/data-act="exalt" data-k="(\w+)"/)![1];
    tap('exalt', next);
    expect(page.html()).toContain('data-act="exback"');
    tap('exback');
    expect(page.html()).not.toContain('data-act="exback"');
    expect(ex.exerciseSheet('squat').body).toContain(`data-k="${next}"`);
  });
});

describe('from a workout', () => {
  const start = (ok: 0 | 1) => {
    app.S.lifts.s1 = { id: 's1', day: 'x', date: t, t0: Date.now(), done: 0, plan: [SQ, ['bench', 1, '5-8', 150]], ex: { squat: [set(60, 8, ok), set('', '', 0)], bench: [set('', '', 0)] } };
    app.S.active = 's1';
  };
  it('opens from How to, and nothing unfolds in the card', () => {
    start(0);
    expect(vTrain()).toContain('data-act="exshow" data-k="squat">How to<');
    expect(vTrain()).not.toContain('class="cues"');
  });
  it('swaps to another exercise there, in two taps when a set would be lost', () => {
    start(0);
    ex.openExercise('squat');
    const to = page.html().match(/data-act="exswap" data-k="squat\|(\w+)"/)![1];
    tap('exswap', `squat|${to}`);
    expect(app.S.lifts.s1.plan!.map((x) => x[0])).toEqual([to, 'bench']);
    start(1);
    ex.openExercise('squat');
    tap('exswap', `squat|${to}`);
    expect(app.S.lifts.s1.plan![0][0]).toBe('squat');
    expect(ex.exerciseSheet('squat').body).toContain('Tap again to swap and delete 1 done set');
  });
  it('offers no swap when the exercise is in no open workout', () => {
    ex.openExercise('squat');
    expect(page.html()).toContain('Do this instead');
    expect(page.html()).not.toContain('exswap');
  });
});

describe('notes in a save', () => {
  it('are cleaned: text only, 200 of 200 letters, and none leaves nothing behind', () => {
    const d = defaultState().prefs;
    expect(cleanPrefs({ ...d, notes: { squat: ' slow ', bench: 5, plank: '  ' } } as never, d).notes).toEqual({ squat: 'slow' });
    expect(cleanPrefs({ ...d, notes: 'x' } as never, d).notes).toBeUndefined();
    const many = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`k${i}`, 'y'.repeat(300)]));
    const out = cleanPrefs({ ...d, notes: many } as never, d).notes!;
    expect(Object.keys(out)).toHaveLength(200);
    expect(out.k0).toHaveLength(200);
  });
});
