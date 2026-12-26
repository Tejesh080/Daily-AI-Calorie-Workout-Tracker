import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { I, NKEYS, type NVec } from '../src/nutrients';
import { cleanEntry, defaultState, type Entry } from '../src/state';
import { freshDishes, madeName, mealLines, nameDish } from '../src/dish';

// The owner, 23 December 2026, looking at the day's lunch: "I just had one meal which consists of different things. So it
// has one name as a whole. It's called mixed kebab with rice. So the title should appear like that, and when tapped on it,
// all these ingredients name and their weight and calories should appear." Foods read together are one line with one name.
const page = standIn();
const app = await import('../src/app');
const logic = await import('../src/logic');
const { copyMeal, moveMeal } = await import('../src/entryedit');
const today = await import('../src/views/today');
const { foodLogSheet } = await import('../src/views/foodlog');
const dishView = await import('../src/views/dish');
const { openSaveMeal } = await import('../src/views/savemeal');
const { logged } = await import('../src/feedback');
const { applyRecord, toRecords } = await import('../src/sync/records');

const T = '2026-12-23';
const at = (h: number, m: number, ms = 0) => new Date(2026, 11, 23, h, m, 0, ms).getTime();
const vec = (kcal: number, protein = 0, carbs = 0, fat = 0): NVec => NKEYS.map((k) => (k === 'kcal' ? kcal : k === 'protein' ? protein : k === 'carbs' ? carbs : k === 'fat' ? fat : 0));
const food = (id: string, name: string, g: number, v: NVec, o: Partial<Entry> = {}): Entry => ({ id, slot: 'l', name, fid: `ai-${id}`, g, v, t: at(14, 30), ...o });

/** The lunch of the owner's screenshot, logged before meals had a name: seven foods within a few milliseconds. */
const lunch = (o: Partial<Entry> = {}): Entry[] => [
  food('rice', 'Basmati rice', 300, vec(387, 8, 85, 1), { fid: 168880, t: at(14, 30, 1), ...o }),
  food('seekh', 'Seekh kebab', 140, vec(360, 27, 6, 25), { t: at(14, 30, 2), ...o }),
  food('tikka', 'Chicken tikka', 130, vec(224, 30, 3, 10), { t: at(14, 30, 2), ...o }),
  food('beef', 'Grilled beef kebab', 130, vec(326, 28, 2, 22), { t: at(14, 30, 3), ...o }),
  food('tomato', 'Grilled tomato', 120, vec(35, 1, 6, 1), { t: at(14, 30, 3), ...o }),
  food('sauce', 'Meat sauce', 80, vec(45, 2, 5, 2), { t: at(14, 30, 4), ...o }),
  food('naan', 'Naan', 85, vec(243, 8, 43, 4), { t: at(14, 30, 4), ...o }),
];
const named = lunch({ dish: { id: 'd1', n: 'Mixed kebab with rice' } });
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {} } as unknown as HTMLElement, {} as Event);
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 16, 0), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'nonveg' };
  s.prefs.plan = false;
  app.setState(s);
  app.closeSheet();
  page.clear();
  today.showDay(T);
  dishView.closeDishes();
});
afterAll(() => void vi.useRealTimers());

/** Lunch in today's diary, opened as the screen opens the meal eaten last. */
const lunchRow = () => (today.foldAll(), today.vToday(), today.mealRow(T, 'l'));

