import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error a plain script
import { problems } from '../scripts/check-build.mjs';

// What a build is called in Sentry, and what may be in it (vite.config.ts, scripts/check-build.mjs, android.yml).

const VARS = ['APP_ENV', 'APP_BUILD', 'VERCEL_ENV', 'VERCEL_GIT_COMMIT_SHA', 'GITHUB_SHA', 'GITHUB_ACTIONS', 'SENTRY_AUTH_TOKEN'];
/** The build settings as they are with these variables, with stand-ins for git and for the Sentry plugin. */
async function built(vars: Record<string, string>, git: Record<string, string> = { 'rev-parse': '63c097eece45ecb38b64d45409251f1e2d9d0a1d', show: '1798183672' }) {
  vi.resetModules();
  for (const v of VARS) vi.stubEnv(v, vars[v] ?? '');
  let sentry: any;
  vi.doMock('@sentry/vite-plugin', () => ({ sentryVitePlugin: (o: unknown) => ((sentry = o), { name: 'sentry' }) }));
  vi.doMock('node:child_process', () => ({ execFileSync: (_: string, [what]: string[]) => { if (!git[what]) throw new Error('no git'); return Buffer.from(git[what] + '\n'); } })); // prettier-ignore
  const config = (await import('../vite.config')).default as any;
  const line = (path: string) => config.plugins[0].transformIndexHtml('', { path })[0]?.attrs;
  return { config, sentry, line, name: line('/index.html').content as string };
}
afterEach(() => {
  vi.doUnmock('@sentry/vite-plugin');
  vi.doUnmock('node:child_process');
  vi.unstubAllEnvs();
});

describe('the name of a build', () => {
  it.each([
    ['the website', { VERCEL_ENV: 'production' }, 'cals-and-reps@3.0.0+20261225072752.63c097e production'],
    ['the test app', { APP_ENV: 'test-app', APP_BUILD: '575' }, 'cals-and-reps@3.0.0+20261225072752.63c097e test-app 575'],
    ['the Play bundle', { APP_ENV: 'production', APP_BUILD: '7' }, 'cals-and-reps@3.0.0+20261225072752.63c097e production 7'],
    ['a preview of the website', { VERCEL_ENV: 'preview' }, 'cals-and-reps@3.0.0-preview+20261225072752.63c097e preview'],
    ['an app from another branch', { APP_ENV: 'preview', APP_BUILD: '576' }, 'cals-and-reps@3.0.0-preview+20261225072752.63c097e preview 576'],
    ['this computer', {}, 'cals-and-reps@3.0.0-development+20261225072752.63c097e development'],
  ])('is right for %s', async (_what, vars, name) => {
    expect((await built(vars)).name).toBe(name);
  });
  it('without git is the commit the server names and the time of the build', async () => {
    expect((await built({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_SHA: '7f82faee1995050520e4314ca106cfec7c6580a0' }, {})).name).toMatch(/^cals-and-reps@3\.0\.0\+20\d{12}\.7f82fae production$/);
    // Never a word straight after the +: letters come after every time, and nothing would ever be newer.
    expect((await built({ VERCEL_ENV: 'production' }, {})).name).toMatch(/^cals-and-reps@3\.0\.0\+20\d{12}\.unknown production$/);
  });
  it('puts later commits after earlier ones, whatever their ids', async () => {
    const at = async (sha: string, time: number) => (await built({ VERCEL_ENV: 'production' }, { 'rev-parse': sha.repeat(40), show: String(time) })).name.split(/[+ ]/)[1];
    expect((await at('f', 1798183672)) < (await at('0', 1798183673))).toBe(true);
    expect((await at('f', 1798761599)) < (await at('0', 1798761600))).toBe(true); // over the end of a year
  });
  it('is on the page of the app only, and not in the code', async () => {
    const { config, line } = await built({ VERCEL_ENV: 'production' });
    expect(line('/delete-account.html')).toBeUndefined();
    expect(line('/index.html').name).toBe('build');
    expect(JSON.stringify(config.define)).not.toMatch(/63c097e|20261225/);
  });
});

