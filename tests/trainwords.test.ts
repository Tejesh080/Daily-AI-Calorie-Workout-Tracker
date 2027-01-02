import { beforeEach, describe, expect, it } from 'vitest';
import { standIn } from './page';
import { defaultState, cleanProgramme, type Session, type SetRow } from '../src/state';
import { HOME_EX, LIB, PLANS, planIdOf, planProgramme, type PlanId, type Prescription } from '../src/data/workouts';
import { today } from '../src/util';

// The training words, read by someone who has never been to a gym. Until 22 December 2026 an exercise read
// "Now · 1 of 6", "4 × 5-8", "Quads, glutes, adductors · rest 3 min", with the same first-time tip on every card,
// and the workouts were "Squat focus", "Volume" and "Hinge focus".
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const { pastSets } = await import('../src/views/pastworkout');
const { wideOpen } = await import('./wideopen');
const { lookAt } = await import('../src/views/setstage');
const { setsText } = await import('../src/session');
const { programme } = await import('../src/logic');

const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim();
const open = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: '', r: '', ok: 0 }));
const workout = (plan: Prescription[]) => {
  const s: Session = { id: 'now', day: 'LA', date: today(), name: 'Lower A', plan, t0: Date.now(), done: 0, ex: Object.fromEntries(plan.map((x) => [x[0], open(x[1])])) };
  app.S.lifts.now = s;
  app.S.active = 'now';
  return wideOpen(s);
};
/** A workout in progress with one exercise on show: its header, which is the name and what to do, and the page under it (31 December 2026). */
const stage = (k: string, i = -1) => {
  lookAt(app.S.lifts.now, k, i);
  const head = train.trainHead();
  return { head: read(`${head.title} ${head.sub}`), body: train.vSession(app.S.lifts.now) };
};
/** One exercise's card, up to the next one: a workout that is over or typed in for an earlier day. */
const card = (html: string, k: string) => html.slice(html.indexOf(`id="${train.exDomId(k)}"`)).split(/<div class="ex(?: [a-z ]+)?" id=/)[0];
beforeEach(() => app.setState(defaultState()));

describe('an exercise in a workout', () => {
  const plan: Prescription[] = [['squat', 4, '5-8', 180], ['bss', 3, '8-12 each leg', 90], ['plank', 3, '30-45 s', 45], ['u:Chin up', 1, 'as many as you can', 0], ['curl', 1, '1', 60]];
  it('says what to do in one plain line under its name', () => {
    workout(plan);
    expect(stage('squat').head).toBe('Barbell back squat 4 sets of 5–8 reps, rest 3 min');
    expect(stage('bss').head).toBe('Bulgarian split squat 3 sets of 8–12 reps each leg, rest 90 s');
    expect(stage('plank').head).toBe('Plank 3 sets of 30–45 s, rest 45 s');
    expect(stage('u:Chin up').head).toBe('Chin up 1 set, as many as you can');
    expect(stage('curl').head).toBe('Dumbbell biceps curl 1 set of 1 rep, rest 60 s');
    expect(stage('squat').body).not.toContain('·');
  });
  it('has nothing above its name, and the page under it does not say again which one it is', () => {
    workout(plan);
    const { body } = stage('squat');
    expect(body).not.toContain('class="exn"');
    expect(body).not.toMatch(/<h2[^>]*>[^<]*Barbell back squat|Up next/);
    expect(read(body.slice(body.indexOf('<div class="smore">')))).toMatch(/^0 of 12 sets/);
  });
  it('gives the tip for a first time once, on the one to do now, in words anyone knows', () => {
    const h = workout(plan);
    expect(h.match(/First time:/g)).toHaveLength(1);
    expect(read(card(h, 'squat'))).toContain('First time: start light. One set is 5–8 in a row. Stop when you could still do 2 more.');
    expect(read(workout([['pushup', 1, '5-15', 45]]))).toContain('First time: one set is 5–15 in a row. Stop when you could still do 2 more.');
    expect(read(workout([['plank', 1, '20-40 s', 45]]))).toContain('First time: one set is one hold of 20–40 s. Stop when you can’t keep the position.');
  });
  it('names its muscles with the how-to, where someone looks for them', async () => {
    const { exerciseSheet } = await import('../src/views/exercise');
    expect(read(card(workout(plan), 'squat'))).not.toContain('hips');
    expect(read(exerciseSheet('squat').body)).toContain('Works your thighs and hips.');
  });
  it('does not repeat the unit inside every empty box', () => {
    workout(plan);
    const { body } = stage('squat');
    expect(body).not.toMatch(/placeholder="(kg|reps)"/);
    expect(body.match(/<span>(kg|reps)<\/span><\/label>/g)).toEqual(['<span>kg</span></label>', '<span>reps</span></label>']);
  });
});

