import { beforeEach, describe, expect, it } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, today } from '../src/util';

// A workout in progress is one exercise and one set at a time (owner, 31 December 2026, of the prototype: “Yes this looks good”), in the old look since
// 2 January 2027.
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const { lookAt, onShow, stageHead, stepOf } = await import('../src/views/setstage');

const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: { k }, querySelectorAll: () => [] } as never, {} as Event);
const set = (kg: number | '', r: number | '' = '', ok: 0 | 1 = 0): SetRow => ({ kg, r, ok });
const now = () => app.S.lifts.now;
/** What the one large button says and does. */
const button = () => {
  const html = train.vSession(now()),
    all = [...html.matchAll(/<div class="sgo">(<button[^>]*data-act="(\w+)"[^>]*>(.*?)<\/button>)<\/div>/g)];
  expect(all).toHaveLength(1);
  return `${all[0][2]}: ${all[0][3].replace(/<[^>]+>/g, '')}`;
};
beforeEach(() => {
  app.setState(defaultState());
  const past: Session = { id: 'old', day: 'own', name: 'Chest', date: addDays(today(), -3), plan: [['bench', 2, '5-8', 150], ['pushup', 2, '8-12', 60]], ex: { bench: [set(62.5, 8, 1), set(62.5, 7, 1)], pushup: [set('', 12, 1), set('', 11, 1)] }, t0: 1, done: 1 }; // prettier-ignore
  app.S.lifts = { old: past, now: { ...past, id: 'now', date: today(), ex: { bench: [set(62.5), set(62.5)], pushup: [set(''), set('')] }, t0: Date.now(), done: 0 } };
  app.S.active = 'now';
  lookAt(now());
});

describe('a workout in progress', () => {
  it('goes from the first set to the last with the one button, whatever comes next, and no other tap is needed', () => {
    const said: string[] = [];
    for (let i = 0; i < 12; i++) {
      const b = button();
      said.push(b);
      if (b.startsWith('finish')) break;
      const k = train.vSession(now()).match(/<div class="sgo"><button[^>]*data-k="([^"]+)"/)![1];
      tap(b.split(':')[0], k);
    }
    expect(said).toEqual(['tickset: Set 1 done', 'tickset: Set 2 done', 'setat: Next: Push-up', 'tickset: Set 1 done', 'tickset: Set 2 done', 'finish: Finish workout']);
    expect(now().ex.bench.map((x) => [x.kg, x.r, x.ok])).toEqual([[62.5, 8, 1], [62.5, 7, 1]]); // prettier-ignore
  });
  it('shows another set or exercise without changing a number, and leads back from a set that is done', () => {
    tap('tickset', 'bench|0');
    const before = JSON.stringify(now().ex);
    tap('exat', 'pushup');
    expect(stageHead(now()).title).toBe('Push-up');
    tap('setat', 'bench|0');
    expect(onShow(now())).toEqual(['bench', 0]);
    expect(button()).toBe('setat: Go on to set 2');
    expect(JSON.stringify(now().ex)).toBe(before);
  });
  it('does not ask about the set just ticked under another one that is done', async () => {
    tap('tickset', 'bench|0');
    await new Promise((r) => setTimeout(r, 450)); // a second tap at once is a finger that bounced
    lookAt(now(), 'bench', 1);
    tap('tickset', 'bench|1');
    tap('setat', 'bench|0');
    const html = train.vSession(now());
    expect(html).not.toContain('How many more could you do?');
    expect(html).toContain('Set 1 is done.');
  });
  it('has every exercise and every set within one tap, and says which is on show and which is done', () => {
    tap('tickset', 'bench|0');
    const html = train.vSession(now());
    expect([...html.matchAll(/data-act="exat" data-k="(\w+)" aria-pressed="(\w+)"/g)].map((m) => m.slice(1))).toEqual([['bench', 'true'], ['pushup', 'false']]); // prettier-ignore
    expect([...html.matchAll(/data-act="setat" data-k="([^"]+)" aria-pressed="(\w+)"( class="ok")?/g)].map((m) => [m[1], m[2], !!m[3]])).toEqual([['bench|0', 'false', true], ['bench|1', 'true', false]]); // prettier-ignore
    expect(html).toContain('2 of 2: Push-up');
  });
  it('closes every box it opens, so what stands after it is not drawn inside', () => {
    for (const look of [() => lookAt(now()), () => lookAt(now(), 'pushup')]) {
      look();
      const html = train.vSession(now());
      expect(html.match(/<div\b/g)!.length).toBe(html.match(/<\/div>/g)!.length);
    }
  });
});

describe('the warm-up line', () => {
  const warm = () => train.vSession(now()).match(/<p class="plates warm num"[^>]*data-l="([^"]*)">([^<]*)<\/p>/)?.slice(1);
  it('stands under a barbell lift with a weight until its first set is done, and not under another exercise', () => {
    expect(warm()?.[0]).toBe('Warm up');
    expect(warm()?.[1]).toMatch(/\d/);
    tap('tickset', 'bench|0');
    tap('setat', 'bench|1');
    expect(warm()).toEqual(['', '']);
    tap('exat', 'pushup');
    expect(warm()).toBeUndefined();
  });
});

