import { beforeEach, describe, expect, it, vi } from 'vitest';

// Android's back button, from the button itself to what the app does. The check on Android phones found on 22 December 2026
// that back in Settings closed the app: the answer was "to the screen before", and nothing listened to it.
let press = () => {};
const did: string[] = [];
vi.mock('@capacitor/core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true } }));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (name: string, f: () => void) => {
      if (name === 'backButton') press = f;
      return { remove: async () => {} };
    },
    exitApp: async () => void did.push('left the app'),
  },
}));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: { addListener: async () => ({ remove: async () => {} }) } }));

const { initNative } = await import('../src/native');
let at: { sheetOpen: boolean; tab: string; step?: boolean; from?: string; inside?: boolean };
const say = (what: string) => () => void did.push(what);

describe('a press of the back button', () => {
  beforeEach(async () => {
    did.length = 0;
    await initNative({ state: () => at, closeSheet: say('sheet'), goStepBack: say('step'), goToday: say('today'), goMeals: say('meals'), goBefore: say('before'), goInside: say('inside'), onPause: () => {} });
  });
  const back = (s: typeof at) => {
    at = s;
    press();
    return did.splice(0);
  };

  it('in Settings goes to the screen it was opened from, and never closes the app', () => {
    expect(back({ sheetOpen: false, tab: 'settings', from: 'train' })).toEqual(['before']);
    expect(back({ sheetOpen: false, tab: 'settings', from: 'today' })).toEqual(['before']);
    expect(back({ sheetOpen: false, tab: 'settings' })).toEqual(['today']);
  });

  it('closes a sheet, goes back a step in the welcome, and to Meals or Today', () => {
    expect(back({ sheetOpen: true, tab: 'today' })).toEqual(['sheet']);
    expect(back({ sheetOpen: false, tab: 'welcome', step: true })).toEqual(['step']);
    for (const tab of ['shop', 'dishes']) expect(back({ sheetOpen: false, tab }), tab).toEqual(['meals']);
    for (const tab of ['meals', 'train', 'progress']) expect(back({ sheetOpen: false, tab }), tab).toEqual(['today']);
  });

  it('inside Meals first goes one step back there: from the week to the day, from a search to all dishes', () => {
    expect(back({ sheetOpen: false, tab: 'meals', inside: true })).toEqual(['inside']);
    expect(back({ sheetOpen: true, tab: 'meals', inside: true })).toEqual(['sheet']);
    expect(back({ sheetOpen: false, tab: 'shop', inside: true })).toEqual(['meals']);
    expect(back({ sheetOpen: false, tab: 'today', inside: true })).toEqual(['left the app']);
  });

  it('inside a part of Settings goes to the list, and from the list to the screen before', () => {
    expect(back({ sheetOpen: false, tab: 'settings', from: 'train', inside: true })).toEqual(['inside']);
    expect(back({ sheetOpen: true, tab: 'settings', from: 'train', inside: true })).toEqual(['sheet']);
    expect(back({ sheetOpen: false, tab: 'settings', from: 'train', inside: false })).toEqual(['before']);
  });

  it('leaves the app from Today and the first step of the welcome only', () => {
    expect(back({ sheetOpen: false, tab: 'today' })).toEqual(['left the app']);
    expect(back({ sheetOpen: false, tab: 'welcome', step: false })).toEqual(['left the app']);
  });
});