describe('the lines of a meal', () => {
  it('put the foods that share a meal into one line with its name', () => {
    const chai = food('chai', 'Chai', 150, vec(90), { fid: 5, t: at(15, 0) });
    const lines = mealLines([...named, chai]);
    expect(lines).toHaveLength(2);
    expect(lines[0].dish).toEqual({ id: 'd1', n: 'Mixed kebab with rice' });
    expect(lines[0].es.map((e) => e.id)).toEqual(['rice', 'seekh', 'tikka', 'beef', 'tomato', 'sauce', 'naan']);
    expect(lines[1]).toEqual({ es: [chai], dish: null });
  });

  it('keep two meals apart, also when a food was eaten in between', () => {
    const a = (id: string) => food(id, id, 100, vec(100), { dish: { id: 'one', n: 'Idli and sambar' } });
    const b = (id: string) => food(id, id, 100, vec(100), { dish: { id: 'two', n: 'Dosa and chutney' } });
    const lines = mealLines([a('idli'), b('dosa'), food('tea', 'Tea', 100, vec(20), { fid: 5 }), a('sambar'), b('chutney')]);
    expect(lines.map((l) => [l.dish?.n ?? '', l.es.map((e) => e.id).join()])).toEqual([['Idli and sambar', 'idli,sambar'], ['Dosa and chutney', 'dosa,chutney'], ['', 'tea']]);
  });

  it('show the last food left of a meal as that food', () => {
    expect(mealLines([named[1]])).toEqual([{ es: [named[1]], dish: null }]);
  });

  it('fold a meal from before meals had names, under a title made of what it mostly was', () => {
    const lines = mealLines(lunch());
    expect(lines).toHaveLength(1);
    expect(lines[0].dish).toEqual({ id: 'old-rice', n: 'Basmati rice, seekh kebab and 5 more' });
    expect(lines[0].es).toHaveLength(7);
  });

  it('leave foods alone that were only logged one after the other', () => {
    // by hand to an earlier day: every one of them gets the meal's usual time
    const hand = ['Dal', 'Roti', 'Curd', 'Rice'].map((n, i) => food(n, n, 100, vec(100), { fid: i + 1, t: at(13, 0) }));
    expect(mealLines(hand).map((l) => l.es.length)).toEqual([1, 1, 1, 1]);
    // two foods are no clutter, and foods minutes apart were not read together
    expect(mealLines(lunch().slice(0, 2))).toHaveLength(2);
    expect(mealLines(lunch().map((e, i) => ({ ...e, t: at(14, 30 + i) })))).toHaveLength(7);
    // from now on a meal that was read together says so itself
    expect(mealLines(lunch().map((e) => ({ ...e, t: e.t + 30 * 864e5 })))).toHaveLength(7);
  });

  it('make a title in words: all of two or three foods, the two biggest of more', () => {
    expect(madeName(lunch().slice(4, 6))).toBe('Meat sauce and grilled tomato');
    expect(madeName(lunch().slice(4))).toBe('Naan, meat sauce and grilled tomato');
    expect(madeName(lunch())).toBe('Basmati rice, seekh kebab and 5 more');
  });
});

describe('a meal and its name', () => {
  it('is kept in a save, a backup and a sync record, and thrown away when it makes no sense', () => {
    expect(cleanEntry(copy(named[0]), T)!.dish).toEqual({ id: 'd1', n: 'Mixed kebab with rice' });
    for (const bad of [null, 'x', 7, [], {}, { id: 'd1' }, { n: 'Thali' }, { id: 5, n: 'Thali' }, { id: 'd1', n: '   ' }, { id: '', n: 'Thali' }])
      expect(cleanEntry({ ...copy(named[0]), dish: bad }, T), JSON.stringify(bad)).not.toHaveProperty('dish');
    const long = cleanEntry({ ...copy(named[0]), dish: { id: 'x'.repeat(200), n: 'n'.repeat(300) } }, T)!.dish!;
    expect(long.id.length).toBeLessThanOrEqual(64);
    expect(long.n.length).toBeLessThanOrEqual(80);
    app.S.days[T] = { e: copy(named) };
    const other = defaultState();
    for (const r of toRecords(app.S).values()) if (r.kind === 'entry') applyRecord(other, r.kind, r.id, copy(r.data));
    expect(mealLines(other.days[T].e).map((l) => l.dish?.n)).toEqual(['Mixed kebab with rice']);
  });

  it('can be given to a meal that had none, and changed', () => {
    const es = lunch();
    expect(nameDish(es, '  Mixed kebab with rice ')).toBe(true);
    expect(new Set(es.map((e) => e.dish!.id)).size).toBe(1);
    expect(es[0].dish!.id).not.toMatch(/^old-/);
    const id = es[0].dish!.id;
    expect(nameDish(es, 'Kebab platter')).toBe(true);
    expect(es.every((e) => e.dish!.id === id && e.dish!.n === 'Kebab platter')).toBe(true);
    expect(nameDish(es, '   ')).toBe(false);
    expect(es[0].dish!.n).toBe('Kebab platter');
  });

  it('is a meal of its own once it is copied', () => {
    const again = freshDishes();
    const a = again({ id: 'd1', n: 'Thali' }),
      b = again({ id: 'd1', n: 'Thali' }),
      c = again({ id: 'd2', n: 'Poha' });
    expect(a).toEqual(b);
    expect(a!.id).not.toBe('d1');
    expect(c!.id).not.toBe(a!.id);
    expect(again(undefined)).toBeUndefined();

    app.S.days[T] = { e: copy(named) };
    const Y = '2026-12-22';
    expect(logic.copyEntries(T, Y)).toBe(7);
    const y = app.S.days[Y].e;
    expect(new Set(y.map((e) => e.dish!.id)).size).toBe(1);
    expect(y[0].dish!.id).not.toBe('d1');
    expect(y[0].dish!.n).toBe('Mixed kebab with rice');
    // the same meal twice in one lunch is two lines, not one of fourteen foods
    copyMeal({ date: T, slot: 'l' }, { date: T, slot: 'l' }, T);
    expect(mealLines(app.S.days[T].e).map((l) => l.es.length)).toEqual([7, 7]);
    // an old meal without a name is still one line where it was copied to
    app.S.days = { [T]: { e: lunch() } };
    logic.copyEntries(T, Y);
    expect(mealLines(app.S.days[Y].e)).toHaveLength(1);
  });

  it('stays together when the meal is moved, and is only that part of it when asked', () => {
    app.S.days[T] = { e: [...copy(named), food('chai', 'Chai', 150, vec(90), { fid: 5, t: at(15, 0) })] };
    const ids = new Set(named.map((e) => e.id));
    expect(moveMeal({ date: T, slot: 'l' }, { date: '2026-12-22', slot: 'd' }, T, Date.now(), ids)).toBe(7);
    expect(app.S.days[T].e.map((e) => e.name)).toEqual(['Chai']);
    expect(mealLines(app.S.days['2026-12-22'].e)[0].dish!.n).toBe('Mixed kebab with rice');
    expect(copyMeal({ date: T, slot: 'l' }, { date: T, slot: 's' }, T, Date.now(), new Set(['none']))).toBe('There is nothing in that meal to copy');
  });
});

