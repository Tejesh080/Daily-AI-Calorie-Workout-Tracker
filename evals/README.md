# AI test set

Real meals and packs with known right answers (`cases.ts`), sent to the real AI with exactly the request the app
makes, and scored on what the app would show (`score.ts`, `ai.eval.ts`).

- Runs on every pull request that changes the AI prompt, the app's AI sums or the food database, and from the
  Actions tab (AI test set). The result and a table of every case are on the run's summary page.
- Needs the secrets `ELEVENVOICE_API_KEY_FOR_GPT` and `ELEVENVOICE_BASE_URL` (and `AI_MODEL`, if Supabase has it) in GitHub (Settings > Secrets and variables > Actions). Use a key kept only for
  testing. Without it the run is skipped.
- A pull request may go in when every hard case passes (labels: one right answer) and at least 70% of all cases do.
- Locally: `ELEVENVOICE_API_KEY_FOR_GPT=... ELEVENVOICE_BASE_URL=... npm run eval`. The report is written to `evals/report.md`.

To add a case, put the photo in `images/` (shrunk to 1024 px on the long side, as the app sends it), write down the
right numbers and where they came from, and add it to `cases.ts`.

## Workouts told in one's own words

`workoutcases.ts` holds workouts the way people tell them, with every set the check screen has to show, and `workoutscore.ts` says what
was off (`workouts.eval.ts` runs them). They may go in when no weight is wrong without the app asking about it, and nine of ten come out exactly as said.
Alone: `npm run eval -- workouts`, or "Only the workouts" in the Actions tab, where they can be read up to five times each.
