import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// What is typed in a form on the screen and not saved yet. Found on 22 December 2026: the screen is drawn again when the
// signal goes or comes back, when another tab saves, when steps arrive from Health Connect or when another card on the
// same screen is saved, and each time every box went back to what was saved. A half-typed weigh-in, a price or new
// targets were gone, and the welcome started again at step 1.
const body = { dataset: {} as Record<string, string>, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {} };
vi.stubGlobal('document', { addEventListener() {}, activeElement: null, body, querySelector: () => null, querySelectorAll: () => [] });
vi.stubGlobal('window', { addEventListener() {}, setTimeout: () => 0, scrollTo() {}, matchMedia: () => ({ matches: false }) });
const { keepTyped, send } = await import('../src/app');

type Box = { name: string; type: string; defaultValue: string; value: string };
const box = (name: string, saved: string, value = saved, type = 'number'): Box => ({ name, type, defaultValue: saved, value });
const page = { forms: [] as FakeForm[], querySelectorAll: (q: string) => page.forms.filter((f) => !q.includes('data-typed') || f.dataset.typed != null) };
type FakeForm = ReturnType<typeof form>;
function form(name: string, boxes: Box[], o: { k?: string; typed?: boolean } = {}) {
  const f = {
    dataset: { form: name, ...(o.k ? { k: o.k } : {}), ...(o.typed ? { typed: '' } : {}) } as Record<string, string>,
    elements: Object.assign([...boxes], { namedItem: (n: string) => boxes.find((b) => b.name === n) ?? null }),
    get isConnected(): boolean {
      return page.forms.includes(f as never);
    },
    contains: (x: unknown): boolean => x === f || boxes.includes(x as Box),
    replaceWith: (x: unknown) => void (page.forms[page.forms.indexOf(f as never)] = x as never),
  };
  return f;
}
const values = (f: FakeForm) => Object.fromEntries([...f.elements].map((b) => [b.name, b.value]));
const draw = (...forms: FakeForm[]) => keepTyped(page as never, () => void (page.forms = forms));
beforeEach(() => void (page.forms = []));

describe('a screen drawn again', () => {
  it('keeps the form with something typed in it, and draws the others afresh', () => {
    const weigh = form('weigh', [box('date', '2026-12-22', undefined, 'date'), box('kg', '', '84.2')], { typed: true });
    page.forms = [weigh, form('goals', [box('water', '2')])];
    const goals = form('goals', [box('water', '2.5')]);
    draw(form('weigh', [box('date', '2026-12-22', undefined, 'date'), box('kg', '')]), goals);
    expect(page.forms[0]).toBe(weigh);
    expect(values(page.forms[0])).toEqual({ date: '2026-12-22', kg: '84.2' });
    expect(page.forms[1]).toBe(goals);
  });
  it('gives the boxes nobody touched their new values', () => {
    page.forms = [form('targets', [box('kcal', '2240'), box('protein', '180', '150')], { typed: true })];
    draw(form('targets', [box('kcal', '2100'), box('protein', '170')]));
    expect(values(page.forms[0])).toEqual({ kcal: '2100', protein: '150' });
    // The new value counts as saved from here on, so the next redraw moves it along again.
    draw(form('targets', [box('kcal', '2000'), box('protein', '170')]));
    expect(values(page.forms[0])).toEqual({ kcal: '2000', protein: '150' });
  });
  it('leaves a picked button alone: its hidden box never says that it changed', () => {
    page.forms = [form('profile', [box('pace', '1', '1', 'hidden'), box('goal', '80', '78')], { typed: true })];
    draw(form('profile', [box('pace', '0.5', '0.5', 'hidden'), box('goal', '80')]));
    expect(values(page.forms[0])).toEqual({ pace: '1', goal: '78' });
  });
  it('never puts what was typed for one item into another', () => {
    page.forms = [form('shopitem', [box('pack', '', '450')], { k: 'plan-mutton', typed: true })];
    const other = form('shopitem', [box('pack', '')], { k: 'plan-atta' });
    draw(other);
    expect(page.forms).toEqual([other]);
  });
  it('draws a form with nothing typed as it is now', () => {
    page.forms = [form('goals', [box('water', '2')])];
    const now = form('goals', [box('water', '3')]);
    draw(now);
    expect(page.forms[0]).toBe(now);
  });
});

describe('a form that is sent', () => {
  it('is drawn afresh once it is saved', () => {
    const weigh = form('weigh', [box('kg', '', '84.2')], { typed: true });
    page.forms = [weigh];
    const empty = form('weigh', [box('kg', '')]);
    send(weigh as never, () => draw(empty));
    expect(page.forms[0]).toBe(empty);
  });
  it('stays as typed when it was refused, also for the next redraw', () => {
    const weigh = form('weigh', [box('kg', '', '842')], { typed: true });
    page.forms = [weigh];
    send(weigh as never, () => {}); // "Enter a weight between 30 and 300 kg"
    draw(form('weigh', [box('kg', '')]));
    expect(page.forms[0]).toBe(weigh);
  });
});

describe('redraws nobody asked for', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  it('wait for the box being typed in: none is forced', () => {
    expect(main).not.toMatch(/render\(true\)/);
    const hc = readFileSync('src/views/healthconnect.ts', 'utf8');
    expect(hc.match(/came\.workouts\)\) \{[\s\S]{0,60}/)?.[0]).toMatch(/render\(\);/);
    expect(hc.match(/render\(true\)/g)).toHaveLength(1); // only for the tap that puts the card away
  });
  it('the signal going or coming back only concerns the videos on Train', () => {
    expect(main).toMatch(/for \(const k of \['online', 'offline'\]\) window\.addEventListener\(k, \(\) => tab === 'train' && render\(\)\)/);
  });
  it('the welcome is drawn once: its answers live in the page', async () => {
    const welcome = { dataset: { form: 'welcome' } };
    const v = { innerHTML: 'as typed', querySelector: () => welcome, querySelectorAll: () => [], contains: () => false };
    body.dataset.tab = 'welcome';
    vi.stubGlobal('document', { addEventListener() {}, activeElement: null, body, querySelector: (q: string) => (q === '#view' ? v : null), querySelectorAll: () => [] });
    vi.stubGlobal('location', { hash: '#today' });
    const app = await import('../src/app');
    const { defaultState } = await import('../src/state');
    app.setState(defaultState());
    app.view('welcome', () => 'started again at step 1');
    app.route();
    app.render(true);
    app.render();
    expect(v.innerHTML).toBe('as typed');
  });
});