describe('sets that were done, in words', () => {
  const row = (kg: number | '', r: number | '', rir?: number): SetRow => ({ kg, r, ok: 1, ...(rir == null ? {} : { rir }) }) as SetRow;
  it('say the weight once for sets in a row that had it, and never "0 left" beside a number', () => {
    expect(setsText([row(62.5, 8, 2), row(62.5, 8, 1), row(62.5, 7, 0), row(62.5, 7, 0)], false)).toBe('62.5 kg × 8, 8, 7, 7');
    expect(setsText([row(80, 5), row(80, 5), row(70, 8)], false)).toBe('80 kg × 5, 5, 70 kg × 8');
    expect(setsText([row('', 12), row('', 10), row('', 8)], false)).toBe('12, 10, 8 reps');
    expect(setsText([row('', 1)], false)).toBe('1 rep');
    expect(setsText([row('', 45), row('', 40)], true)).toBe('45 s, 40 s');
    expect(setsText([row(10, 40), row(10, 40)], true)).toBe('10 kg × 40 s, 40 s');
    expect(setsText([row(60, ''), row('', '')], false)).toBe('60 kg, done');
    expect(setsText([row('', ''), row('', '')], false)).toBe('2 sets done');
    expect(setsText([row('', '')], false)).toBe('1 set done');
  });
  it('are a line of text everywhere, with no boxes around them and nothing said twice', () => {
    const plan: Prescription[] = [['bench', 2, '5-8', 180], ['squat', 2, '5-8', 180]];
    app.S.lifts.old = { id: 'old', day: 'UA', date: '2026-12-15', name: 'Upper A', plan, t0: 1, t1: 2, done: 1, ex: { bench: [row(60, 8, 1), row(60, 7, 0)], squat: [row(80, 5), row(80, 5)] } };
    const s: Session = { id: 'now', day: 'UA', date: today(), name: 'Upper A', plan, t0: Date.now(), done: 0, ex: { bench: open(2), squat: [row(90, 5), row(90, 4)] } };
    app.S.lifts.now = s;
    const { body } = stage('bench');
    expect(read(body)).toContain('Last time: 60 kg × 8, 7 Today, try the same weight and one more rep.');
    expect(body.match(/60&nbsp;kg&nbsp;×&nbsp;8, 7/g)).toHaveLength(1);
    // a finished one: each set says what it was on its own button
    expect(read(stage('squat').body)).toContain('Set 1 90 × 5 Set 2 90 × 4');
    // and in a workout opened again to fix it, its name, Done and its sets are what the button says as well
    s.done = 1;
    const h = wideOpen(s);
    expect(card(h, 'squat')).not.toContain('aria-label');
    expect(read(card(h, 'squat'))).toContain('Barbell back squat Done 90 kg × 5, 4 . Open to change');
    expect(read(pastSets(app.S.lifts.old))).toContain('Barbell bench press 60 kg × 8, 7');
    expect(h + body + pastSets(app.S.lifts.old)).not.toContain('class="sch');
  });
  it('are read in seconds for a hold with a weight, on its button too', () => {
    workout([['plank', 2, '30-45 s', 45]]);
    app.S.lifts.now.ex.plank[0] = row(10, 40);
    expect(read(stage('plank').body)).toContain('Set 1 10 × 40 s');
  });
  it('ask and show how many more were possible in the same words', () => {
    const plan: Prescription[] = [['bench', 2, '5-8', 180]];
    const s: Session = { id: 'now', day: 'UA', date: today(), name: 'Upper A', plan, t0: Date.now(), done: 0, ex: { bench: [row(60, 8, 2), ...open(1)] } };
    app.S.lifts.now = s;
    app.S.active = 'now';
    expect(read(stage('bench', 0).body)).toContain('Set 1 is done. You could do 2 more.');
    expect(train.vSession({ ...s, done: 1 })).toContain('<span class="sr">Set </span>1 <small>2 more</small><span class="sr">. Change how many more you could do</span>');
    expect(train.rirAsk('bench', 0, s.ex.bench[0])).toContain('How many more could you do?');
  });
});

