import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { merge } from '../src/merge';
import { NKEYS } from '../src/nutrients';
import { cleanFav, defaultState, migrate, type Entry, type State } from '../src/state';
import { applyRecord, recKey, recName, toRecords } from '../src/sync/records';
import { addDays } from '../src/util';

// Favourites and the row that is pulled to the left (the owner, 26 December 2026: "this option like this to swipe to delete or log
// again and a add to favorite button", "add their favorite item into favorites and go to favorites and log from there").
const page = standIn();
const app = await import('../src/app');
const favs = await import('../src/favs');
const food = await import('../src/views/food');
const swipe = await import('../src/views/swipe');
const saved = await import('../src/views/saved');
const { foldAll, showDay, vToday } = await import('../src/views/today');
const { mealRows } = await import('../src/views/foodlog');
const { openEntry } = await import('../src/views/edit');
await import('../src/views/dish');

const T = '2026-12-25',
  Y = addDays(T, -1);
const css = readFileSync('src/styles.css', 'utf8');
const v = (kcal: number) => NKEYS.map((k) => (k === 'kcal' ? kcal : k === 'protein' ? 10 : 1));
const eaten = (id: string, name: string, o: Partial<Entry> = {}): Entry => ({ id, slot: 'l', name, fid: null, g: 200, v: v(300), t: new Date(`${Y}T13:00:00`).getTime(), ...o });
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {} } as unknown as HTMLElement, {} as Event);
const day = (d = T) => app.S.days[d]?.e ?? [];
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.:])/g, '$1').trim();
const DISH = { id: 'd1', n: 'Rajma chawal' };
const two = () => [eaten('a', 'Rajma', { dish: DISH, fid: 'u-r' }), eaten('b', 'Rice', { dish: DISH, x: ['iron'] })];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T13:30:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 76, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  app.closeSheet();
  return () => vi.useRealTimers();
});

describe('a favourite', () => {
  it('is what was logged, and stays as it is when the log changes or goes', () => {
    app.S.days[Y] = { e: two() };
    expect(favs.toggleFav(day(Y), 'Rajma chawal')).toBe(true);
    day(Y)[0].v[0] = 9999;
    app.S.days[Y].e = [];
    const [f] = app.S.favs!;
    expect(f).toMatchObject({ name: 'Rajma chawal', es: [{ name: 'Rajma', g: 200, fid: 'u-r' }, { name: 'Rice', x: ['iron'] }] });
    expect(f.es[0].v[0]).toBe(300);
    for (const k of ['id', 'slot', 't', 'dish']) expect(f.es[0]).not.toHaveProperty(k);
  });
  it('is logged as one meal under its name, each time as foods of its own', () => {
    favs.toggleFav(two(), 'Rajma chawal');
    const id = app.S.favs![0].id;
    const first = favs.logFav(id, T, 'd');
    vi.setSystemTime(Date.now() + 60_000);
    const again = favs.logFav(id, T, 'd');
    expect(day().map((e) => [e.name, e.slot, e.dish?.n])).toEqual(Array(2).fill([['Rajma', 'd', 'Rajma chawal'], ['Rice', 'd', 'Rajma chawal']]).flat());
    expect(new Set(day().map((e) => e.id)).size).toBe(4);
    expect(first[0].dish!.id).toBe(first[1].dish!.id);
    expect(first[0].dish!.id).not.toBe(again[0].dish!.id);
    day()[0].v[0] = 1;
    expect(app.S.favs![0].es[0].v[0]).toBe(300);
    expect(app.S.used['u-r']?.[1]).toBe(200);
  });
  it('of one food is that food, without a meal around it', () => {
    favs.toggleFav([eaten('a', 'Poha')], 'Poha');
    favs.logFav(app.S.favs![0].id, T, 'b');
    expect(day()[0].dish).toBeUndefined();
  });
  it('is there once, whatever the amount, and a second tap takes it out', () => {
    favs.toggleFav([eaten('a', 'Poha')], 'Poha');
    expect(favs.favOf([eaten('z', 'Poha', { g: 120 })])).toBeTruthy();
    expect(favs.toggleFav([eaten('z', 'Poha', { g: 120 })], 'Poha')).toBe(false);
    expect(favs.favList()).toEqual([]);
  });
  it('has the one logged last first, and no end of a list', () => {
    for (let i = 0; i < favs.MOST_FAVS; i++) favs.toggleFav([eaten('a', `Food ${i}`)], `Food ${i}`);
    expect(favs.toggleFav([eaten('a', 'One more')], 'One more')).toBeNull();
    vi.setSystemTime(Date.now() + 1000);
    favs.logFav(app.S.favs!.at(-1)!.id, T, 'l');
    expect(favs.favList()[0].name).toBe('Food 0');
  });
});

