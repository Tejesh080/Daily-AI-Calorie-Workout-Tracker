import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';

// The steps sheet (31 December 2026): its Save stands at the foot, under the daily goal too. A goal typed there and saved
// with that button was dropped, and on a day without a count the message was "Steps cleared".
const page = standIn();
let app: typeof import('../src/app');
let steps: typeof import('../src/views/steps');
const DAY = '2026-12-31';
/** What is typed in the goal box; it was drawn with 10000. */
let goal = '10000';
/** The count box of the sheet as last drawn: a sheet drawn again has a new, empty one. */
let count = { drawn: -1, box: { value: '', defaultValue: '', closest: () => null } };
beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 31, 12, 0));
  const real = page.doc.querySelector;
  const countBox = () => {
    if (count.drawn !== page.draws()) count = { drawn: page.draws(), box: { value: '', defaultValue: '', closest: () => null } };
    return count.box;
  };
  page.doc.querySelector = (q: string) =>
    q === '#sheet [name="goal"]' ? ({ value: goal, defaultValue: '10000', focus() {}, select() {}, classList: { add() {}, remove() {} }, setAttribute() {} } as never) : q === '#sheet [name="n"]' ? (countBox() as never) : real(q);
  app = await import('../src/app');
  steps = await import('../src/views/steps');
});
beforeEach(async () => {
  const { defaultState } = await import('../src/state');
  app.setState(defaultState());
  goal = '10000';
  page.clear();
  steps.openSteps();
});
const save = (n: string) => {
  vi.stubGlobal('FormData', class { get = () => n; });
  app.FORMS.stepsave({ dataset: {}, closest: () => null } as never);
};

describe('Save in the steps sheet', () => {
  it('saves a goal typed above it, and leaves a day without a count alone', () => {
    goal = '8,000';
    save('');
    expect(app.S.prefs.stepGoal).toBe(8000);
    expect(page.message()).toContain('Goal set to 8,000 steps a day');
    expect(app.S.days[DAY]).toBeUndefined();
  });
  it('does not take the phone’s count for a typed one when only the goal changed', () => {
    app.S.days[DAY] = { e: [], st: 7820 };
    goal = '9000';
    save('7,820');
    expect(app.S.prefs.stepGoal).toBe(9000);
    expect(app.S.days[DAY].typed).toBeUndefined();
  });
  it('saves a new count and a new goal together', () => {
    goal = '9000';
    save('12345');
    expect([app.S.days[DAY].st, app.S.prefs.stepGoal]).toEqual([12345, 9000]);
  });
  it('saves nothing while the goal is wrong', () => {
    goal = '50';
    save('12345');
    expect(app.S.prefs.stepGoal).toBeUndefined();
    expect(app.S.days[DAY]).toBeUndefined();
  });
  it('saves no goal while the count is wrong', () => {
    goal = '8000';
    save('abc');
    expect(app.S.prefs.stepGoal).toBeUndefined();
    expect(app.S.days[DAY]).toBeUndefined();
    expect(page.message()).toContain('Enter a whole number of steps');
  });
});

// The sheet is drawn again for the new goal, and the count typed above and not saved went with the old one.
describe('Set goal in the steps sheet', () => {
  it('keeps a count that is typed and not saved yet in its box', () => {
    const box = () => page.doc.querySelector('#sheet [name="n"]') as unknown as HTMLInputElement;
    box().value = '4321';
    goal = '9000';
    vi.stubGlobal('FormData', class { get = () => goal; });
    app.FORMS.stepgoal({ dataset: {}, closest: () => null } as never);
    expect(app.S.prefs.stepGoal).toBe(9000);
    expect(box().value).toBe('4321');
    expect(app.S.days[DAY]).toBeUndefined();
  });
});
