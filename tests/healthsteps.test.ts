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
    await steps.syncSteps();
    expect(app.S.prefs.health).toBe(true);
    Object.assign(hc, { may: 'yes', steps: 9000 });
    await steps.syncSteps();
    expect(app.S.days[today()].st).toBe(9000);
  });
  it('stop when the person has taken the permission back', async () => {
    hc.may = 'no';
    await steps.syncSteps();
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