describe('source maps', () => {
  it('are sent for what real people get, and never written into dist', async () => {
    const { sentry, config } = await built({ VERCEL_ENV: 'production', SENTRY_AUTH_TOKEN: 'k' });
    expect(sentry).toMatchObject({ authToken: 'k', telemetry: false, release: { name: 'cals-and-reps@3.0.0+20261225072752.63c097e', inject: false }, sourcemaps: { upload: true, delete: true } });
    expect(sentry.sourcemaps.filesToDeleteAfterUpload).toBeUndefined();
    expect(config.build.sourcemap).toBeUndefined(); // set here, they would be written first
    expect(process.env.SENTRY_CLI_NO_TELEMETRY).toBe('1');
  });
  it.each<Record<string, string>>([{ VERCEL_ENV: 'preview', SENTRY_AUTH_TOKEN: 'k' }, { SENTRY_AUTH_TOKEN: 'k' }, { APP_ENV: 'preview', SENTRY_AUTH_TOKEN: 'k' }, { VERCEL_ENV: 'production' }])('are not sent and nothing is told to Sentry with %o', async (vars) => {
    const { sentry } = await built(vars);
    expect(sentry).toMatchObject({ authToken: undefined, release: { inject: false, create: false, setCommits: false, finalize: false, deploy: false }, sourcemaps: { upload: false, delete: true } });
  });
  it('that Sentry does not take are a warning, not the end of the build', async () => {
    const said = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { sentry } = await built({ APP_ENV: 'test-app', SENTRY_AUTH_TOKEN: 'k', GITHUB_ACTIONS: 'true' });
    sentry.errorHandler(new Error('401 Unauthorized\n    at x'));
    expect(said.mock.calls).toEqual([[expect.stringMatching(/^::warning title=Error reports::.*401 Unauthorized$/)]]);
    said.mockRestore();
  });
});

describe('what a build must not hold', () => {
  it.each([
    ['index-AAAAAAAA.js.map', '{}', 'a source map'],
    ['index-AAAAAAAA.js', 'x\n//# sourceMappingURL=index-AAAAAAAA.js.map', 'a link to a source map'],
    ['a.js', 'const k="sntrys_abc"', 'a key for Sentry'],
    ['a.js', 'const k="0123456789012345678901234"', 'a key for Sentry'],
    ['a.html', 'SENTRY_AUTH_TOKEN', 'the name of the key for Sentry'],
  ])('%s', (name, text, what) => {
    expect(problems(name, Buffer.from(text), '0123456789012345678901234')).toEqual([what]);
  });
  // Google may show an app of this size to fewer people from 15 February 2027 if its code is not optimised (audit, 31 December 2026).
  it('lets the list of renamed classes go to Google Play, where only Google reads it, and no other map', () => {
    expect(problems('BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map', Buffer.from('a.b -> c'))).toEqual([]);
    expect(problems('base/assets/public/assets/index-AAAAAAAA.js.map', Buffer.from('{}'))).toEqual(['a source map']);
    expect(problems('assets/proguard.map', Buffer.from('a.b -> c'))).toEqual(['a source map']);
  });
  it('has the code of the store build optimised, and the device check can try that build', () => {
    expect(readFileSync('android/app/build.gradle', 'utf8')).toMatch(/release \{[\s\S]*minifyEnabled true[\s\S]*proguard-android-optimize\.txt/);
    expect(readFileSync('.github/workflows/android-check.yml', 'utf8')).toContain('assembleRelease --no-daemon -PdeviceCheck');
  });
  it('lets the app itself through', () => {
    expect(problems('crash-sdk-AAAAAAAA.js', Buffer.from('SENTRY_RELEASE __SENTRY_DEBUG__ sentry-dbid-0 map source'))).toEqual([]);
  });
  it('is looked for after every build, and in the finished app before anyone can have it', () => {
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts.build).toMatch(/vite build && node scripts\/check-build\.mjs$/);
    const [apk, aab] = readFileSync('.github/workflows/android.yml', 'utf8').split('\n  release-aab:');
    expect(apk.indexOf('check-build.mjs android/app/build/outputs/apk/debug/app-debug.apk')).toBeGreaterThan(apk.indexOf('assembleDebug'));
    expect(apk.indexOf('check-build.mjs')).toBeLessThan(apk.indexOf('- name: Upload the APK'));
    expect(aab.indexOf('check-build.mjs')).toBeGreaterThan(aab.indexOf('bundleRelease'));
    expect(aab.indexOf('check-build.mjs')).toBeLessThan(aab.indexOf('- name: Upload the bundle'));
  });
  it('gives the key to the one step that builds, on main only, whenever a test build is published', () => {
    const wf = readFileSync('.github/workflows/android.yml', 'utf8');
    for (const step of wf.split(/\n {6}- /).filter((s) => s.includes('secrets.SENTRY_AUTH_TOKEN'))) expect(step).toMatch(/^name: Build the web app\n/);
    expect(wf.match(/SENTRY_AUTH_TOKEN: .*/g)).toEqual(["SENTRY_AUTH_TOKEN: ${{ github.event_name != 'pull_request' && github.ref == 'refs/heads/main' && secrets.SENTRY_AUTH_TOKEN || '' }}", "SENTRY_AUTH_TOKEN: ${{ github.ref == 'refs/heads/main' && secrets.SENTRY_AUTH_TOKEN || '' }}"]);
  });
});
