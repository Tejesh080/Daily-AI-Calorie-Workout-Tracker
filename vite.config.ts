import { defineConfig } from 'vitest/config';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import pkg from './package.json' with { type: 'json' };

// Readable crash reports: when SENTRY_AUTH_TOKEN is set (Vercel and GitHub Actions secrets), the build makes
// source maps, uploads them to Sentry for this release, then deletes them so they are never published.
// Without the token the build is exactly as before.
const sentry = process.env.SENTRY_AUTH_TOKEN
  ? sentryVitePlugin({
      org: 'tejesh-25',
      project: 'cut-to-90',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: `cut-to-90@${pkg.version}` },
      sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
      telemetry: false,
    })
  : null;

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (/cut-to-90/), a custom domain, or inside a Play Store TWA.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Two pages: the app, and the page where an account is deleted without it (Google Play asks for one).
  build: { target: 'es2020', assetsInlineLimit: 0, sourcemap: sentry ? 'hidden' : false, rolldownOptions: { input: ['index.html', 'delete-account.html'] } },
  plugins: sentry ? [sentry] : [],
  test: { environment: 'node' },
});
