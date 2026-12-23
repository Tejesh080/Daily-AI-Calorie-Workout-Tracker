import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import type { AiItem } from '../src/ai';
import { defaultState } from '../src/state';

// What a second pair of eyes found in the new meal check on 24 December 2026, before it went to anyone's phone: the
// protein of the meal stayed at the old guess when the real numbers of a product arrived, warnings of the AI were taken for
// talk about its guesses, Enter split a name in two, and an amount nobody can take was swapped for the one before it.
const page = standIn();
const app = await import('../src/app');
const { aiRow, worthSaying } = await import('../src/ai');
const view = await import('../src/views/ai');
const { submitForm } = await import('../src/feedback');
const { slideFrom, SLIDES } = await import('../src/motion');

const css = readFileSync('src/styles.css', 'utf8');
const rule = (sel: string) => css.slice(css.indexOf(`\n${sel}{`)).match(/\{([^}]*)\}/)![1];
const item = (o: Partial<AiItem> = {}): AiItem => ({ name: 'Roti', search: 'roti', portion: '2 rotis', grams: 120, kcal: 360, protein: 10, carbs: 60, fat: 9, satfat: 1, sugar: 1, fibre: 6, sodium: 400, confidence: 'high', ...o });
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
const logged = () => Object.values(app.S.days).flatMap((d) => d.e.map((e) => [e.name, e.g]));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-21T13:00:00') });
  app.setState(defaultState());
  app.closeSheet();
  page.clear();
});
afterEach(() => vi.useRealTimers());

