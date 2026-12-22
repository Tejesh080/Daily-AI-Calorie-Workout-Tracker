import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { standIn } from './page';
import { defaultState } from '../src/state';

// On the website the tab bar and its + are on the screen before the saved data has been read. A tap on + in that moment
// opened a sheet that could not be drawn (found by random tapping on 22 December 2026).
standIn();
const app = await import('../src/app');
await import('../src/views/quick');

it('a tap does nothing until the data is read, except "Try again" when it cannot be', () => {
  expect(app.S).toBeUndefined();
  expect(app.actionFor('quickadd')).toBeNull();
  expect(app.actionFor('reload')).toBeTypeOf('function');
  app.setState(defaultState());
  expect(app.actionFor('quickadd')).toBeTypeOf('function');
  expect(app.actionFor('nothing like this')).toBeNull();
  expect(app.actionFor(undefined)).toBeNull();
  const main = readFileSync('src/main.ts', 'utf8');
  expect(main, 'every tap goes through it').toContain('const fn = actionFor(el.dataset.act);');
  expect(main).toMatch(/if \(link && S\) onTabTap\(/);
});
