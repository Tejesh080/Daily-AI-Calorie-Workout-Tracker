import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';

// Steps from Health Connect. Found on 22 December 2026: one question Health Connect did not answer (it was being
// updated) switched the connection off for good, without a word, and once it was found missing the app did not look
// again until it was started anew.
const hc = vi.hoisted(() => ({ may: 'yes' as 'yes' | 'no' | 'down', there: true, steps: 4000 }));
vi.mock('@capacitor/core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true } }));
vi.mock('@capgo/capacitor-health', () => ({
  Health: {
    isAvailable: async () => ({ available: hc.there }),
    checkAuthorization: async () => {
      if (hc.may === 'down') throw new Error('Health Connect is being updated');
      return { readAuthorized: hc.may === 'yes' ? ['steps'] : [] };
    },
    queryAggregated: async () => ({ samples: [{ startDate: new Date().toISOString(), value: hc.steps }] }),
  },
}));
const page = standIn();
const app = await import('../src/app');
const steps = await import('../src/views/steps');
const health = await import('../src/views/healthconnect');
const { defaultState } = await import('../src/state');
const { today } = await import('../src/util');
beforeEach(() => {
  Object.assign(hc, { may: 'yes', there: true, steps: 4000 });
  app.setState(defaultState());
  app.S.prefs.health = true;
});

describe('steps from Health Connect', () => {
  it('stay connected when Health Connect does not answer, and fill in once it does', async () => {
    hc.may = 'down';
    await health.syncHealth();
    expect(app.S.prefs.health).toBe(true);
    Object.assign(hc, { may: 'yes', steps: 9000 });
    await health.syncHealth();
    expect(app.S.days[today()].st).toBe(9000);
  });
  it('stop when the person has taken the permission back', async () => {
    hc.may = 'no';
    await health.syncHealth();
    expect(app.S.prefs.health).toBeUndefined();
  });
  it('can be connected as soon as Health Connect is there, without starting the app anew', async () => {
    delete app.S.prefs.health;
    hc.there = false;
    steps.openSteps();
    await new Promise((r) => setTimeout(r, 5));
    expect(page.html()).toContain('Health Connect can fill in your steps, but it’s not set up on this phone');
    app.closeSheet();
    hc.there = true;
    steps.openSteps();
    await new Promise((r) => setTimeout(r, 5));
    expect(page.html()).toContain('data-act="sthcon">Connect');
  });
});

// The card said "You can still type a day yourself", and the next look put the phone's count over it.
describe('a count typed by hand', () => {
  const type = (n: string) => {
    vi.stubGlobal('FormData', class { get = () => n; }); // prettier-ignore
    app.FORMS.stepsave({} as never);
  };
  const read = () => new Promise((r) => setTimeout(r, 10));
  it('stays, and gives way to the phone’s once the box is emptied', async () => {
    steps.openSteps();
    await read();
    type('12000');
    await health.syncHealth();
    expect(app.S.days[today()].st).toBe(12000);
    steps.openSteps();
    expect(page.html()).toContain('You typed this count. Empty the box and save to go back to the phone’s.');
    type('');
    await read();
    expect(app.S.days[today()]).toEqual({ e: [], st: 4000 });
    steps.openSteps();
    expect(page.html()).not.toContain('You typed this count');
  });
  it('stays also when Health Connect is connected after it', async () => {
    delete app.S.prefs.health;
    steps.openSteps();
    type('12000');
    steps.openSteps();
    expect(page.html()).not.toContain('You typed this count'); // there is no other count to go back to
    app.S.prefs.health = true;
    await health.syncHealth();
    expect(app.S.days[today()].st).toBe(12000);
  });
  it('is still known as typed after a restart, in a backup and on another phone', async () => {
    const { migrate } = await import('../src/state');
    const { applyRecord, mergeFirst, toRecords } = await import('../src/sync/records');
    steps.openSteps();
    type('12000');
    const day = today(),
      saved = app.S.days[day];
    expect(migrate(JSON.parse(JSON.stringify(app.S))).days[day]).toEqual(saved);
    expect(migrate({ days: { [day]: { e: [], typed: 1 } } }).days[day]).toEqual({ e: [] }); // typed, but no count
    const other = defaultState(),
      rec = toRecords(app.S).get(`day/${day}`)!;
    applyRecord(other, 'day', day, rec.data);
    expect(other.days[day]).toEqual(saved);
    // signing in for the first time: a count the account has already is not the one typed here
    expect(mergeFirst(app.S, 'day', day, { steps: null, st: 5000, w: null, hide: null })).not.toHaveProperty('typed');
    expect(mergeFirst(app.S, 'day', day, { steps: null, st: null, w: 250, hide: null })).toMatchObject({ st: 12000, typed: 1, w: 250 });
    applyRecord(other, 'day', day, { steps: null, st: 5000, w: null, hide: null });
    expect(other.days[day]).toEqual({ e: [], st: 5000 });
  });
});
