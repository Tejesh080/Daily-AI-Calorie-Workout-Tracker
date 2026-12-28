# Security policy

## Reporting a problem

Please report security problems privately, not in a public issue: use GitHub's private vulnerability reporting
(the Security tab, "Report a vulnerability"). Include what an attacker could do, the app version (Settings shows
it), and the steps to reproduce. You will get a reply within a few days.

Only the latest version of the app gets fixes.

## What the app protects

- **Your log stays on your phone.** Food, weight, workouts and profile live in the app's own storage, with a
  copy in your account. Nothing else is sent anywhere unless you use a feature that needs it or turn error reports on (the website also counts page views);
  every service the app talks to, and what it sends, is in
  [docs/PRIVACY.md](docs/PRIVACY.md).
- **Only the app's own code runs.** The page carries a strict Content-Security-Policy (`index.html`, and the same
  header for the website in `vercel.json`): no inline or outside scripts, and connections only to the services in the
  privacy policy. `tests/csp.test.ts` fails if the two fall out of step or a service the app calls is missing.
- **Text from food databases, the AI and web pages is escaped** before it reaches the page (`esc()`), and the app
  never links out to a page the AI found.
- **No secrets in the app or the repository.** The AI provider key and the code of the paid tests are Supabase secrets; the key
  used by the AI test set is a GitHub Actions secret. The Supabase key in `src/config.ts` is the public one, and
  every database function checks the signed-in user (`auth.uid()`) or is closed to the app altogether.
- **AI logging** is limited per day on the server, refuses anything over the size limits before the provider sees it,
  and ignores instructions written inside a meal (tested by the AI test set).
- **Dependencies:** Dependabot checks npm packages weekly and the rest monthly; `npm audit` must be clean.
- **Android:** the app only asks for the camera (barcodes and meal photos), notifications (reminders you turn on) and
  reading steps from Health Connect; a build fails if any other health permission appears
  (`scripts/check-permissions.mjs`).

## In scope

Reading or changing another person's synced data, using AI logging without being allowed to or beyond the daily
limit, running script in the app, getting the app to send data to a service not in the privacy policy, and anything
that leaks the provider key.

## Not in scope

Problems that need an already unlocked, rooted phone, and reports from automated scanners without a way to exploit
them.