describe('the numbers of the whole meal', () => {
  it('are drawn again with the glass wherever a food gets other numbers: a label, a page, another product', () => {
    // Parts of a sheet cannot be drawn by themselves in these tests, so this reads which parts are named.
    const src = readFileSync('src/views/ai.ts', 'utf8');
    expect(src).toContain("const WHOLE = '#aisum,#ainut';");
    const redraws = [...src.matchAll(/redraw\(([^;]*?)\);/g)].map((m) => m[1]).filter((x) => /#aiadd/.test(x));
    expect(redraws.length).toBeGreaterThanOrEqual(3);
    for (const r of redraws) expect(r).toContain('${WHOLE}');
    expect(src.match(/#aisum/g)).toHaveLength(1);
  });
});

describe('the note of the AI', () => {
  it.each([
    'The bowl at the back is unclear, so I left it out.',
    'There might be egg in the fried rice.',
    'The curry may have cream in it.',
    'It could be paneer or tofu.',
    'The drink at the edge was not included.',
    'Restaurant dal often hides extra oil.',
    'A photo of the label gives the exact numbers.',
  ])('shows what a person can check: %s', (x) => expect(worthSaying(x)).toBe(x));
  it.each([
    'Chocolate variety and bread slice size were estimated.',
    'Portion sizes are a guess from the photo.',
    'The portion might be larger than it looks.',
    'The amount of oil may be higher.',
    'I assumed a typical home recipe.',
    'It could be a larger bowl than usual.',
    'The gravy is hard to see.',
  ])('leaves out how it came to its numbers: %s', (x) => expect(worthSaying(x)).toBe(''));
});

describe('Enter in a name that takes the lines it needs', () => {
  const name = (value: string, form: unknown = null) => ({ value, tagName: 'TEXTAREA', placeholder: '', dataset: {}, selectionStart: 5, blur: vi.fn(), setSelectionRange: vi.fn(), closest: (q: string) => (q === '.grow' ? { dataset: {} } : q === 'form' ? form : null) });
  it('saves the form it is in, as it did in a box of one line', () => {
    const save = { click: vi.fn() },
      t = name('Paneer', { querySelector: (q: string) => (q === 'button:not([type=button])' ? save : null) }),
      stop = vi.fn();
    page.fire('keydown', { key: 'Enter', target: t, preventDefault: stop });
    expect(stop).toHaveBeenCalled();
    expect(save.click).toHaveBeenCalledOnce();
    expect(t.value).toBe('Paneer');
  });
  it('is done with the name where there is no form, and leaves a word that is still being put together alone', () => {
    const t = name('Dal');
    page.fire('keydown', { key: 'Enter', target: t, preventDefault: () => {} });
    expect(t.blur).toHaveBeenCalledOnce();
    page.fire('keydown', { key: 'Enter', isComposing: true, target: t, preventDefault: () => {} });
    expect(t.blur).toHaveBeenCalledOnce();
  });
  it('and lines that are pasted in become one, with the cursor where it was', () => {
    const t = name('Paneer\ntikka');
    page.fire('input', { target: t });
    expect(t.value).toBe('Paneer tikka');
    expect(t.setSelectionRange).toHaveBeenCalledWith(5, 5);
  });
  it('says so on the key of the phone’s keyboard', async () => {
    const { growBox } = await import('../src/views/numbox');
    expect(growBox('name="name"', 'Dal')).toContain('enterkeyhint="done"');
  });
});

describe('a box that takes a unit', () => {
  it('is left to its handler: the water sheet reads "330 ml" and "1.5 l"', () => {
    const save = vi.fn(),
      box = { type: 'text', inputMode: 'decimal', value: '330 ml', validity: { badInput: false }, closest: () => null, focus: vi.fn() };
    submitForm({ dataset: {}, isConnected: true, querySelectorAll: () => [box] } as never, save);
    expect(save).toHaveBeenCalledOnce();
  });
});

describe('an amount nobody can take, and Add tapped right away', () => {
  const type = (v: string) => {
    view.showReview([aiRow(item(), [])]);
    app.openSheet('ai');
    page.type({ data: { ai: 'g', i: '0' } }, v);
    page.fire('focusout', { target: { dataset: { ai: 'g', i: '0' }, value: v, closest: () => null } });
  };
  it.each([['6000', 'That is more than 5 kg'], ['0', 'Enter an amount'], ['', 'Enter an amount']])('%s: says so and logs nothing, not the amount before it', (v, says) => {
    type(v);
    vi.advanceTimersByTime(120); // the finger comes off the button
    act('aisave');
    expect(logged()).toEqual([]);
    expect(page.message()).toContain(says);
    expect(page.byId('aig0')!.value).toBe(v); // what was typed is there to be mended
    expect(page.byId('aig0')!.calls).toContain('focus');
  });
  it('is over once the amount that counts stands in the box again and is seen there', () => {
    type('');
    page.fire('pointerdown', { target: { closest: () => null } }); // another tap, with 120 back in the box
    act('aisave');
    expect(logged()).toEqual([['Roti', 120]]);
  });
});

describe('the title of the check screen', () => {
  it('gives way to the pen and the X with a name of one long word', () => {
    expect(rule('.akhead .grow')).toContain('min-width:0');
    expect(rule('.akhead .grow')).toContain('overflow-wrap:anywhere');
  });
  const title = (value: string) => {
    const grow = { dataset: { v: value } },
      box = { value, closest: () => grow } as unknown as HTMLTextAreaElement;
    const q = page.doc.querySelector;
    page.doc.querySelector = ((s: string) => (s === '#sheet .akhead textarea' ? box : q.call(page.doc, s))) as typeof q;
    return { box, undo: () => (page.doc.querySelector = q) };
  };
  it('says the name the meal is logged under when an amount turns the order of its foods', () => {
    view.showReview([aiRow(item(), []), aiRow(item({ name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 200, kcal: 230 }), [])]);
    app.openSheet('ai');
    const { box, undo } = title('Roti and dal tadka');
    page.type({ data: { ai: 'g', i: '1' } }, '900');
    undo();
    expect(box.value).toBe('Dal tadka and roti');
  });
  it('takes a new name with the cursor resting in it, but not once it was emptied to type one', () => {
    view.showReview([aiRow(item({ name: 'Food Envy tiramisu' }), [])]);
    app.openSheet('ai');
    for (const [was, now] of [['Tiramisu', 'Food Envy tiramisu'], ['', '']]) {
      const { box, undo } = title(was);
      page.doc.activeElement = box;
      page.type({ data: { ai: 'g', i: '0' } }, '130');
      undo();
      expect(box.value).toBe(now);
    }
    page.doc.activeElement = null;
  });
});

describe('pulling the sheet down by its title', () => {
  const head = (over: string) => {
    const p = { style: {} as Record<string, string> },
      h = { closest: (q: string) => (q === '.sheet-p' ? p : null), setPointerCapture: vi.fn() };
    const target = { closest: (q: string) => (q === '.sheet-h' ? h : q.split(',').includes(over) ? {} : null) };
    return { p, h, target };
  };
  const swipe = (t: ReturnType<typeof head>, type: string, by: number) => {
    page.fire('pointerdown', { target: t.target, clientY: 100, pointerId: 1, pointerType: type });
    for (let y = 0; y <= by; y += 5) page.fire('pointermove', { clientY: 100 + y, pointerId: 1 });
    vi.advanceTimersByTime(200);
    page.fire('pointerup', { clientY: 100 + by });
  };
  const open = () => (view.showReview([]), app.openSheet('ai'));
  it('closes it with a finger, though the title is a box to type in', () => {
    open();
    const t = head('label');
    swipe(t, 'touch', 160);
    expect(t.h.setPointerCapture).toHaveBeenCalled();
    expect(app.sheet).toBeNull();
  });
  it('takes a tap for a tap: nothing moves, so the title can be changed', () => {
    open();
    const t = head('label');
    swipe(t, 'touch', 5);
    expect(t.h.setPointerCapture).not.toHaveBeenCalled();
    expect(t.p.style.transform ?? '').toBe('');
    expect(app.sheet).not.toBeNull();
  });
  it('leaves a mouse, which marks words there, and a title that is being typed in', () => {
    open();
    swipe(head('label'), 'mouse', 160);
    expect(app.sheet).not.toBeNull();
    const t = head('label');
    page.doc.activeElement = { tagName: 'TEXTAREA', closest: (q: string) => (q === '.sheet-h' ? t.h : null) };
    swipe(t, 'touch', 160);
    page.doc.activeElement = null;
    expect(app.sheet).not.toBeNull();
  });
});

describe('the sliding ground of a choice that is changed in place', () => {
  it('has the colour the button ends with, not the first moment of its own fade', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    let on = 0;
    const btn = (i: number) => ({ dataset: { act: 'cbasis', k: String(i) }, style: {} as Record<string, string>, animate() {}, getAttribute: () => String(i === on), closest: (q: string) => (q === SLIDES ? g : null), getBoundingClientRect: () => ({ left: 100 * i, top: 0, width: 100, height: 40 }) });
    const g = { isConnected: true, clientLeft: 0, clientTop: 0, scrollLeft: 0, scrollTop: 0, classList: { add() {}, remove() {} }, getBoundingClientRect: () => ({ left: 0, top: 0 }), prepend() {}, querySelector: () => null, querySelectorAll: (): unknown[] => all.filter((_, i) => i === on) };
    const all: ReturnType<typeof btn>[] = [btn(0), btn(1)];
    // As a browser does it: a button whose colour is on its way says where it is, which at first is nothing.
    vi.stubGlobal('getComputedStyle', (b: { style: Record<string, string> }) => ({ backgroundColor: b.style.transition === 'none' ? 'rgb(255, 255, 255)' : 'rgba(0, 0, 0, 0)' }));
    const made: Record<string, string>[] = [];
    const make = page.doc.createElement;
    page.doc.createElement = (() => {
      const style: Record<string, string> = {};
      made.push(style);
      return { style, setAttribute() {}, remove() {}, animate: () => ({}) };
    }) as never;
    const go = slideFrom(all[1] as never)!;
    on = 1;
    go();
    page.doc.createElement = make;
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(made[0].backgroundColor).toBe('rgb(255, 255, 255)');
  });
});