describe('the lists', () => {
  it('Today has the meal as one row, and a tap opens its foods with their weight and calories', () => {
    app.S.days[T] = { e: copy(named) };
    const row = () => lunchRow();
    expect(row().match(/class="mfood"/g)).toHaveLength(1);
    expect(row()).toContain('data-act="dish" data-k="d1" aria-expanded="false"');
    expect(read(row())).toContain('Mixed kebab with rice 7 foods 1,620 calories');
    expect(row()).not.toContain('Seekh kebab');
    act('dish', 'd1');
    expect(row()).toContain('data-act="dish" data-k="d1" aria-expanded="true"');
    expect(row().match(/data-act="entry"/g)).toHaveLength(7);
    expect(read(row())).toContain('Edit Basmati rice 300 g 387 calories Edit Seekh kebab 140 g 360 calories');
    expect(read(row())).toContain('Edit meal : Mixed kebab with rice');
    act('dish', 'd1');
    expect(row()).not.toContain('Seekh kebab');
  });

  it('the food log has it as one line with what the whole meal gave', () => {
    app.S.days[T] = { e: [...copy(named), food('cola', 'Cola', 330, vec(139, 0, 35, 0), { fid: 9, t: at(15, 10) })] };
    app.openSheet('foodlog');
    const body = () => foodLogSheet().body;
    expect(body().match(/class="ri fle"/g)).toHaveLength(2);
    expect(read(body())).toContain('Lunch, 2:30 pm Mixed kebab with rice 7 foods 1,620 kcal 104 g protein, 150 g carbs, 65 g fat Edit: Cola 330 g, 3:10 pm 139 kcal');
    act('dish', 'd1');
    // opened: a name, a weight and the calories of each, and no more than that
    expect(read(body())).toContain('65 g fat Edit: Basmati rice 300 g 387 kcal Edit: Seekh kebab 140 g 360 kcal');
    expect(read(body())).toContain('Edit: Naan 85 g 243 kcal Edit meal');
    // what was opened there is closed again the next time, and Today has kept its own
    app.closeSheet();
    app.openSheet('foodlog');
    expect(body()).not.toContain('Seekh kebab');
    expect(lunchRow()).not.toContain('Seekh kebab');
  });

  it('the sheets behind Macros and Nutrients say what each food in it gave', () => {
    app.S.days[T] = { e: copy(named) };
    app.openSheet('nutrition');
    act('dish', 'd1');
    expect(read(today.nutritionSheet('m').body)).toContain('Edit: Seekh kebab 140 g 360 kcal 27 g protein, 6 g carbs, 25 g fat');
  });

  it('a food of a meal that was read before meals had names is folded the same way', () => {
    app.S.days[T] = { e: lunch() };
    expect(read(lunchRow())).toContain('Basmati rice, seekh kebab and 5 more 7 foods 1,620 calories');
    act('dish', 'old-rice');
    expect(lunchRow().match(/data-act="entry"/g)).toHaveLength(7);
  });

  it('escapes a name', () => {
    app.S.days[T] = { e: lunch({ dish: { id: 'a"b', n: '<img src=x>' } }) };
    for (const h of [lunchRow(), foodLogSheet().body]) {
      expect(h).toContain('&lt;img src=x&gt;');
      expect(h).toContain('data-k="a&quot;b"');
      expect(h).not.toContain('<img src=x>');
    }
  });

  it('a meal suggested again is called by its name', async () => {
    const { mealIdeas } = await import('../src/views/todaybits');
    app.S.days = { '2026-12-20': { e: copy(named) }, '2026-12-19': { e: [...copy(named).map((e: Entry) => ({ ...e, id: `x${e.id}`, dish: { id: 'd9', n: 'Kebab, rice and naan' } })), food('chai', 'Chai', 150, vec(90), { fid: 5 })] } };
    expect(mealIdeas(T, 'l', { kcal: 3000 }).map((m) => m.name)).toEqual(['Mixed kebab with rice', 'Kebab, rice and naan and chai']);
    app.S.days = { '2026-12-20': { e: lunch() } };
    expect(mealIdeas(T, 'l', { kcal: 3000 }).map((m) => m.name)).toEqual(['Basmati rice, seekh kebab and 5 more']);
  });
});

