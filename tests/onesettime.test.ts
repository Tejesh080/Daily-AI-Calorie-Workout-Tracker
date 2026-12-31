import { beforeEach, describe, expect, it } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, today } from '../src/util';

// A workout in progress is one exercise and one set at a time, and the first page of Train shows what the next one holds (owner, 31 December 2026, of the
// prototype: “Yes this looks good”).
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const { lookAt, onShow, stageHead, stepOf } = await import('../src/views/setstage');
const { nextUp } = await import('../src/views/nextup');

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

describe('a step of the wheel', () => {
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

describe('the next workout on the first page', () => {
  const w = { id: 'w', n: 'Chest', kind: 'upper' as const, at: 'gym' as const, pic: '', from: 'mine' as const, x: [['bench', 2, '5-8', 150], ['pushup', 2, '8-12', 60]] as never };
  it('lists all its exercises with what was lifted last, one of them on show, and Start', () => {
    const html = nextUp(w);
    expect([...html.matchAll(/data-act="tnex" data-k="(\w+)" aria-pressed="(\w+)"/g)].map((m) => m.slice(1))).toEqual([['bench', 'true'], ['pushup', 'false']]); // prettier-ignore
    expect(html).toContain('62.5&nbsp;kg');
    expect(html.match(/class="tnkg/g)).toHaveLength(1); // nothing is said where nothing was weighed
    expect(html).toMatch(/data-act="wkstart" data-k="w">Start workout/);
  });
  it('asks for exercises when it has none', () => {
    const html = nextUp({ ...w, x: [] });
    expect(html).toContain('Add exercises');
    expect(html).not.toContain('wkstart');
  });
});
