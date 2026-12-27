# Contributing to Cals and Reps

Thanks for helping. This page is the short version; [AGENTS.md](AGENTS.md) has the rules for every job and
says which file of [docs/rules](docs/rules) to read for the part you change, and
[docs/NEXT.md](docs/NEXT.md) says where the build stands and what comes next. Everyone taking part follows the
[code of conduct](CODE_OF_CONDUCT.md).

## Set up

You need Node 22. Python 3 with `openpyxl` is only needed to rebuild the food database.

```bash
npm ci
npm run dev
```

The app opens at the address Vite prints. Everything is stored in your browser, so you can play with it freely.

On Windows, files are checked out with Unix line endings (`.gitattributes`). A clone made before 14 December 2026 may still have Windows line endings, which fail a few tests: clone again, or, with nothing uncommitted, run `git rm --cached -r . -q` and then `git reset --hard` once.

## Before you open a pull request

```bash
npm run lint
npm test
npm run build
```

All three must pass. Continuous integration runs them again, along with the Android build.

- Work on a branch named `feature/<short-name>`, made from an up-to-date `main`.
- Keep one feature or fix per pull request.
- Add or update a test with every change in behaviour (`tests/`, Vitest).
- For a screen change, try it at phone width (360 px) in light and dark mode and with large text, and say so in
  the pull request.

## House rules

- **Old saves must keep loading.** Any change to the saved `State` needs a `migrate()` path and a test in
  `tests/backups.test.ts`.
- **Plain TypeScript, no framework.** Screens are template strings; every user or database string goes through
  `esc()`. Ask before adding a library.
- **Copy:** plain English, sentence case, no em dashes, and no medical claims or diagnoses.
- **Safety:** calorie targets never go below 1,500 kcal for men or 1,200 kcal for women, custom targets included.
- **Look:** use the tokens in `src/styles.css`, never a new colour. Colour is for data only.
  `tests/design.test.ts` checks this.
- **Motion:** every transition ends within 300 ms and never blocks a tap. `tests/motion.test.ts` checks this.
- **Accessibility:** a button's spoken name contains the words shown on it. `tests/a11y.test.ts` checks this.
- **Food data:** `public/foods.json` is generated. Change the builders in `scripts/` and run `npm run data`; never
  edit the file by hand.
- **Privacy:** a new outside service must be added to the Content-Security-Policy in `index.html` and `vercel.json`
  (and to the list in `tests/csp-helpers.ts`, so `tests/csp.test.ts` checks that both allow it), to both copies of
  the privacy policy, `docs/privacy-policy.md` (then `npm run privacy`), and to the services table in `README.md`.
- **Secrets:** never commit `.env` files, keystores, API keys or `android/local.properties`.

## Reporting bugs and ideas

Open an issue with the bug or idea form, or the code of conduct form if someone's behaviour here worries you. For anything security related, please follow [SECURITY.md](SECURITY.md)
instead of opening a public issue.

## Licence

By sending a pull request, you agree that your work is shared under the [MIT licence](LICENSE), like the rest of the code.
