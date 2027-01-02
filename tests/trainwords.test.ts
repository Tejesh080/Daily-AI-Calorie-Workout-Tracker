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
/** One exercise's card, up to the next one. */
const card = (html: string, k: string) => html.slice(html.indexOf(`id="${train.exDomId(k)}"`)).split(/<div class="ex(?: [a-z ]+)?" id=/)[0];
beforeEach(() => app.setState(defaultState()));

describe('an exercise in a workout', () => {
  const plan: Prescription[] = [['squat', 4, '5-8', 180], ['bss', 3, '8-12 each leg', 90], ['plank', 3, '30-45 s', 45], ['u:Chin up', 1, 'as many as you can', 0], ['curl', 1, '1', 60]];
  it('says what to do in one plain line under its name', () => {
    const h = workout(plan);
    expect(read(card(h, 'squat'))).toContain('Barbell back squat 4 sets of 5–8 reps, rest 3 min');
    expect(read(card(h, 'bss'))).toContain('Bulgarian split squat 3 sets of 8–12 reps each leg, rest 90 s');
    expect(read(card(h, 'plank'))).toContain('Plank 3 sets of 30–45 s, rest 45 s');
    expect(read(card(h, 'u:Chin up'))).toContain('Chin up 1 set, as many as you can');
    expect(read(card(h, 'curl'))).toContain('1 set of 1 rep, rest 60 s');
    expect(h).not.toContain('·');
  });
  it('has nothing above its name, and the card at the top does not say again which one it is', () => {
    const h = workout(plan);
    expect(h).not.toContain('class="exn"');
    // “Up next: Barbell back squat” stood right over the card of the squat, with the coach at work in it.
    expect(read(train.progressCard(app.S.lifts.now))).toMatch(/^0 of 12 sets/);
    expect(read(train.progressCard(app.S.lifts.now))).not.toMatch(/Up next|squat/);
    expect(h.match(/<h2 id="[^"]+"><span class="sr">Now: <\/span>/g)).toHaveLength(1);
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
    const h = workout(plan);
    expect(h).not.toContain('placeholder="kg"');
    expect(read(card(h, 'squat'))).toContain('kg Reps');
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
    const h = wideOpen(s);
    expect(read(card(h, 'bench'))).toContain('Last time: 60 kg × 8, 7 Today, try the same weight and one more rep.');
    expect(h.match(/60&nbsp;kg&nbsp;×&nbsp;8, 7/g)).toHaveLength(1);
    // a finished one: its name, Done and its sets are what the button says as well
    expect(card(h, 'squat')).not.toContain('aria-label');
    expect(read(card(h, 'squat'))).toContain('Barbell back squat Done 90 kg × 5, 4 . Open to change');
    expect(read(pastSets(app.S.lifts.old))).toContain('Barbell bench press 60 kg × 8, 7');
    expect(h + pastSets(app.S.lifts.old)).not.toContain('class="sch');
  });
  it('ask and show how many more were possible in the same words', () => {
    const plan: Prescription[] = [['bench', 2, '5-8', 180]];
    const s: Session = { id: 'now', day: 'UA', date: today(), name: 'Upper A', plan, t0: Date.now(), done: 0, ex: { bench: [row(60, 8, 2), ...open(1)] } };
    const h = train.vSession(s);
    expect(h).toContain('<span class="sr">Set </span>1 <small>2 more</small><span class="sr">. Change how many more you could do</span>');
    expect(train.rirAsk('bench', 0, s.ex.bench[0])).toContain('How many more could you do?');
  });
});

describe('two exercises done together', () => {
  it('say in one short line each what comes after a set, and never both a rest and no rest', () => {
    const h = workout([['bench', 3, '5-8', 180, 1], ['row', 3, '6-10', 120], ['curl', 2, '10-15', 60]]);
    expect(read(card(h, 'bench'))).toContain('3 sets of 5–8 reps No rest: go straight to Bent over barbell row');
    expect(read(card(h, 'bench'))).not.toContain('3 min');
    expect(read(card(h, 'row'))).toContain('3 sets of 6–10 reps, rest 2 min Then back to Barbell bench press');
    expect(read(card(h, 'curl'))).not.toMatch(/No rest|Then back/);
  });
});

describe('the buttons of an exercise', () => {
  it('say which exercise they are for when read aloud: a workout has the same ones on every card', () => {
    const h = workout([['bench', 3, '5-8', 180], ['squat', 3, '5-8', 180]]);
    for (const [k, n] of [['bench', 'Barbell bench press'], ['squat', 'Barbell back squat']]) {
      const c = card(h, k);
      expect(c).toContain(`How to<span class="sr"> do ${n}</span></button>`);
      expect(c).toContain(`Add set<span class="sr"> to ${n}</span></button>`);
      // The sets themselves stay short ("Set 1 done"): the card is a group with the exercise's name.
      expect(c).toContain(`role="group" aria-labelledby="ex-${k}-n"`);
      expect(c).toContain(`<h2 id="ex-${k}-n">`);
    }
  });
  it('are How to, Add set and Change', () => {
    const plan: Prescription[] = [['squat', 2, '5-8', 180]];
    // One row under the sets, all three as buttons: Add set over two links took twice the height (owner, 30 December 2026).
    const row = (h: string) => [...h.matchAll(/<button class="(ghost|link)[^"]*"[^>]*data-act="(?:exshow|addset|exchg)"[^>]*>(?:<svg[\s\S]*?<\/svg>)?([^<]*)</g)].map((m) => `${m[1]} ${m[2]}`);
    workout(plan);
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
    return train.progressCard(s);
  };
  it('says no minutes until one has passed: it was "1 min" at once', () => {
    expect(at(0)).toContain('id="spmin" hidden>');
    expect(at(1)).toContain('id="spmin">1 min<');
    expect(at(12)).toContain('id="spmin">12 min<');
  });
  it('leads to the walk once every set of a gym plan is done', () => {
    expect(read(at(5, true))).toContain('All sets done. Finish with the walk.');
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