describe('the focus after a set', () => {
  it('goes on to the button of the next set, where the pressed one has gone, without scrolling to it', () => {
    const got: unknown[] = [],
      plain = page.doc.querySelector;
    page.doc.querySelector = (q: string) => (q === '#view .sgo .btn' ? ({ focus: (o: unknown) => got.push(o) } as never) : plain(q));
    tap('tickset', 'bench|0');
    expect(got).toEqual([]); // a tap that never had the focus moves none
    page.doc.activeElement = { closest: (q: string) => (q === '.sgo' ? {} : null) };
    tap('tickset', 'bench|1');
    expect(got).toEqual([{ preventScroll: true }]);
    page.doc.activeElement = null;
    page.doc.querySelector = plain;
  });
});

describe('a step of − and +', () => {
  it('is 2.5 kg, and 1 kg under 10, always onto the grid', () => {
    expect([stepOf(60, 1, 'kg'), stepOf(60, -1, 'kg'), stepOf(61, 1, 'kg'), stepOf(61, -1, 'kg')]).toEqual([62.5, 57.5, 62.5, 60]);
    expect([stepOf(6, 1, 'kg'), stepOf(10, -1, 'kg'), stepOf(10, 1, 'kg'), stepOf(7.5, 1, 'kg')]).toEqual([7, 9, 12.5, 8]);
  });
  it('begins a barbell at the bar itself, which weighs 20 kg, and stops at nothing', () => {
    expect(stepOf(0, 1, 'kg', false, true)).toBe(20);
    expect(stepOf(0, 1, 'kg')).toBe(1);
    expect(stepOf(0, -1, 'kg')).toBe(0);
  });
  it('is one rep, or five seconds of a hold', () => {
    expect([stepOf(8, 1, 'r'), stepOf(8, -1, 'r'), stepOf(0, -1, 'r')]).toEqual([9, 7, 0]);
    expect([stepOf(40, 1, 'r', true), stepOf(42, 1, 'r', true), stepOf(42, -1, 'r', true)]).toEqual([45, 45, 40]);
  });
});

describe('− and + beside a number', () => {
  /** A box of the page, as a tap on − or + finds it. */
  const boxed = (key: string, value: string, placeholder = '') => {
    const told: string[] = [],
      box = { value, placeholder, dispatchEvent: (e: Event) => void told.push(e.type) },
      plain = page.doc.querySelector;
    page.doc.querySelector = (q: string) => (q.includes(key.split('|')[0]) && q.includes('data-set') ? (box as never) : plain(q));
    return { box, told, done: () => void (page.doc.querySelector = plain) };
  };
  const step = (k: string, f: 'less' | 'more') => app.ACT.setstep(k, { dataset: { k, f }, closest: () => null } as never, {} as Event);
  it('stand at the weight and at the reps, say what they do, and change the box as typing does', () => {
    const html = train.vSession(now());
    expect([...html.matchAll(/data-act="setstep" data-k="([^"]+)" data-f="(\w+)" aria-label="([^"]+)"/g)].map((m) => m.slice(1))).toEqual([
      ['bench|0|kg', 'less', 'Less weight'],
      ['bench|0|kg', 'more', 'More weight'],
      ['bench|0|r', 'less', 'One rep less'],
      ['bench|0|r', 'more', 'One rep more'],
    ]);
    const b = boxed('bench|0|kg', '62.5');
    step('bench|0|kg', 'more');
    expect(b.box.value).toBe('65');
    expect(b.told).toEqual(['input', 'change']);
    b.done();
  });
  it('begin at the grey number when the box is empty, and do nothing at the end of the way', () => {
    const r = boxed('bench|0|r', '', '8');
    step('bench|0|r', 'less');
    expect(r.box.value).toBe('7');
    r.done();
    const none = boxed('pushup|0|kg', '0');
    step('pushup|0|kg', 'less');
    expect(none.told).toEqual([]);
    none.done();
  });
});

describe('a workout that is not in progress', () => {
  it('stays the list of all its sets: one that is over, and one typed in for an earlier day', () => {
    const old = train.vSession(app.S.lifts.old);
    expect(old).toContain('Save changes');
    expect(old).not.toContain('class="sgo"');
    Object.assign(now(), { date: addDays(today(), -2), back: 1 });
    expect(train.vSession(now())).toContain('class="sets');
    expect(train.vSession(now())).not.toContain('class="sgo"');
  });
  it('one begun before this change opens, with what was ticked, and can be finished', () => {
    // As an older version saved it: some sets done, and nothing that says what is on show.
    const s: Session = { ...now(), id: 'begun', ex: { bench: [set(62.5, 8, 1), set(62.5, 7, 1)], pushup: [set('', 12, 1), set('')] } };
    app.S.lifts = { ...app.S.lifts, begun: s };
    app.S.active = 'begun';
    expect(onShow(s)).toEqual(['pushup', 1]);
    expect(train.vSession(s)).toContain('data-act="tickset" data-k="pushup|1">Set 2 done<');
    tap('tickset', 'pushup|1');
    lookAt(s);
    tap('setrir', 'pushup|1|2'); // the last question of all, where there is one
    expect(s.ex.pushup.map((x) => x.ok)).toEqual([1, 1]);
    expect(train.vSession(s)).toContain('data-act="finish">Finish workout');
  });
});
