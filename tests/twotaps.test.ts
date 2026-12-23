import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NKEYS } from '../src/nutrients';
import { defaultState } from '../src/state';
import { today } from '../src/util';
import { standIn } from './page';

// One tap that throws something away, with no way back (the review of 23 December 2026): targets the person had typed, a
// recipe half written, the tester code, and changes to a food that "Open again" opened over. And water that was not added.
const page = standIn();
const app = await import('../src/app');
const { isArmed, disarm } = app;
const settings = await import('../src/views/settings');
const { openEntry } = await import('../src/views/edit');
const { openAi } = await import('../src/views/ai');
const tester = await import('../src/tester');
const { logWater } = await import('../src/views/water');
for (const v of ['recipe', 'pro', 'food', 'unsaved']) await import(`../src/views/${v}.ts`);

let now = 0;
const el = { closest: () => null } as unknown as HTMLElement;
const tap = (a: string, k = '', on = el) => app.ACT[a](k, on, {} as Event);
const again = (a: string, k = '', on = el) => ((now += 1000), tap(a, k, on));
const D = today();
beforeEach(() => {
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 1850, protein: 150, carbs: 180, fat: 55, fibre: 30, custom: true };
  s.days = { [D]: { e: [{ id: 'e1', slot: 'l', name: 'Poha', fid: null, g: 200, v: NKEYS.map(() => 10), t: Date.now() }] } };
  app.setState(s);
  app.closeSheet();
  page.clear();
  disarm();
});

describe('takes a second tap', () => {
  it('the targets from the profile, over the person’s own', () => {
    const values: Record<string, string> = { age: '30', height: '178', start: '82', goal: '75', activity: '1.55', pace: '0.5' };
    vi.stubGlobal('FormData', class { get = (k: string) => values[k] ?? null; }); // prettier-ignore
    const form = { dataset: { form: 'profile' } as Record<string, string>, closest: () => form, querySelector: () => null, querySelectorAll: () => [], dispatchEvent() {} };
    const pick = { ...form, closest: () => form, parentElement: { ...form, classList: { remove() {} } } } as never;
    tap('psex', 'm', pick);
    tap('userecalc', '', form as never);
    expect(app.S.targets).toMatchObject({ kcal: 1850, custom: true });
    expect(isArmed('userecalc')).toBe(true);
    const profile = settings.readProfile(form as never);
    expect(settings.targetPreview(profile, app.S.targets)).toMatch(/data-act="userecalc"[^>]*>Tap again to replace your own targets</);
    again('userecalc', '', form as never);
    expect(app.S.targets.custom).toBeFalsy();
    expect(app.S.targets.kcal).not.toBe(1850);
    expect(settings.targetPreview(profile, app.S.targets)).not.toContain('Tap again');
  });

  it('a recipe that is not saved yet', () => {
    tap('recipe');
    page.type('rname', 'Dal tadka');
    app.closeSheet();
    tap('recipe');
    tap('rreset');
    expect(page.html()).toContain('value="Dal tadka"');
    expect(page.html()).toContain('>Tap again to empty it<');
    again('rreset');
    expect(page.html()).not.toContain('Dal tadka');
  });

  it('AI logging turned off, which forgets the code', async () => {
    await tester.setTester('a-long-tester-code');
    app.openSheet('pro');
    tap('protesteroff');
    expect(tester.testerOn()).toBe(true);
    expect(page.html()).toContain('>Tap again to turn it off<');
    again('protesteroff');
    await vi.waitFor(() => expect(tester.testerOn()).toBe(false));
  });
});

describe('"Open again" for a meal that was not added', () => {
  const closeByAccident = () => {
    openAi('describe', 'l', D);
    page.type('ait', 'two rotis and dal');
    app.closeSheet();
    expect(page.message()).toContain('Open again');
  };
  it('opens it', () => {
    closeByAccident();
    tap('undo');
    expect(app.sheet).toBe('ai');
  });
  it('closes what was opened meanwhile', () => {
    closeByAccident();
    openEntry('e1');
    tap('undo');
    expect(app.sheet).toBe('ai');
  });
  it('leaves a food with unsaved changes open, which asks first, and is still offered then', () => {
    closeByAccident();
    openEntry('e1');
    tap('estep', '1');
    tap('undo');
    expect(app.sheet).toBe('edit');
    expect(page.html()).toContain('Leave without saving?');
    expect(page.message()).toContain('Open again');
  });
});

describe('water near the most a day can hold', () => {
  it('says what was really added, and that there is no room for more', () => {
    app.S.days[D].w = 9800;
    logWater(D, 500);
    expect(app.S.days[D].w).toBe(10000);
    expect(page.message()).toMatch(/Added 200 ml\. 10 L/);
    page.clear();
    logWater(D, 500);
    expect(page.message()).toContain('10 L is the most for one day');
    expect(page.message()).not.toContain('Added');
  });
});
