import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session } from '../src/state';
import { addDays, today } from '../src/util';

// What the next workout holds is seen before it begins (owner, 31 December 2026, of the prototype: “Yes this looks good”), under the coloured card of the
// old look (their plan of 2 January 2027).
const page = standIn();
const app = await import('../src/app');
const { nextUp } = await import('../src/views/nextup');
const { trainHome } = await import('../src/views/trainhome');
const css = readFileSync('src/styles.css', 'utf8');

const w = { id: 'w', n: 'Chest', kind: 'upper' as const, at: 'gym' as const, pic: 'bench', from: 'mine' as const, x: [['bench', 2, '5-8', 150], ['pushup', 2, '8-12', 60]] as never };
beforeEach(() => {
  app.setState(defaultState());
  const past: Session = { id: 'old', day: 'own', name: 'Chest', date: addDays(today(), -3), plan: w.x, ex: { bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 62.5, r: 7, ok: 1 }], pushup: [{ kg: '', r: 12, ok: 1 }] }, t0: 1, done: 1 }; // prettier-ignore
  app.S.lifts = { old: past };
});

describe('the next workout on the first page of Train', () => {
  it('keeps its coloured card with Start, and lists all its exercises under it with sets, reps and the weight of last time', () => {
    const html = nextUp(w);
    expect(html).toContain('class="wc whero"');
    expect(html).toMatch(/data-act="wkstart" data-k="w">Start/);
    expect(html.indexOf('wkstart')).toBeLessThan(html.indexOf('data-act="tnex"'));
    expect([...html.matchAll(/data-act="tnex" data-k="(\w+)"/g)].map((m) => m[1])).toEqual(['bench', 'pushup']);
    expect(html.replace(/&nbsp;|\u00a0/g, ' ').replace(/<\/?span[^>]*>/g, '')).toContain('2 sets of 5–8 reps');
    expect(html).toContain('<span class="tnkg num"><span class="sr">Last time </span>62.5&nbsp;kg</span>');
    expect(html.match(/class="tnkg/g)).toHaveLength(1); // nothing is said where nothing was weighed
  });
  it('asks for exercises when it has none, and has no list then', () => {
    const html = nextUp({ ...w, x: [] });
    expect(html).toContain('Add exercises');
    expect(html).not.toMatch(/wkstart|tnex/);
  });
  it('gives way to a workout that is in progress, list and all', () => {
    expect(trainHome('', '')).toContain('data-act="tnex"');
    expect(trainHome('<i>running</i>', '')).not.toMatch(/data-act="tnex"|whero/);
  });
});

describe('a tap on an exercise of the next workout', () => {
  const row = (k: string, on: () => boolean, set: (v: boolean) => void) => ({ dataset: { k }, getAttribute: () => String(on()), setAttribute: (_: string, v: string) => set(v === 'true') });
  it('shows the coach doing it on the card, in place of the cover, and a second tap brings the cover back; nothing opens and nothing starts', () => {
    nextUp(w);
    const on: Record<string, boolean> = { bench: false, pushup: false },
      fig = { innerHTML: '', firstElementChild: null },
      cls = new Set<string>(),
      hero = { querySelector: () => fig, classList: { toggle: (c: string, v: boolean) => void (v ? cls.add(c) : cls.delete(c)) } },
      rows = Object.keys(on).map((k) => row(k, () => on[k], (v) => (on[k] = v))),
      list = { dataset: { w: 'w' }, querySelectorAll: () => rows },
      plain = page.doc.querySelector;
    page.doc.querySelector = (q: string) => (q === '#view .whero' ? (hero as never) : plain(q));
    const tap = (i: number) => app.ACT.tnex(rows[i].dataset.k, { ...rows[i], closest: () => list } as never, {} as Event);
    const before = JSON.stringify(app.S.lifts);
    tap(1);
    expect(on).toEqual({ bench: false, pushup: true });
    expect([...cls]).toEqual(['man']);
    expect(fig.innerHTML).toMatch(/<img class="tnp[^"]*" src="[^"]*pushup/);
    expect(nextUp(w)).toMatch(/whero man[^]*data-k="pushup" aria-pressed="true"/); // and it stays so when the page is drawn again
    tap(0);
    expect(on).toEqual({ bench: true, pushup: false });
    tap(0);
    expect(on).toEqual({ bench: false, pushup: false });
    expect([...cls]).toEqual([]);
    expect(nextUp(w)).not.toMatch(/whero man|aria-pressed="true"/);
    expect([JSON.stringify(app.S.lifts), app.S.active]).toEqual([before, defaultState().active]);
    page.doc.querySelector = plain;
  });
  // The cover had the class of the picture at the head of a workout's sheet, which shifts it by 16 px: a darker strip stood at the right of the card.
  it('leaves the cover where it was: what is said about it is only how it fades', () => {
    const cls = /<img class="(\w+)"/.exec(nextUp(w))![1];
    const rules = [...css.matchAll(new RegExp(`([^{}]*\\.${cls}(?![\\w-])[^{}]*)\\{([^}]*)\\}`, 'g'))].map((m) => m[2]);
    expect(rules).toEqual(['transition:opacity 200ms var(--out)', 'opacity:0']);
  });
  it('shows one pose: its picture holds two, and beside each other they were two half people', () => {
    expect(css).toContain('.tnp{display:block;flex:none;width:var(--q);height:var(--q);object-fit:cover;object-position:0 50%}');
    expect(css).toContain('.tnp.b{object-position:100% 50%}');
  });
  it('has rows of 48 px and more, which wrap at large text', () => {
    expect(css).toMatch(/\.tnl button\{[^}]*min-height:(?:5[0-9]|6[0-9])px/);
    expect(css).toMatch(/\.hugetext \.tnl button\{[^}]*flex-wrap:wrap/);
  });
});
