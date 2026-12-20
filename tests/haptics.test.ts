import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Vibration means something happened (15 December 2026): a light tick for a choice, a firm buzz when food is logged,
// a warning before deleting. Moving around (opening a sheet, changing day, swiping a sheet away) never buzzes, or
// every tap would buzz and none would mean anything.
const src = (f: string) => readFileSync(`src/${f}`, 'utf8');
/** The body of a handler `name(...) {` in a file, up to the next handler at the same indent. */
const handler = (text: string, name: string) => {
  const i = text.search(new RegExp(`\\n  ${name}\\([^)]*\\) \\{`));
  expect(i, name).toBeGreaterThan(-1);
  const rest = text.slice(i + 1);
  const end = rest.slice(1).search(/\n  [a-zA-Z]+(\([^)]*\) \{|: )/);
  return end < 0 ? rest : rest.slice(0, end + 1);
};

describe('vibration', () => {
  it('stays still when moving around Today', () => {
    const today = src('views/today.ts');
    for (const h of ['wkday', 'wkinfo', 'daytoday', 'foodlog', 'nutri', 'mealopen']) expect(handler(today, h), h).not.toContain('haptic(');
    expect(handler(src('views/foodlog.ts'), 'flday')).not.toContain('haptic(');
    expect(handler(src('views/quick.ts'), 'quickadd')).not.toContain('haptic(');
  });
  it('ticks on a choice, and buzzes when food is logged and before a delete', () => {
    const today = src('views/today.ts');
    for (const h of ['plhide', 'plshow', 'prep']) expect(handler(today, h), h).toContain("haptic('tap')");
    expect(src('feedback.ts')).toContain("haptic('success')");
    expect(src('app.ts')).toContain("haptic('warning')");
  });
});
