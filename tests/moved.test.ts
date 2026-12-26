import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState, type State } from '../src/state';
import { goesOn } from '../src/moved';
import { standIn } from './page';

// The website moved from cut-to-90.vercel.app to calsandreps.vercel.app on 26 December 2026. The old address stays: apps
// installed before play their videos through it, and a browser keeps a log for each address apart. Nobody may lose one.
const OLD = 'cut-to-90.vercel.app',
  NEW = 'https://calsandreps.vercel.app/';
standIn();
const { setState } = await import('../src/app');
const { movedCard } = await import('../src/views/moved');
setState(defaultState());
let went = '';
const at = (hostname: string, hash = '') => vi.stubGlobal('location', { hostname, hash, search: '', replace: (u: string) => (went = u) });
const profile = { sex: 'f' as const, age: 34, heightCm: 160, startKg: 72, goalKg: 62, activity: 1.375, pace: 0.5, diet: 'veg' as const };
beforeEach(() => void (went = ''));

describe('the old web address', () => {
  it('leads on to the same place at the new one when nothing is kept there', () => {
    at(OLD, '#meals');
    expect(goesOn(defaultState())).toBe(true);
    expect(went).toBe(`${NEW}#meals`);
  });
  it('is never left while anything is kept there', () => {
    at(OLD);
    const kept: Partial<State>[] = [
      { profile }, { days: { '2026-12-01': { e: [], w: 250 } } }, { weights: { '2026-12-01': 72 } }, { tape: { '2026-12-01': { waist: 80 } } },
      { myFoods: [{ id: 'u-1', name: 'Poha', src: 'u', v: [180], portions: [] }] }, { favs: [{ id: 'f1', name: 'Poha', e: [] } as never] }, { lifts: { w1: { id: 'w1', day: 'A', date: '2026-12-01', ex: {}, t0: 1, done: 1 } } },
    ]; // prettier-ignore
    for (const s of kept) expect(goesOn({ ...defaultState(), ...s }), Object.keys(s)[0]).toBe(false);
    expect(went).toBe('');
  });
  it('tells who has a log there how to bring it along', () => {
    at(OLD);
    const h = movedCard();
    for (const w of ['This website has a new address', 'calsandreps.vercel.app', 'data-act="export"', 'Restore a backup', `<a class="btn" href="${NEW}">Open the new address</a>`]) expect(h).toContain(w);
  });
  it('means nothing anywhere else: at the new address, in the Android app, on a computer', () => {
    for (const host of ['calsandreps.vercel.app', 'localhost', 'cut-to-90.vercel.app.example.com']) {
      at(host);
      expect(goesOn(defaultState()), host).toBe(false);
      expect(movedCard(), host).toBe('');
    }
  });
});

describe('what the website’s server does with it', () => {
  const v = JSON.parse(readFileSync('vercel.json', 'utf8')) as { redirects: { source: string; destination: string; has?: { type: string; value: string }[] }[]; headers: { source: string; has?: { value: string }[]; headers: { key: string; value: string }[] }[] };
  it('sends on only the two pages that keep nothing: never the app, and never the page the videos of older apps go through', () => {
    expect(v.redirects.map((r) => [r.source, r.destination])).toEqual([['/privacy.html', `${NEW}privacy.html`], ['/delete-account.html', `${NEW}delete-account.html`]]);
    // Only from there, or the new address would send people round in circles.
    for (const r of v.redirects) expect(r.has).toEqual([{ type: 'host', value: OLD }]);
  });
  it('asks search engines to forget it, and only it', () => {
    const h = v.headers.filter((x) => x.headers.some((y) => y.key === 'X-Robots-Tag'));
    expect(h).toEqual([{ source: '/(.*)', has: [{ type: 'host', value: OLD }], headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }]);
  });
});
