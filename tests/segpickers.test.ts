import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ACT as ActMap } from '../src/app';
import { ACTIVITY, PACES } from '../src/nutrients';

// Activity and Pace are button groups (rows and a segmented group), each writing into a hidden input of the
// same form so the preview and the submit handlers read them as before. Tests run in node, so the tap is
// driven on small stand-ins for the buttons.
const hiddenValue = (h: string, n: string) => new RegExp(`<input type="hidden" name="${n}" value="([^"]*)"`).exec(h)?.[1];
const pressed = (h: string, act: string) => [...h.matchAll(new RegExp(`data-act="${act}" data-k="([^"]*)" aria-pressed="(true|false)"`, 'g'))].filter((m) => m[2] === 'true').map((m) => m[1]);

let ACT: typeof ActMap;
let planFields: (p: object) => string;
let vWelcome: () => string;
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {} });
  vi.stubGlobal('window', { addEventListener: () => {} });
  ({ ACT } = await import('../src/app'));
  ({ planFields } = await import('../src/views/settings'));
  ({ vWelcome } = await import('../src/views/welcome'));
});

describe('Activity and pace pickers', () => {
  it('draws no dropdown and keeps the current values in hidden inputs', () => {
    const h = planFields({ activity: 1.375, pace: 0.75 });
    expect(h).not.toContain('<select');
    expect(hiddenValue(h, 'activity')).toBe('1.375');
    expect(hiddenValue(h, 'pace')).toBe('0.75');
    expect(pressed(h, 'pactivity')).toEqual(['1.375']);
    expect(pressed(h, 'ppace')).toEqual(['0.75']);
    expect(h.match(/data-act="pactivity"/g)!.length).toBe(ACTIVITY.length);
    expect(h.match(/data-act="ppace"/g)!.length).toBe(PACES.length);
    expect(h.match(/role="group"/g)!.length).toBe(2);
    expect(h).toContain('id="pacegrp" role="group" aria-labelledby="pacel" aria-describedby="pacenote"');
    expect(h).toContain('id="pacenote"');
    expect(h).toContain('>0.25 kg</button>');
  });
  // "3 to 5 workouts" stood ticked before anyone had answered, and gave someone who sits all day about 500 calories too many.
  it('leaves the normal week for the person to answer, and starts at 0.5 kg a week', () => {
    const h = planFields({});
    expect(hiddenValue(h, 'activity')).toBe('');
    expect(pressed(h, 'pactivity')).toEqual([]);
    expect(hiddenValue(h, 'pace')).toBe('0.5');
    expect(pressed(h, 'ppace')).toEqual(['0.5']);
  });
  it('the welcome steps have no dropdown for them either', () => {
    expect(vWelcome()).not.toContain('<select');
  });
  it('tapping a choice sets the hidden value, marks it pressed and updates the preview', () => {
    const attrs = new Map<string, string>();
    const mk = (k: string) => ({ dataset: { k }, setAttribute: (n: string, v: string) => attrs.set(k + n, v) });
    const buttons = [mk('0.5'), mk('1')];
    const hidden = { value: '0.5' };
    let events = 0;
    const form = { querySelector: () => hidden, dispatchEvent: () => ++events };
    const el = { ...buttons[1], closest: () => form, parentElement: { querySelectorAll: () => buttons } };
    buttons[1] = el as never;
    ACT.ppace!('1', el as never, new Event('click'));
    expect(hidden.value).toBe('1');
    expect(events).toBe(1);
    expect(attrs.get('0.5aria-pressed')).toBe('false');
    expect(attrs.get('1aria-pressed')).toBe('true');
  });
});
