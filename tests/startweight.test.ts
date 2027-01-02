import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { calcTargets } from '../src/nutrients';
import { defaultState } from '../src/state';

// Settings and the weight of now. Found on 22 December 2026: the box called "Current weight" held the start weight, so
// after losing 18 kg it still said 100, saving any change set targets for someone of 100 kg, and putting the real
// weight in turned "-17.5 kg since start" into "+0.5 kg".
standIn();
const app = await import('../src/app');
const settings = await import('../src/views/settings');
const welcome = await import('../src/views/welcome');
const { vProgress } = await import('../src/views/progress').then((m) => ({ vProgress: m.weightCard }));
const profile = { sex: 'm' as const, age: 30, heightCm: 178, startKg: 100, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' as const };
beforeEach(() => {
  const s = defaultState();
  s.profile = { ...profile };
  s.weights = { '2026-08-01': 100, '2026-12-16': 82.4, '2026-12-19': 82, '2026-12-21': 81.6 };
  app.setState(s);
  vi.useFakeTimers({ now: new Date(2026, 11, 22, 9), toFake: ['Date'] });
});
/** Sends the profile form with these answers. */
const save = (v: Record<string, string> = {}) => {
  const all: Record<string, string> = { age: '30', height: '178', start: '100', goal: '75', activity: '1.55', pace: '0.5', ...v };
  vi.stubGlobal('FormData', class { get = (k: string) => all[k] ?? null; });
  settings.profileFormHtml(app.S.profile!); // the form is on the screen
  app.FORMS.profile!({ dataset: { form: 'profile' } } as never);
};

describe('the profile in Settings', () => {
  it('calls the start weight by its name', () => {
    const html = settings.profileFormHtml(app.S.profile!);
    expect(html).toContain('Start weight (kg)');
    expect(html).not.toContain('Current weight');
  });
  it('works out the targets for the latest weight, and says which', () => {
    save({ activity: '1.375' });
    expect(app.S.targets.kcal).toBe(calcTargets({ ...profile, activity: 1.375, startKg: 82 }, true).kcal);
    expect(app.S.profile!.startKg).toBe(100);
    expect(settings.settingsAll()).toContain('At 82\u00a0kg, your body uses about');
  });
  // The check-in called last week "over your target" when the target had been lowered a moment ago.
  it('dates a new target for the check-in, set by the profile or by hand, but not a few calories either way', () => {
    app.S.targets = calcTargets({ ...profile, activity: 1.375, startKg: 82 }, true);
    save({ activity: '1.375', age: '31' });
    expect(app.S.prefs.adjusted).toBeUndefined();
    save({ activity: '1.55' });
    expect(app.S.prefs.adjusted).toBe('2026-12-22');
    delete app.S.prefs.adjusted;
    const own: Record<string, string> = { kcal: '1800', protein: '150', carbs: '180', fat: '53', fibre: '30' };
    vi.stubGlobal('FormData', class { get = (k: string) => own[k] ?? null; });
    app.FORMS.targets!({ dataset: { form: 'targets' } } as never);
    expect([app.S.targets.kcal, app.S.prefs.adjusted]).toEqual([1800, '2026-12-22']);
  });
  it('uses the start weight while nothing has been weighed', () => {
    app.S.weights = {};
    save();
    expect(app.S.targets.kcal).toBe(calcTargets(profile, true).kcal);
  });
  it('a mistyped start weight is put right in the first weigh-in too, which the welcome logged from it', () => {
    app.S.weights = { '2026-12-21': 100 };
    save({ start: '90' });
    expect(app.S.weights).toEqual({ '2026-12-21': 90 });
    expect(app.S.targets.kcal).toBe(calcTargets({ ...profile, startKg: 90 }, true).kcal);
  });
  // Someone who had lost 18 kg typed the weight of now into Start weight, and the first weigh-in became 82 kg with it.
  it('leaves the first weigh-in alone once there are others, or once it is more than a week old', () => {
    save({ start: '82' });
    expect(app.S.weights['2026-08-01']).toBe(100);
    app.S.profile = { ...profile };
    app.S.weights = { '2026-12-14': 100 };
    save({ start: '82' });
    expect(app.S.weights).toEqual({ '2026-12-14': 100 });
    expect(app.S.profile!.startKg).toBe(82);
  });
  it('leaves other weigh-ins alone, and the loss since the start with them', () => {
    save({ age: '31' });
    expect(app.S.weights).toEqual({ '2026-08-01': 100, '2026-12-16': 82.4, '2026-12-19': 82, '2026-12-21': 81.6 });
    expect(vProgress()).toContain('since start (100&nbsp;kg)');
  });
});

describe('the welcome', () => {
  it('still asks for the current weight, which is the start', () => {
    expect(welcome.vWelcome()).toContain('aria-label="Current weight in kg"');
  });
});
