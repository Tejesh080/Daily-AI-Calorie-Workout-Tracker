import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

// The tester code form, and opening AI logging, whose code is loaded the first time it is wanted. Found on
// 22 December 2026: checking a code emptied the box, and what came late (the check, or the code on a slow connection)
// was drawn over the sheet open by then, emptying the box being typed in.
const page = standIn();
const load = vi.hoisted(() => ({ wait: Promise.resolve() as Promise<unknown>, opened: [] as unknown[][] }));
vi.mock('../src/views/ai', () => ({ openAi: (...a: unknown[]) => void load.opened.push(a) }));
const app = await import('../src/app');
const { loadAi } = await import('../src/views/pro');
await import('../src/views/quick');
const { openWeight } = await import('../src/views/weight');
const ai = await import('../src/ai');
const tester = await import('../src/tester');

const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
};
function gate<T = void>() {
  let open!: (v: T) => void, fail!: (e: unknown) => void;
  const p = new Promise<T>((r, x) => ((open = r), (fail = x)));
  return { p, open: (v: T) => open(v), fail: (e: unknown) => fail(e) };
}
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
const code = (v: string) => {
  vi.stubGlobal('FormData', class { get = () => v }); // prettier-ignore
  return app.FORMS.tester({} as HTMLFormElement) as unknown as Promise<void>;
};
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  app.setState(defaultState());
  app.closeSheet();
  tester.forgetTester();
  page.clear();
  page.doc.activeElement = null;
  load.opened.length = 0;
  loadAi.from = () => import('../src/views/ai');
});

describe('the tester code form', () => {
  it('keeps the code in the box while it is checked, and when it is wrong', async () => {
    const reply = gate<Response>();
    vi.stubGlobal('fetch', () => reply.p);
    app.openSheet('pro');
    act('protester');
    const done = code('open-sesame-4822');
    await settle();
    expect(page.html()).toContain('Checking…');
    expect(page.html()).toContain('value="open-sesame-4822"');
    reply.open(answer(401, { error: 'signin', message: 'That tester code is not right' }));
    await done;
    expect(page.html()).toContain('value="open-sesame-4822"');
    expect(page.message()).toContain('not right');
  });
  it('leaves the sheet open by then alone, and a right code still turns AI logging on', async () => {
    const reply = gate<Response>();
    vi.stubGlobal('fetch', () => reply.p);
    app.openSheet('pro');
    act('protester');
    const done = code('\u201copen-sesame-4821\u201d');
    await settle();
    app.closeSheet();
    openWeight('2026-12-21');
    const before = page.draws();
    reply.open(answer(400, { error: 'input' }));
    await done;
    expect(page.draws()).toBe(before);
    expect(tester.testerOn()).toBe(true);
    expect(ai.aiReady()).toBe(true);
  });
  it('turns AI logging on even when the phone cannot save the code', async () => {
    vi.stubGlobal('indexedDB', { open: () => { throw new Error('full'); } }); // prettier-ignore
    vi.stubGlobal('fetch', async () => answer(400, { error: 'input' }));
    app.openSheet('pro');
    act('protester');
    await code('open-sesame-4821');
    expect(tester.testerOn()).toBe(true);
    expect(page.html()).toContain('AI logging is on for this phone');
  });
  it('says so when the server does not answer, and can be tried again', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new DOMException('signal timed out', 'TimeoutError')));
    app.openSheet('pro');
    act('protester');
    await code('open-sesame-4821');
    expect(page.message()).toContain('Couldn’t check the code just now');
    expect(page.html()).toContain('Turn on AI logging');
  });
});

describe('opening AI logging while its code is still loading', () => {
  beforeEach(() => ai.setAiTransport(async () => ({ items: [], note: '' })));
  it('opens the sheet that was asked for', async () => {
    app.openSheet('quick');
    act('qdescribe');
    await settle();
    expect(load.opened).toHaveLength(1);
    expect(load.opened[0][0]).toBe('describe');
  });
  it('does not open over a sheet opened meanwhile, or once the menu was closed', async () => {
    const file = gate();
    loadAi.from = async () => (await file.p, import('../src/views/ai'));
    app.openSheet('quick');
    act('qsnap');
    app.closeSheet();
    openWeight('2026-12-21');
    file.open();
    await settle();
    expect(app.sheet).toBe('weight');
    expect(load.opened).toEqual([]);
  });
  it('says so when it cannot be loaded, and leaves the menu open', async () => {
    loadAi.from = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
    app.openSheet('quick');
    act('qdescribe');
    await settle();
    expect(app.sheet).toBe('quick');
    expect(page.message()).toContain('open AI logging. Check your connection');
  });
});
