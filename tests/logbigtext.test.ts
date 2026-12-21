import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setState } from '../src/app';
import { defaultState } from '../src/state';

// At large text the log sheet had the day, the meal and the other ways to add above the search box, so the most used
// foods started near the bottom of the screen (audit finding 5 in #237). From large text up, the other ways to add
// fold into one chip, More ways to add, so they take one row and stay one tap away.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' || k === 'renderSheet' || k === 'render' || k === 'save' || k === 'toast' ? none : t[k as string]) });
});

let big = false;
let mod: typeof import('../src/views/food');
beforeAll(async () => {
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.stubGlobal('document', {
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    activeElement: null,
    documentElement: { classList: { contains: (c: string) => c === 'bigtext' && big } },
  });
  vi.stubGlobal('window', { setTimeout: () => 0, addEventListener: () => {} });
  mod = await import('../src/views/food');
});
beforeEach(() => setState(defaultState()));

const order = (body: string) => [body.indexOf('id="fq"'), body.indexOf('aria-label="Other ways to add"'), body.indexOf('id="fres"')];

describe('the log sheet at large text', () => {
  it('keeps the other ways to add between the search box and the results at normal text', () => {
    big = false;
    mod.openLog('b');
    const [q, tools, res] = order(mod.foodSheet().body);
    expect(q).toBeLessThan(tools);
    expect(tools).toBeLessThan(res);
  });
  it('folds them into one chip from large text up, still between the search box and the results', () => {
    big = true;
    mod.openLog('b');
    const body = mod.foodSheet().body;
    expect(body).toMatch(/<details class="tmore"><summary class="chip">More ways to add<\/summary><div class="chips wrapc tools"/);
    const [q, tools, res] = order(body);
    expect(q).toBeLessThan(tools);
    expect(tools).toBeLessThan(res);
    expect(body).toContain('data-k="quick">Calories only');
  });
});