describe('two exercises done together', () => {
  it('say in the header what comes after a set, and never both a rest and no rest', () => {
    workout([['bench', 3, '5-8', 180, 1], ['row', 3, '6-10', 120], ['curl', 2, '10-15', 60]]);
    expect(stage('bench').head).toBe('Barbell bench press 3 sets of 5–8 reps, then straight to Bent over barbell row');
    expect(stage('row').head).toBe('Bent over barbell row 3 sets of 6–10 reps, rest 2 min, then back to Barbell bench press');
    expect(stage('curl').head).not.toMatch(/straight to|back to/);
  });
});

describe('the buttons of an exercise', () => {
  it('say which exercise they are for when read aloud', () => {
    workout([['bench', 3, '5-8', 180], ['squat', 3, '5-8', 180]]);
    for (const [k, n] of [['bench', 'Barbell bench press'], ['squat', 'Barbell back squat']]) {
      const { body } = stage(k);
      expect(body).toContain(`How to<span class="sr"> do ${n}</span></button>`);
      expect(body).toContain(`<span class="sr">Add set<span class="sr"> to ${n}</span></span></button>`);
      // The set itself stays short ("Set 1 done"): it stands in a group with the exercise's name.
      expect(body).toContain(`role="group" aria-label="${n}"`);
    }
  });
  it('are How to, Add set and Change', () => {
    workout([['squat', 2, '5-8', 180]]);
    const { body } = stage('squat');
    for (const a of ['exshow', 'addset', 'exchg']) expect(body.match(new RegExp(`data-act="${a}"`, 'g')), a).toHaveLength(1);
    expect(body).toContain('<span>Change this exercise<small>Another one, or none</small></span>');
    // Typed in for an earlier day it is a list, with one row under the sets, all three as buttons: Add set over two links took twice the height
    // (owner, 30 December 2026).
    const row = (h: string) => [...h.matchAll(/<button class="(ghost|link)[^"]*"[^>]*data-act="(?:exshow|addset|exchg)"[^>]*>(?:<svg[\s\S]*?<\/svg>)?([^<]*)</g)].map((m) => `${m[1]} ${m[2]}`);
    app.S.lifts.now.back = 1;
    const h = train.vSession(app.S.lifts.now);
    expect(row(h)).toEqual(['ghost Add set', 'ghost How to', 'ghost Change']);
    expect(row(h.slice(h.indexOf('<div class="exdo">')).split('</div>')[0])).toHaveLength(3);
  });
});

describe('the next workout on the Train tab', () => {
  it('lists each exercise with its sets, without a times sign', () => {
    const h = read(train.sessSheet('UA').body);
    expect(h).toContain('Barbell bench press 4 sets of 5–8');
    expect(h).not.toMatch(/\d × /);
  });
  it('says what each workout is in words, in every plan', () => {
    for (const id of Object.keys(PLANS) as PlanId[])
      for (const w of Object.values(planProgramme(id).s)) {
        expect(w.t, w.n).toMatch(/^[A-Z][a-z]+ [a-z- ]+(, (heavier|lighter))?$/);
        expect(w.t, w.n).not.toMatch(/focus|volume|hinge|strength|push$|pull$/i);
      }
  });
  it('still knows a plan that was chosen before its workouts got plain words', () => {
    const old: Record<string, string> = { FA: 'Squat and press', FB: 'Hinge and pull', HA: 'Squat and push', HB: 'Lunge and dip', UA: 'Strength', LA: 'Squat focus', UB: 'Volume', LB: 'Hinge focus' };
    for (const id of Object.keys(PLANS) as PlanId[]) {
      const p = planProgramme(id);
      for (const k of p.order) p.s[k].t = old[k];
      expect(planIdOf(cleanProgramme(p)), id).toBe(id);
    }
    // a workout the person added and named themselves
    const mine = planProgramme('home');
    mine.s.S1 = { n: 'Session 3', t: 'Your session', x: [] };
    mine.order.push('S1');
    expect(cleanProgramme(mine)!.s.S1).toEqual({ n: 'Session 3', t: 'Your own workout', x: [] });
  });
  it('calls a workout a workout, also one just added', () => {
    app.ACT.progadd('', {} as HTMLElement, {} as Event);
    const p = programme();
    expect(p.s[p.order[p.order.length - 1]]).toEqual({ n: 'Workout 5', t: 'Your own workout', x: [] });
    expect(read(train.vTrain())).not.toMatch(/session|programme/i);
  });
});

describe('the card at the top of a workout', () => {
  const at = (min: number, done = false) => {
    workout([['squat', 1, '5-8', 180]]);
    const s = app.S.lifts.now;
    s.t0 = Date.now() - min * 60000 - 1000;
    if (done) s.ex.squat[0] = { kg: 60, r: 8, ok: 1 };
    lookAt(s); // whatever comes next
    return train.vSession(s);
  };
  it('says no minutes until one has passed: it was "1 min" at once', () => {
    expect(at(0)).toContain('id="spmin" hidden>');
    expect(at(1)).toContain('id="spmin">1 min<');
    expect(at(12)).toContain('id="spmin">12 min<');
    expect(at(900)).toContain('id="spmin" hidden>'); // left open since yesterday: no workout takes that long
  });
  it('leads to the walk once every set of a gym plan is done', () => {
    expect(read(at(5, true))).toMatch(/Every set is done .*To finish: walk uphill .*Finish workout/);
  });
});

describe('the time a workout took', () => {
  it('is “10 minutes, about”, after a workout and on a day of the log: it was “10 about, in minutes”', () => {
    const s = (t1?: number): Session => ({ id: 'x', day: 'own', name: 'Legs', date: today(), plan: [['squat', 3, '5-8', 150]], ex: { squat: [1, 2, 3].map(() => ({ kg: 50, r: 5, ok: 1 as const })) }, t0: 0, ...(t1 && { t1 }), done: 1 });
    for (const show of [(x: Session) => pastSets(x), (x: Session) => train.doneSheet(x).body]) {
      expect(read(show(s()))).toMatch(/\b\d+ minutes, about\b/);
      expect(read(show(s()))).not.toContain('about, in');
      expect(read(show(s(8 * 60e3)))).toMatch(/\b8 minutes(?!,)/); // the clock was believed
    }
  });
});

describe('a ready workout', () => {
  it('says what its button does with it, in the same word before and after', () => {
    const tap = (a: string, k: string) => app.ACT[a](k, { closest: () => null, dataset: { k } } as never, {} as Event);
    tap('wkopen', 'push45');
    expect(read(page.html())).toContain('Save to My workouts');
    // Four grey pills said the same: they looked like something to tap (owner, 30 December 2026).
    expect(read(page.html())).toMatch(/Chest, shoulders and triceps \d+ min, in the gym, \d+ sets, about \d+ kcal \d+ exercises/);
    expect(page.html()).toMatch(/<p class="note num wfact">/);
    expect(page.html()).not.toContain('<ul class="wfact');
    tap('wkkeep', 'push45');
    expect(read(page.html())).toContain('In My workouts');
    expect(page.message()).toContain('Saved to My workouts');
    app.closeSheet();
  });
});

describe('the words for muscles and how to move', () => {
  const gym = /\b(quads?|delts?|lats|adductors|hip flexors|hinge|brace|scapula|pelvis|parallel|dead hang|neutral grip|superset|slack|heave|clash)/i;
  it('are the ones people use', () => {
    for (const [k, e] of Object.entries(LIB)) {
      expect(e.m, k).not.toMatch(gym);
      for (const c of e.c) expect(c, k).not.toMatch(gym);
    }
  });
  it('keep the home exercises free of anything to buy', () => {
    for (const e of Object.values(HOME_EX)) expect(e.c.join(' ')).not.toMatch(/dumbbell|machine|cable/i);
  });
});
