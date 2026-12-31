import { execFileSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vitest/config';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import pkg from './package.json' with { type: 'json' };
// @ts-expect-error a plain script
import { examplePage } from './scripts/example.mjs';

const env = process.env;
const git = (...a: string[]) => {
  try {
    return execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return ''; // no git, or no history here
  }
};

/**
 * Where this build goes. production: the website and the bundle for Google Play. test-app: the app that updates itself on
 * the testers' phones. preview: everything built from another branch. development: this computer, and whatever nobody named.
 * Only the first two send error reports (canReport() in src/crash.ts).
 */
const stage = env.APP_ENV || (env.VERCEL_ENV === 'production' ? 'production' : env.VERCEL_ENV ? 'preview' : 'development');
const real = stage === 'production' || stage === 'test-app';
/** The commit, always seven letters long: git's own short form grows with the history it has, and the builds have different ones. */
const commit = (git('rev-parse', 'HEAD') || env.VERCEL_GIT_COMMIT_SHA || env.GITHUB_SHA || '').slice(0, 7) || 'unknown';
/** When the commit was made, as 20261225072752 (UTC). Without git the time of the build, which still comes after everything before it. */
const made = new Date((Number(git('show', '-s', '--format=%ct', 'HEAD')) || Date.now() / 1000) * 1000).toISOString().replace(/\D/g, '').slice(0, 14);
/**
 * The name of the version in Sentry. package.json says 3.0.0 for hundreds of commits, and among those Sentry goes by what
 * stands after the +, letter by letter: so the time comes first, or it would order them by the letters of a commit id and
 * never notice that a mended error is back. The website and the Android app made from one commit share one name. What is not
 * for real people is "3.0.0-preview", which Sentry puts before 3.0.0.
 */
const release = `cals-and-reps@${pkg.version}${real ? '' : `-${stage}`}+${made}.${commit}`;

/** The page says which build it is (read in src/crash.ts). Not in the code: every file would get a new name with every commit. */
const nameTheBuild: Plugin = {
  name: 'name-the-build',
  transformIndexHtml: (_html, { server, path }) => (server || !path.endsWith('/index.html') ? [] : [{ tag: 'meta', attrs: { name: 'build', content: [release, stage, env.APP_BUILD].filter(Boolean).join(' ') }, injectTo: 'head' }]),
};

/** Nobody can sign in at the address of a preview: there the website has a page that puts an example log in place and one that starts afresh, and AI logging gives sample answers. */
const triable = stage === 'preview' && !!env.VERCEL_ENV;
if (triable) env.VITE_AI_DEMO = '1';
const exampleLog: Plugin = {
  name: 'example-log',
  generateBundle() {
    if (triable) for (const [fileName, source] of Object.entries<string>(examplePage())) this.emitFile({ type: 'asset', fileName, source });
  },
};

// Readable error reports. Every file of the app gets an id of its own in every build, so the same commit gives the same files
// with the key and without it. With the key (SENTRY_AUTH_TOKEN: Vercel's Production, and main on GitHub) the build also makes
// source maps and sends them to Sentry. They are never written into dist/. When Sentry does not take them the build goes on:
// an app that is out is worth more than a report that can be read.
const key = (real && env.SENTRY_AUTH_TOKEN) || undefined;
env.SENTRY_CLI_NO_TELEMETRY = '1'; // the uploader inside the plugin reports about itself, whatever `telemetry` says
const readable = sentryVitePlugin({
  org: 'tejesh-25',
  project: 'cals-and-reps',
  authToken: key,
  silent: !key,
  telemetry: false,
  release: key ? { name: release, inject: false } : { inject: false, create: false, setCommits: false, finalize: false, deploy: false },
  sourcemaps: { upload: !!key, delete: true },
  errorHandler: (e) => console.warn(`${env.GITHUB_ACTIONS ? '::warning title=Error reports::' : ''}A step with Sentry failed, so error reports from this build may not be readable: ${e.message.split('\n')[0]}`),
});

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (in a folder of its own), a custom domain, or inside a Play Store TWA.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __SENTRY_DEBUG__: false, __SENTRY_TRACING__: false },
  // Two pages: the app, and the page where an account is deleted without it (Google Play asks for one).
  build: { target: 'es2020', assetsInlineLimit: 0, rolldownOptions: { input: ['index.html', 'delete-account.html'] } },
  plugins: [nameTheBuild, exampleLog, readable],
  // A test that is the first to load a whole screen needs 2 to 3 seconds, and over 5 while the computer is busy.
  test: { environment: 'node', testTimeout: 20_000 },
});