describe('favourites that are saved', () => {
  it('come through a backup, and what cannot be read is left out food by food', () => {
    favs.toggleFav(two(), 'Rajma chawal');
    const good = structuredClone(app.S.favs![0]);
    const s = migrate({ ...structuredClone(app.S), favs: [good, good, null, 7, { id: 'x' }, { id: 'y', name: 'No food', es: [] }, { id: 'z', name: '  ', es: good.es }, { id: 'w', name: 'Half', t: 'now', es: [good.es[0], 'x', { name: 5 }] }] } as never);
    expect(s.favs!.map((f) => [f.name, f.es.length])).toEqual([['Rajma chawal', 2], ['Half', 1]]);
    expect(s.favs![0]).toEqual(good);
    expect(migrate({ ...structuredClone(app.S), favs: 'no' } as never).favs).toBeUndefined();
  });
  it('are a record each in the account, one that an account takes, and come and go on another phone', () => {
    favs.toggleFav(two(), 'Rajma chawal');
    app.S.favs!.push(cleanFav({ ...app.S.favs![0], id: 'long'.repeat(30), name: 'Long' })!);
    const recs = [...toRecords(app.S).values()].filter((r) => r.id.startsWith('fav-'));
    expect(recs.map((r) => [r.kind, recName(r)])).toEqual([['food', 'Rajma chawal'], ['food', 'Long']]);
    for (const r of recs) expect(r.id.length).toBeLessThanOrEqual(64);
    const other: State = defaultState();
    for (const r of recs) applyRecord(other, r.kind, r.id, structuredClone(r.data));
    expect(other.favs).toEqual(app.S.favs);
    expect(other.myFoods).toEqual([]); // never a food of their own
    expect(toRecords(other).get(recKey('food', recs[0].id))?.data).toEqual(recs[0].data);
    for (const r of recs) applyRecord(other, r.kind, r.id, null);
    expect(other.favs).toBeUndefined();
    applyRecord(other, 'food', 'fav-q', { name: 'broken' });
    expect(other.favs).toBeUndefined();
  });
  it('of two windows are put together, also when one took its last one out', () => {
    const f = (id: string) => ({ id, name: id, t: 1, es: [] });
    expect(merge(undefined, [f('a')], [f('b')])).toEqual([f('a'), f('b')]);
    favs.toggleFav([eaten('a', 'Poha')], 'Poha');
    const was = structuredClone(app.S.favs!);
    favs.removeFav(was[0].id);
    expect(merge(was, app.S.favs, [...was, f('b')])).toEqual([f('b')]);
  });
});

