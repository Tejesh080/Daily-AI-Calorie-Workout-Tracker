# Error reports that hold nothing personal and can be read

25 December 2026. The owner asked for error monitoring with Sentry, with nothing in it about food, weight, searches or the person, and off by default. This is step 1 of the plan: reports that are private and readable. The later steps (kinds of silent failures and a small store for offline, checks on the data, speed, Android's own crashes, dashboard and alerts) build on it.

| | Before | Now |
|---|---|---|
| Who sends | Everyone who set up before 13 December, unasked; who said no still sent a count | Only who said yes, on the phone where they said it; who was never asked is asked once |
| What a report is | What the client gathered, less a list of known personal fields. A food's name and an email came through in the error's text | Built from nothing: only what is on a list goes in |
| Where it happened | Files as the build made them, "index-Z0OAfdQA.js, line 348" | Our own file and line; Sentry has the maps, nobody else |
| Which version | The name of the app and `@3.0.0` for hundreds of builds | One name for each commit, in the order of time, so Sentry notices when a mended error is back |
| The person's place | IP address, country and city | None |

## How it works

- **One way in.** Whatever goes wrong comes to `reportError()` in `src/app.ts` and from there to `noteError()` in `src/crash.ts`. The Sentry client listens to nothing on the page by itself.
- **One way out.** `gate()` in `src/crash-sdk.ts` stands in front of the network. It lets only errors through, and only as the report that `cleanReport()` in `src/crash-clean.ts` builds. The client has ways to send that ask nobody first, so a filter inside it would not do.
- **Lists, not filters.** The words of an error, its kind and the screens are looked up in lists. What is not on one becomes "…", a number "#". A new food or a new way to phrase an error cannot slip through, because nothing has to be recognised as personal.
- **No place.** Sentry works out a city and an internet provider from the connection, also when it is set to keep no addresses. A report that already has them is left alone, so every report says it comes from nowhere (`NOWHERE`).
- **Never a fault of its own.** An error that cannot be read is replaced before the client sees it, because the client would throw into the app and keep a timer running for good. At most 20 reports in one run. Nothing here is waited for.
- **The name of a build** stands in the page, not in the code, so the app's files keep their names when only the commit is new. Only the website and the apps people use send reports, never a preview or a build from a branch.
- **When Sentry is down** the app is released all the same, with a warning. Source maps are never written into the build, and `scripts/check-build.mjs` looks through every build, and through the finished APK, for a map or a key.

- **Trying it out.** `scripts/report-check.mjs`, run from the Actions tab, opens the live website, says yes, makes it fail once with personal words in the fault, and waits until Sentry has taken the report.

## What was weighed

- **Our own sender instead of Sentry's client.** With reports built by hand, the client mostly gives the reading of stacks, the queue and the pauses Sentry asks for. It stays, because the next steps use more of it; it loads after the first screen and only for who said yes.
- **A stand-in id to count how many people meet a fault.** It would tie one person's reports together. Without one Sentry counts reports, not people.
- **The last ten screens** say how a fault was reached. Google Play wants them named as "App interactions", which the store answers now do.
- **Asking again who said yes before today.** The policy they agreed to named the screen, the version and the browser. The new reports hold less that is personal, so they are not asked again.

## Not reported yet

A save that the phone refuses, a database that does not open (the yes lies inside it), and parts of the app that do not load. They are step 2, built the same day; see below.

## Step 2: faults nobody notices, and reports without a connection

- **Kinds.** `WHATS` in `src/crash-clean.ts` is the whole list: `database`, `save-spare`, `save-lost`, `part`, `foods`, `steps`. A report carries one of these words as the tag `what`, never one from outside the list. One of each kind in a run, through `noteFault()`.
- **What is no fault.** A browser without a database (or with it blocked), and a part or the food list the website cannot load while it has no connection. The Android app has its files with it, so there it counts.
- **A database that does not open** hides the person's answer, which lies in it. So the yes is noted beside it as well, in localStorage (`cutto90.reports`, the character 1 and nothing else). It is only read when the database does not open, and goes with a no.
- **No connection.** A report the network did not take waits in localStorage (`cutto90.waiting`) and goes at the next start or as soon as the phone is online. Only reports that are already clean are kept: the first five, none sent after 14 days. One that Sentry refused is not kept. A no and "Delete all my data" delete them.
- **The person's data comes first.** On a full phone the waiting reports are thrown away before a save is given up.
- **Left out.** Files that could not be read when importing or restoring (the person is told, and it is their file), the camera, the clipboard, and Health Connect saying no.

## Step 3: numbers that cannot be right

- **Where.** `src/datacheck.ts` looks through what the app holds in an idle moment, once however often it is asked before that. The first look of a run reads everything. A look after a save reads only the days written to since (`touched` in `src/state.ts`), with the targets, the weigh-ins and today's or an open workout: reading a year of days after every food was too much for a cheap phone. Only for who said yes. It only reads, the person sees nothing, and a look that fails does nothing.
- **Kinds.** `food-number`, `target-number` (the step and water goals too), `weight-number` (weigh-ins, start and goal weight, sets), `day-number` (water, steps): not a number, endless or negative. `total`: a day's total that is not the sum of its foods, or holds a food that no meal on Today shows.
- **No false alarm.** An unknown nutrient (null), a short row from an old save and the last hair of a sum are all right. A day with a broken food is told once, as `food-number`, not as a wrong total too. The old backups in the tests and a full save raise nothing.
- **Only the kind.** The error says "value out of bounds" every time, and the kind is its `fingerprint` as well, so Sentry keeps the five apart although they come from one line.
- **Left out.** Numbers that are thrown away when a save or a backup is read (`migrate()` makes them safe before anyone sees them), body measurements, and a day's total against a stored one, since the app stores none.
