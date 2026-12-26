// The app is called Cals and Reps. Everywhere a person can see the name, it is that name; the old project name
// (Cut to 90) is left only where changing it would lose data or break a live address.
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { APP_ID, APP_NAME, TAGLINE } from '../src/brand';

const read = (p: string) => readFileSync(p, 'utf8');
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

describe('the app name', () => {
  it('is Cals and Reps, with its tagline', () => {
    expect(APP_NAME).toBe('Cals and Reps');
    expect(TAGLINE).toBe('Daily AI calories and workouts tracker');
  });

  it('is the name Android shows under the icon and in the widget', () => {
    const xml = read('android/app/src/main/res/values/strings.xml');
    expect(xml).toContain(`<string name="app_name">${APP_NAME}</string>`);
    expect(xml).toContain(`<string name="title_activity_main">${APP_NAME}</string>`);
    expect(xml).toContain(`Open ${APP_NAME} to start`);
    expect(read('capacitor.config.ts')).toContain(`appName: '${APP_NAME}'`);
  });

  it('is in the page title, the install manifest and the privacy policy', () => {
    expect(read('index.html')).toContain(`<title>${APP_NAME}</title>`);
    const m = JSON.parse(read('public/manifest.webmanifest')) as { name: string; short_name: string };
    expect(m.short_name).toBe(APP_NAME);
    expect(m.name).toBe(`${APP_NAME}: ${TAGLINE}`);
    expect(read('public/privacy.html')).toContain(`<h1>${APP_NAME} privacy policy</h1>`);
    expect(read('docs/PRIVACY.md')).toContain(`# ${APP_NAME} privacy policy`);
  });

  it('is the app id, the same in Capacitor, Gradle, the Java package and the test scripts', () => {
    expect(read('capacitor.config.ts')).toContain(`appId: '${APP_ID}'`);
    const gradle = read('android/app/build.gradle');
    expect(gradle).toContain(`namespace = "${APP_ID}"`);
    expect(gradle).toContain(`applicationId "${APP_ID}"`);
    const xml = read('android/app/src/main/res/values/strings.xml');
    expect(xml).toContain(`<string name="package_name">${APP_ID}</string>`);
    expect(xml).toContain(`<string name="custom_url_scheme">${APP_ID}</string>`);
    const java = walk('android/app/src/main/java').filter((f) => f.endsWith('.java'));
    expect(java.length).toBeGreaterThan(0);
    for (const f of java) {
      expect(f.replace(/\\/g, '/')).toContain(`java/${APP_ID.replaceAll('.', '/')}/`);
      expect(read(f)).toContain(`package ${APP_ID};`);
    }
    expect(read('scripts/android-check.mjs')).toContain(`const PKG = '${APP_ID}'`);
    const old = [...walk('android/app/src/main'), 'capacitor.config.ts', 'scripts/android-check.mjs', 'scripts/device-check-failed.sh'].filter((f) => /com[.\\/]cutto90/.test(read(f)) || /com[\\/]cutto90/.test(f));
    expect(old).toEqual([]);
  });

  it('keeps the on-device database names, so data from older builds still loads', () => {
    expect(read('src/state.ts')).toContain("const DB_NAME = 'cutto90'");
    expect(read('src/state.ts')).toContain("const LS_KEY = 'cutto90.state'");
  });

  // The owner, 26 December 2026: "I don't want that silly name to appear anywhere".
  it('leaves the old name in no file of the repository, but for the old web address where it is needed', () => {
    const MAY = [
      'AGENTS.md', // says that the old address has to stay
      'src/moved.ts', 'vercel.json', 'tests/moved.test.ts', 'scripts/signin-check.mjs', // send people on from there
      'supabase/migrations/20261125000000_sync.sql', 'supabase/migrations/20261126000000_ai.sql', // applied: never edited
      'tests/appname.test.ts',
    ];
    const files = execFileSync('git', ['ls-files'], { encoding: 'utf8', maxBuffer: 1e7 }).split('\n').filter((f) => f && !/\.(png|jpe?g|webp|ico|woff2|jar|keystore|gz|xlsx)$/.test(f));
    expect(files.length).toBeGreaterThan(300);
    const old = /cut[ _-]?(?:to|2)[ _-]90/i;
    expect(files.filter((f) => old.test(f) || (!MAY.includes(f) && old.test(read(f))))).toEqual([]);
  });
});
