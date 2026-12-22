import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS } from '../src/nutrients';
import { defaultState, type Entry } from '../src/state';
import { addDays } from '../src/util';

// What a vibration means, pressed through the app's own buttons. Found on 22 December 2026: yesterday's lunch copied from
// the log sheet made no buzz at all, the same lunch copied on Today gave the firm one that is kept for a delete, and
// a food that was moved buzzed differently from a meal that was moved.
const buzz = vi.hoisted(() => vi.fn());
vi.mock('../src/native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), haptic: buzz }));
standIn();
const app = await import('../src/app');
const food = await import('../src/views/food');
const { openEntry } = await import('../src/views/edit');
const { openMealMove } = await import('../src/views/mealmove');
const { logActivity } = await import('../src/logic');
await import('../src/views/today');
await import('../src/views/progress');

const T = '2026-12-21',
  Y = addDays(T, -1);
const poha = (id: string): Entry => ({ id, slot: 'l', name: 'Poha', fid: null, g: 200, v: NKEYS.map(() => 10), t: new Date(2026, 11, 20, 13).getTime() });
const el = { closest: () => null } as unknown as HTMLElement;
const tap = (a: string, k = '') => app.ACT[a](k, el, {} as Event);
/** Sends one of the app's forms with these values in its boxes. */
function submit(form: string, v: Record<string, string>) {
  vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; }); // prettier-ignore
  app.FORMS[form]({ dataset: {} } as never);
}
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 14), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.days = { [Y]: { e: [poha('y1')] } };
  app.setState(s);
  app.closeSheet();
  buzz.mockClear();
  return () => vi.useRealTimers();
});

describe('food that is copied is food that is logged', () => {
  const ways: [string, () => void][] = [
    ['"Same as yesterday" on Today', () => tap('sameyday', 'l')],
    ['yesterday’s meal in the log sheet', () => (food.openLog('l', T), tap('fcopy', 'slot'))],
    ['all of yesterday in the log sheet', () => (food.openLog('l', T), tap('fcopy', 'day'))],
    ['"Log again today" in Edit food', () => (openEntry('y1'), tap('eagain'))],
    ['a meal copied to today', () => (openMealMove(Y, 'l'), tap('mmcopy', '1'), submit('mealmove', { date: T, time: '13:00' }))],
  ];
  it.each(ways)('%s', (_name, go) => {
    go();
    expect(app.S.days[T]?.e).toHaveLength(1);
    expect(buzz.mock.calls).toEqual([['success']]);
  });
});

describe('a change that is saved', () => {
  it('buzzes the same for a meal that is moved and an activity that is corrected as for an edited food', () => {
    openMealMove(Y, 'l');
    submit('mealmove', { date: T, time: '13:00' });
    expect(app.S.days[T]?.e).toHaveLength(1);
    expect(buzz.mock.calls).toEqual([['success']]);
    buzz.mockClear();
    tap('pastw', logActivity(T, 'Walk', 30)!.id);
    submit('actedit', { name: 'Walk', min: '45', date: T });
    expect(Object.values(app.S.lifts)[0].min).toBe(45);
    expect(buzz.mock.calls).toEqual([['success']]);
  });
});

describe('the firm buzz', () => {
  it('is for the tap that deletes and for starting a workout, nothing else', () => {
    const files = readdirSync('src', { recursive: true }).map(String).filter((f) => f.endsWith('.ts')).sort();
    const uses = files.flatMap((f) => readFileSync(`src/${f}`, 'utf8').split("haptic('press')").slice(1).map(() => f.replace(/\\/g, '/')));
    expect(uses).toEqual(['app.ts', 'views/train.ts']);
  });
});