/** Types the grams of everything in the meal. */
const all = (g: string) => page.type('dall', g);
describe('Edit meal', () => {
  const open = (id = 'd1') => act('dishedit', id);
  const submit = (name: string) => app.FORMS[name]({} as HTMLFormElement);
  beforeEach(() => void (app.S.days[T] = { e: copy(named) }));

  it('shows the whole meal, and gives it another name', () => {
    open();
    expect(read(page.html())).toContain('Edit meal Lunch, 2:30 pm');
    expect(read(page.html())).toContain('1,620 kcal 104 g protein, 150 g carbs, 65 g fat');
    expect(page.html()).toMatch(/<input id="dname"[^>]*value="Mixed kebab with rice"/);
    page.type('dname', 'Kebab platter');
    submit('dishsave');
    expect(app.S.days[T].e.map((e) => e.dish!.n)).toEqual(Array(7).fill('Kebab platter'));
    expect(page.message()).toContain('Saved');
    expect(app.sheet).toBeNull();
  });

  // The lists show a meal's foods by their time, so the sheet has to look for it the same way.
  it('finds a meal whose foods are saved in another order than they were eaten', () => {
    const late = lunch();
    app.S.days[T] = { e: [...late.slice(3), ...late.slice(0, 3)] };
    const id = lunchRow().match(/data-act="dish" data-k="([^"]+)"/)![1];
    open(id);
    expect(read(page.html())).toContain('Edit meal Lunch, 2:30 pm');
    app.S.days[T] = { e: copy(named).map((e, i) => (i === 2 ? { ...e, t: at(13, 45) } : e)) };
    open();
    expect(read(page.html())).toContain('Edit meal Lunch, 1:45 pm');
  });

  it('names a meal from before, which stays open where it was opened', () => {
    app.S.days[T] = { e: lunch() };
    act('dish', 'old-rice');
    open('old-rice');
    // the made title is only a suggestion: the box starts empty
    expect(page.html()).toMatch(/<input id="dname"[^>]*value=""[^>]*placeholder="Basmati rice, seekh kebab and 5 more"/);
    page.type('dname', 'Mixed kebab with rice');
    submit('dishsave');
    expect(app.S.days[T].e[6].dish!.n).toBe('Mixed kebab with rice');
    expect(lunchRow().match(/data-act="entry"/g)).toHaveLength(7);
  });

  it('wants a name', () => {
    open();
    page.type('dname', '  ');
    submit('dishsave');
    expect(page.message()).toContain('Give the meal a name');
    expect(app.S.days[T].e[0].dish!.n).toBe('Mixed kebab with rice');
  });

  it('changes the amount of everything in it, in grams, once it is saved', () => {
    open();
    expect(page.html()).toMatch(/<input id="dall"[^>]*value="985"/);
    expect(page.html()).not.toMatch(/[¼½¾]/);
    all('492.5');
    app.renderSheet();
    expect(read(page.html())).toContain('7 foods, 493 g, today 810 kcal 52 g protein, 75 g carbs, 33 g fat');
    expect(app.S.days[T].e[0].g).toBe(300);
    submit('dishsave');
    expect(app.S.days[T].e.map((e) => e.g)).toEqual([150, 70, 65, 65, 60, 40, 42.5]);
    expect(Math.round(app.S.days[T].e[1].v[I.kcal]!)).toBe(180);
    expect(app.S.days[T].e[1].dish!.id).toBe('d1');
  });

  it('logs the meal again today, as it is on screen', () => {
    app.S.days = { '2026-12-20': { e: copy(named) } };
    open();
    all('1970');
    page.type('dname', 'Party platter');
    act('dishagain');
    expect(app.S.days['2026-12-20'].e[0]).toMatchObject({ g: 300, dish: { id: 'd1', n: 'Mixed kebab with rice' } });
    const now = app.S.days[T].e;
    expect(now.map((e) => [e.name, e.g])).toEqual(named.map((e) => [e.name, e.g! * 2]));
    expect(new Set(now.map((e) => e.dish!.id)).size).toBe(1);
    expect(now[0].dish).toMatchObject({ n: 'Party platter' });
    expect(now[0].dish!.id).not.toBe('d1');
    expect(page.message()).toContain('Logged again today');
  });

  it('is deleted as a whole, in two taps', () => {
    app.S.days[T].e.push(food('chai', 'Chai', 150, vec(90), { fid: 5, t: at(15, 0) }));
    open();
    act('dishdel');
    expect(app.S.days[T].e).toHaveLength(8);
    expect(page.html()).toContain('Tap again to delete');
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
    act('dishdel');
    expect(app.S.days[T].e.map((e) => e.name)).toEqual(['Chai']);
    vi.restoreAllMocks();
  });

  it('is moved or copied by itself, and leaves the rest of that lunch where it is', () => {
    app.S.days[T].e.push(food('chai', 'Chai', 150, vec(90), { fid: 5, t: at(15, 0) }));
    open();
    // Its meal, day and time stand in Edit meal itself (owner, 26 December 2026: "an option to change the time after logging").
    act('dishslot', 'd');
    submit('dishsave');
    expect(app.S.days[T].e.filter((e) => e.slot === 'l').map((e) => e.name)).toEqual(['Chai']);
    expect(app.S.days[T].e.filter((e) => e.slot === 'd')).toHaveLength(7);
    open();
    act('dishmove');
    expect(read(page.html())).toContain('Copy meal Copies 7 foods. The meal stays where it is.');
  });
  it('gets its first name and another meal in one go, and is one meal there', () => {
    app.S.days[T] = { e: lunch({}) }; // read before meals had names
    open(mealLines(app.S.days[T].e)[0].dish!.id);
    page.type('dname', 'Kebab plate');
    act('dishslot', 'd');
    submit('dishsave');
    expect(app.S.days[T].e.map((e) => [e.slot, e.dish?.n])).toEqual(Array(7).fill(['d', 'Kebab plate']));
  });
  it('is left as it was, its amount and name too, when the day it is to go to cannot be', () => {
    open();
    const was = copy(app.S.days[T].e);
    all('1970');
    page.type('dname', 'Kebabs');
    page.fire('input', { target: { name: 'date', value: '2027-02-01' } });
    submit('dishsave');
    expect(app.S.days[T].e).toEqual(was);
    expect(app.sheet).toBe('dish');
  });
  it('gets another time for all of its foods, in the order they had, and asks nothing else', () => {
    open();
    const was = app.S.days[T].e.filter((e) => e.dish).map((e) => e.name);
    page.fire('input', { target: { name: 'time', value: '21:15' } });
    submit('dishsave');
    const es = app.S.days[T].e.filter((e) => e.dish);
    expect(es.map((e) => e.name)).toEqual(was);
    expect(new Set(es.map((e) => new Date(e.t).toTimeString().slice(0, 5)))).toEqual(new Set(['21:15']));
    expect(es.every((e) => e.slot === 'l')).toBe(true);
  });

  it('goes back to the food log when it was opened there', () => {
    app.openSheet('foodlog');
    act('dish', 'd1');
    open();
    page.type('dname', 'Kebabs');
    submit('dishsave');
    expect(app.sheet).toBe('foodlog');
    expect(read(page.html())).toContain('Kebabs 7 foods');
    expect(page.html()).toContain('Seekh kebab'); // still open
  });

  it('takes no more of a food than the app takes anywhere, and says so at the tap', () => {
    open();
    all('15760');
    submit('dishsave');
    expect(app.S.days[T].e[0].g).toBe(4800);
    page.clear();
    open();
    act('dishscale', '1');
    expect(page.message()).toBe('');
    all('31520'); // 9,600 g of rice
    submit('dishsave');
    expect(page.message()).toContain('That is more than 5 kg of basmati rice. Check the amount.');
    expect(app.S.days[T].e[0].g).toBe(4800);
    // an empty box is no amount
    all('');
    submit('dishsave');
    expect(app.sheet).toBe('dish');
    // calories have a limit of their own, also for a food without a weight
    app.S.days[T] = { e: [food('a', 'Wedding buffet', 0, vec(6000), { g: null, dish: { id: 'd1', n: 'Party' } }), food('b', 'Kheer', 100, vec(130), { dish: { id: 'd1', n: 'Party' } })] };
    page.clear();
    open();
    all('200');
    submit('dishsave');
    expect(page.message()).toContain('That is more than 10,000 calories of wedding buffet. Check the number.');
    // one that was over it already can still be made less
    app.S.days[T].e[1].g = 12000;
    page.clear();
    open();
    all('500');
    expect(page.message()).toBe('');
  });

  it('asks before it is closed with changes in it, as Edit food does', () => {
    open();
    app.closeSheet();
    expect(app.sheet).toBeNull(); // nothing changed, nothing to ask

    open();
    page.type('dname', 'Kebab platter');
    app.closeSheet();
    expect(app.sheet).toBe('dish');
    expect(read(page.html())).toContain('Leave without saving? Your changes to this meal aren’t saved yet.');
    expect(page.html()).toMatch(/<input id="dname"[^>]*value="Kebab platter"/);
    act('ekeep');
    expect(read(page.html())).not.toContain('Leave without saving?');
    app.closeSheet();
    act('ediscard');
    expect(app.sheet).toBeNull();
    expect(app.S.days[T].e[0].dish!.n).toBe('Mixed kebab with rice');

    // other amounts are a change too, and one that was put back is none
    open();
    expect(read(page.html())).not.toContain('Leave without saving?');
    all('500');
    app.closeSheet();
    expect(app.sheet).toBe('dish');
    act('ekeep');
    all('985');
    app.closeSheet();
    expect(app.sheet).toBeNull();
    // saved with the question on screen, it is not asked again the next time
    open();
    page.type('dname', 'Kebab platter');
    app.closeSheet();
    submit('dishsave');
    expect(app.sheet).toBeNull();
    open();
    expect(read(page.html())).not.toContain('Leave without saving?');
  });

  it('loses no typed name to Move or copy', () => {
    open();
    page.type('dname', 'Kebab platter');
    act('dishmove');
    expect(app.sheet).toBe('dish');
    expect(page.message()).toContain('Save your changes first');
    submit('dishsave');
    open();
    act('dishmove');
    expect(app.sheet).toBe('mealmove');
  });

  it('says so when the meal is gone', () => {
    open('nothing');
    expect(read(page.html())).toContain('This meal no longer exists');
  });
});

describe('saving and logging', () => {
  it('"Save as meal" starts with the name the meal has', () => {
    app.S.days[T] = { e: copy(named) };
    openSaveMeal(T, 'l');
    expect(page.html()).toMatch(/<input name="name"[^>]*value="Mixed kebab with rice"/);
    app.S.days[T].e.push(food('chai', 'Chai', 150, vec(90), { fid: 5, t: at(15, 0) }));
    openSaveMeal(T, 'l');
    expect(page.html()).toMatch(/<input name="name"[^>]*value=""/);
  });

  it('the row of the meal lights up when it was logged, since its foods are folded', () => {
    app.S.days[T] = { e: [] };
    const asked: string[] = [];
    const doc = page.doc as unknown as { querySelector: (q: string) => unknown };
    const was = doc.querySelector;
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    doc.querySelector = (q) => (asked.push(q), q.startsWith('#view ') ? null : was.call(doc, q));
    try {
      logged(T, () => app.S.days[T].e.push(...copy(named)), 'Added');
    } finally {
      doc.querySelector = was;
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
    }
    expect(asked).toContain('#view [data-act="dish"][data-k="d1"]');
  });
});
