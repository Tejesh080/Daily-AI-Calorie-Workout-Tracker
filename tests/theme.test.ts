import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Molten Sun has one look (31 December 2026): the rooms carry the colour, and white words need them dark, whatever the phone says about
// light and dark. Before that every colour had two values, and the Android app told the page which to take.
describe('one look for everyone', () => {
  const css = readFileSync('src/styles.css', 'utf8') + readFileSync('src/rooms.css', 'utf8');
  it('asks the phone nothing about light and dark', () => {
    expect(css).not.toContain('prefers-color-scheme');
    expect(css).toMatch(/:root\{color-scheme:dark;/); // for the phone's own boxes: a date, a choice, the bar beside a list
    for (const page of ['index.html', 'delete-account.html']) {
      const html = readFileSync(page, 'utf8');
      expect(html, page).toContain('<meta name="color-scheme" content="dark">');
      expect(html.match(/name="theme-color"/g), page).toHaveLength(1);
    }
  });
  it('says so to Android, which would turn the page dark a second time or write black signs on a dark bar', () => {
    const res = 'android/app/src/main/res/';
    expect(readFileSync(`${res}values/styles.xml`, 'utf8')).toContain('<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.NoActionBar">');
    expect(readFileSync(`${res}values/styles.xml`, 'utf8')).toContain('<item name="android:isLightTheme" tools:targetApi="q">false</item>');
    expect(existsSync(`${res}values-night/app_theme.xml`)).toBe(false);
    expect(readFileSync('capacitor.config.ts', 'utf8')).toContain("style: 'DARK'");
    expect(css).toContain(`--dark:${readFileSync(`${res}values/app_theme.xml`, 'utf8').match(/app_background">(#\w+)</)![1]}`);
  });
});
