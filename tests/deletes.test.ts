import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { logFood, peekDay } from '../src/logic';
import { today } from '../src/util';
import type { Food } from '../src/foods';

// Drawing the page needs a browser; these handlers only have to change the state and show the message.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (['render', 'renderSheet', 'save', 'closeSheet'].includes(k as string) ? none : t[k as string]) });
});

// Every delete takes two taps or offers Undo on its message (AGENTS.md). These four were one tap with no way back.
const box = { innerHTML: '', firstElementChild: null as unknown };
const oats: Food = { id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 1), portions: [] };
const run = (name: string, k = '') => ACT[name](k, {} as HTMLElement, {} as Event);

beforeAll(async () => {
  // The screens register their buttons when imported, and one of them listens on the document while it loads.
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    await import('../src/views/meals');
    await import('../src/views/water');
  } finally {
    vi.unstubAllGlobals();
  }
});

beforeEach(() => {
  setState(defaultState());
  box.innerHTML = '';
  vi.stubGlobal('document', { querySelector: (q: string) => (q === '#toastbox' ? box : null), querySelectorAll: () => [], getElementById: () => null, activeElement: null, addEventListener: () => {} });
  vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: () => {}, addEventListener: () => {} });
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  return () => vi.unstubAllGlobals();
});

describe('one-tap deletes offer Undo', () => {
  it('Remove on an opened dish takes the logged meal away and Undo puts it back as it was', () => {
    const d = today();
    logFood(d, 'b', oats, 40);
    const before = structuredClone(S.days[d]);
    run('dunlog', S.days[d].e[0].id);
    expect(peekDay(d)!.e).toHaveLength(0);
    expect(box.innerHTML).toContain('Removed from breakfast');
    expect(box.innerHTML).toContain('data-act="undo"');
    run('undo');
    expect(S.days[d]).toEqual(before);
  });

  it('Clear water empties the day and Undo brings the water back', () => {
    const d = today();
    S.days[d] = { e: [], w: 750 };
    run('h2oclear');
    expect(peekDay(d)!.w ?? 0).toBe(0);
    expect(box.innerHTML).toContain('data-act="undo"');
    run('undo');
    expect(S.days[d].w).toBe(750);
  });

});
