import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
    for (const f of ['app_theme', 'widget_colors']) expect(existsSync(`${res}values-night/${f}.xml`), f).toBe(false);
    expect(readFileSync('capacitor.config.ts', 'utf8')).toContain("style: 'DARK'");
    expect(css).toContain(`--dark:${readFileSync(`${res}values/app_theme.xml`, 'utf8').match(/app_background">(#\w+)</)![1]}`);
  });
  it('begins on the same orange everywhere: splash screen, web app and the first page, which the metal runs off', () => {
    const orange = readFileSync('src/rooms.css', 'utf8').match(/data-room=orange\][^}]*--top:(#\w+)/)![1];
    expect(readFileSync('index.html', 'utf8')).toContain(`name="theme-color" content="${orange}"`);
    expect(readFileSync('capacitor.config.ts', 'utf8')).toContain(`backgroundColor: '${orange}'`);
    expect(readFileSync('android/app/src/main/res/values/app_theme.xml', 'utf8')).toContain(`splash_background">${orange}<`);
    expect(readFileSync('scripts/make_android_icons.py', 'utf8')).toContain(`OPENING = '${orange}'`);
    const web = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    expect([web.background_color, web.theme_color]).toEqual([orange, orange]);
  });
  it('and no comment in Android’s own files holds two dashes: the app is not built then (31 December 2026)', () => {
    const app = 'android/app/src/main/';
    for (const f of (readdirSync(app, { recursive: true }) as string[]).filter((f) => f.endsWith('.xml') && !f.includes('assets')))
      for (const [, words] of readFileSync(app + f, 'utf8').matchAll(/<!--([\s\S]*?)-->/g)) expect(words, f).not.toContain('--');
  });
});