describe('a row pulled to the left', () => {
  const words = (k: string) => read(swipe.swipeButtons(k));
  it('is every line on Today and in the food log, a meal of several foods as one', () => {
    app.S.days[Y] = { e: [...two(), eaten('c', 'Curd')] };
    const log = mealRows(day(Y));
    expect([...log.matchAll(/data-sw="([^"]+)"/g)].map((m) => m[1])).toEqual(['a', 'c']);
    showDay(Y);
    foldAll();
    expect(vToday()).not.toContain('data-sw='); // no meal is open until its plate is tapped (31 December 2026)
    app.ACT.mealopen(app.S.days[Y].e[2].slot, null as never, null as never);
    expect(vToday()).toContain('data-sw="c"');
    showDay(null);
    // The buttons are made when it is pulled: a food log has a hundred rows.
    expect(log).not.toContain('class="swb');
    expect(words('a')).toBe('Log again Favourite Delete');
    expect(words('gone')).toBe('');
  });
  it('logs the whole line again, now, with Undo, and leaves the old one alone', () => {
    app.S.days[Y] = { e: two() };
    tap('swagain', 'a');
    expect(day().map((e) => [e.name, e.slot, e.dish?.n, e.t])).toEqual(['Rajma', 'Rice'].map((n) => [n, 'l', 'Rajma chawal', Date.now()]));
    expect(day()[0].dish!.id).not.toBe('d1');
    expect(day(Y)).toHaveLength(2);
    expect(read(page.message())).toContain('Logged again to today’s lunch');
    expect(page.message()).toContain('Undo');
  });
  it('deletes the whole line at once, and Undo brings it back', () => {
    app.S.days[Y] = { e: [...two(), eaten('c', 'Curd')] };
    tap('swdel', 'a');
    expect(day(Y).map((e) => e.name)).toEqual(['Curd']);
    expect(read(page.message())).toContain('Deleted Rajma chawal');
    tap('undo');
    expect(day(Y).map((e) => e.id).sort()).toEqual(['a', 'b', 'c']);
  });
  it('makes it a favourite, and says so on its star', () => {
    app.S.days[Y] = { e: two() };
    tap('swfav', 'a');
    expect(app.S.favs![0].name).toBe('Rajma chawal');
    expect(swipe.swipeButtons('a')).toContain('class="swb fav on" data-act="swfav"');
    tap('swfav', 'a');
    expect(app.S.favs).toEqual([]);
  });
  it('stays open past a quarter of its buttons or with a flick, and gives only a little beyond them', () => {
    expect([swipe.rests(-50, 226, 0), swipe.rests(-60, 226, 0), swipe.rests(-30, 226, -0.6), swipe.rests(0, 226, 0.6)]).toEqual([0, -226, -226, 0]);
    // The finger as the Android phones of the check told it: seen last at 265, 55 px on, and lifted at 73.
    expect(swipe.leftAt(73, 320, 0, 238, 650)).toBe(-238);
    expect(swipe.leftAt(265, 320, 0, 238, 650)).toBe(0);
    // And a sheet pulled down to close it, the same way.
    expect([app.shuts(90, 600), app.shuts(40, 60), app.shuts(40, 600), app.shuts(-200, 100)]).toEqual([true, true, false, false]);
    // An open row pushed back shuts, and one only touched stays open.
    expect([swipe.leftAt(310, 100, -238, 238, 400), swipe.leftAt(102, 100, -238, 238, 400)]).toEqual([0, -238]);
    expect(swipe.pulls(-100, 226)).toBe(-100);
    expect(swipe.pulls(-286, 226)).toBe(-238);
    expect(swipe.pulls(60, 226)).toBe(0);
  });
  // The owner on 27 December 2026: "when I swipe it back from the middle of the screen it's not going back to its place".
  it('goes back as easily as it opened: a short pull or a flick to the right, from anywhere on the row', () => {
    expect([swipe.rests(-226, 226, 0, true), swipe.rests(-215, 226, 0, true), swipe.rests(-190, 226, 0, true), swipe.rests(-210, 226, 0.4, true)]).toEqual([-226, -226, 0, 0]);
    // A short flick is told by how fast it went at the end, not by its whole way: the first moves of a finger are slow.
    expect([swipe.leftAt(318, 300, -226, 226, 300), swipe.leftAt(318, 300, -226, 226, 300, 0.4)]).toEqual([-226, 0]);
    // The buttons lie over the right half of the row, so a pull that begins on them counts too.
    const src = readFileSync('src/views/swipe.ts', 'utf8');
    expect(src.slice(src.indexOf("addEventListener('pointerdown'"), src.indexOf("addEventListener('pointermove'"))).not.toContain('.swa');
  });
  it('comes to rest like a spring: a hair too far as it opens, never as it closes', () => {
    const run = (from: number, to: number, v: number) => Array.from({ length: 30 }, (_, i) => swipe.spring(from, to, v, i / 100));
    const opens = run(-90, -226, -600),
      shuts = run(-226, 0, 1500);
    expect(Math.min(...opens)).toBeLessThan(-226);
    expect(Math.min(...opens)).toBeGreaterThan(-240);
    expect(Math.abs(opens[29] + 226)).toBeLessThan(1);
    expect(Math.max(...shuts)).toBeLessThanOrEqual(0);
    expect(Math.abs(shuts[29])).toBeLessThan(1.5);
  });
  it('has a colour for each button, the same in both modes, that black can be read on', () => {
    const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const tok = (n: string) => css.match(new RegExp(`--v-${n}:(#[0-9A-F]{6})`))![1];
    for (const n of ['lime', 'gold', 'red']) expect((lum(tok(n)) + 0.05) / (lum(tok('ink')) + 0.05), n).toBeGreaterThan(6);
    app.S.days[Y] = { e: two() };
    expect([...swipe.swipeButtons('a').matchAll(/class="swb (\w+)"/g)].map((m) => m[1])).toEqual(['again', 'fav', 'del']);
  });
  it('leaves scrolling up and down to the phone', () => {
    expect(css).toMatch(/\.swp\{[^}]*touch-action:pan-y/);
  });
  it('is only a short way: Edit food and Edit meal have the same as buttons', () => {
    app.S.days[Y] = { e: [...two(), eaten('c', 'Curd')] };
    openEntry('c');
    for (const w of ['Log again today', 'Favourite', 'Delete']) expect(read(page.html())).toContain(w);
    expect(page.html()).toMatch(/data-act="efav" aria-pressed="false"/);
    tap('efav');
    expect(page.html()).toMatch(/data-act="efav" aria-pressed="true"/);
    expect(app.S.favs![0].name).toBe('Curd');
  });
});

describe('the log sheet', () => {
  const tiles = () => [...food.foodSheet().body.matchAll(/data-act="ftake" data-k="([vf]):[^"]*"[^>]*>[\s\S]*?<b>([^<]*)<\/b>/g)].map((m) => [m[1], m[2]]);
  it('starts with the favourites, then their own foods, nine places in all, and the food log for the rest; nothing of yesterday', () => {
    const mine = Array.from({ length: 9 }, (_, i) => ({ id: `u-${i}`, name: `Food ${i}`, src: 'u' as const, v: v(100), portions: [['1 plate', 100] as [string, number]] }));
    app.S.recent = mine;
    app.S.days[Y] = { e: two() };
    favs.toggleFav(two(), 'Rajma chawal');
    food.openLog('l', T);
    expect(tiles()).toHaveLength(8); // and one that opens the rest
    expect(tiles()[0]).toEqual(['v', 'Rajma chawal']);
    expect(tiles().slice(1).every(([k]) => k === 'f')).toBe(true);
    expect(page.html()).toContain('data-act="fall"');
    expect(page.html()).toContain('data-act="foodlog"');
    for (const gone of ['Same again', 'yesterday', 'Find a dish', 'Your usual']) expect(read(page.html())).not.toContain(gone);
    tap('fall');
    expect(page.byId('fres')!.innerHTML.match(/data-act="ftake" data-k="f:/g)).toHaveLength(9);
    expect(page.byId('fres')!.innerHTML).not.toContain('data-act="fall"');
  });
  it('takes a favourite with one tap, a second tap has it twice, and one Undo takes back what the button logged', () => {
    favs.toggleFav([eaten('a', 'Poha')], 'Poha');
    const k = `v:${app.S.favs![0].id}`;
    food.openLog('s', T);
    expect(page.html()).toContain('aria-label="Poha, 300 calories. Add"');
    tap('ftake', k);
    expect(app.sheet).toBe('food');
    expect(day()).toEqual([]);
    expect(food.foodSheet().body).toContain('aria-label="Poha, taken. Add one more"');
    tap('ftake', k);
    expect(food.foodSheet().body).toContain('aria-label="Poha, 2 times. Add one more"');
    tap('fput');
    expect(day().map((e) => [e.name, e.slot])).toEqual([['Poha', 's'], ['Poha', 's']]);
    tap('undo');
    expect(day()).toEqual([]);
  });
  it('has a star on a favourite and on nothing else', () => {
    favs.toggleFav([eaten('a', 'Poha')], 'Poha');
    app.S.recent = [{ id: 'u-1', name: 'Idli', src: 'u', v: v(100), portions: [] }];
    food.openLog('l', T);
    const cells = food.foodSheet().body.split('class="fcell').slice(1);
    expect(cells.find((c) => c.includes('<b>Poha'))).toMatch(/class="fstar"|class="[^"]*star/);
    expect(cells.find((c) => c.includes('<b>Idli'))).not.toMatch(/star/);
  });
});

describe('Saved', () => {
  it('has the favourites first, each with Log and a star that takes it out, with Undo', () => {
    favs.toggleFav([eaten('a', 'Poha')], 'Poha');
    const id = app.S.favs![0].id;
    const h = saved.savedHtml();
    expect(h.indexOf('<h2>Favourites</h2>')).toBeGreaterThan(-1);
    expect(h).toContain('aria-label="Remove Poha from favourites"');
    tap('favnow', id);
    expect(day()[0]).toMatchObject({ name: 'Poha', slot: 'l' });
    tap('favdrop', id);
    expect(saved.savedHtml()).not.toContain('Favourites');
    tap('undo');
    expect(app.S.favs!.map((f) => f.id)).toEqual([id]);
  });
});
