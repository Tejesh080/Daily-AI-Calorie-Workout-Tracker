# Where the build stands and what comes next

Read this first in a new session, then `AGENTS.md`, and of `docs/rules/` only the file of the part you work on. Start a new session for each larger job: every step reads the whole conversation again. Updated 31 December 2026. Where each part of the plan stands is in the "Status" section at the top of `docs/PLAN.md`.

**The current plan is `docs/PLAN.md`**: the audit fixes still to do (Part A), the text cleanup (Part B), the look of the app (Part C), and the owner's decisions. The owner chose to build it in that order, one item per pull request, at most two at once. On 13 December the owner accepted every pick in section 8, and Parts C and most of D were built (#208 to #224); what is left and what waits on the owner is in the Status section. The sections below are the history up to 9 December.

## Start here, 2 January 2027

**The eight points the audit of 31 December 2026 wanted fixed before the launch are on main and live** (`76571e5`, the server function `ai-food` version 33; the owner's yes of 2 January 2027): a log that was lost when its person signed in again after the account was deleted (`SyncMeta.who`), "1 protein shake" read as 1 g of protein, fried dishes in gravy, chicken biryani, pav bhaji, water that is poured away (`tests/indianfoods.test.ts`), the camera's own pictures on Android (`dropShots()`), and the optimised store build. Next are the audit's points to fix soon; the audit is with the owner, not in this repository. Not tried yet: the optimised store build on a real phone, with Google's sign-in and Health Connect.

**The audit's points to fix soon, accounts and sync first: built on the work branch on 2 January 2027, not on main, waiting for the owner's yes.** Questions answered while the account is still coming no longer go over its targets, settings and programme, and Today opens as soon as the account's profile is here; what had come of a broken download never goes into the next person's account; a recipe that was only looked at is not called unsaved; an AI meal without a network says so, not "Sign in"; and Google on Android is asked for no key to the profile (to be tried on a real phone: sign out, sign in). The point about a deleted account was fixed already (`256db81`). The other points to fix soon (AI, food numbers, search, targets, workouts, store) are not begun.

**A plan of the owner to bring the old look back** (2 January 2027: the welcome and the opening stay, six parts are redrawn in the old look) waits for the answers in it. Checked that day: undoing `884ebf2` on main meets the four files the plan names, and with the work above also `src/sync/account.ts`, `docs/rules/accounts.md` and `src/views/welcome.ts` (the old look had the welcome in `src/views/settings.ts`).

## Start here, 31 December 2026

**The app has a new look, Molten Sun, on `main` and live since 31 December 2026 (#262).** The owner chose it from ten prototypes (“Yes this looks good, save the old look safely and om new branch build this look carefully one by one”). The owner said yes to `main` the same day (“yes, merge the new look into main”). The old look is kept in the branch `old-look`, which stands where `main` stood before.

What it is and why: `docs/superpowers/specs/2026-12-31-molten-sun-design.md`; what was built in which order: `docs/superpowers/plans/2026-12-31-molten-sun.md`; its rules: `docs/rules/design.md` and the file of each part. A few things to know before changing it: one look by day and night; each screen has a room of its own (`src/room.ts`), which never answers a finger; titanium only on the +, the tick, the wheel, the footprints and two rims; lime only for data; the opening plays once at a cold start and a tap skips it.

To look at it on a phone: every preview on Vercel has two pages for that (`scripts/example.mjs`). `/new.html` opens the app as a new person finds it, with the opening, the questions and the target; Google knows no preview, so there “Agree and sign in” goes straight to the questions. `/example.html` opens it with a log of several weeks. Each takes away what was tried before.

Not tried yet: a real phone in the hand (how smooth the opening, the glass and the wheel are on a cheap one, and any iPhone; the Android check and the iPhone scripts passed on 31 December), and the tests of the AI with real pictures. A new logo and pictures made with AI come later, from the owner; until then the app icon stays blue.

## Start here, 28 December 2026

**Google is the only way in, and the old web address is closed** (owner, 28 December 2026: “there should be only one option to sign in, that’s Google ... remove access via continue without account ... close all the open ends”). The start page has one button; no start without an account and no tester code; a backup is restored after signing in. Whoever has a log without an account keeps it, and Today asks them to sign in. The old address leads straight to the new one. What that asks of the store: a Google account for the reviewers, and Supabase Pro sooner (`docs/RELEASE_CHECKLIST.md`). Rules: `docs/rules/accounts.md`.

**On main and live** is what the last test app says (Settings, About); the owner says yes before each push to main, to the live server or to the live database.

**Train, made again** (owner, 29 December 2026: “It is really hard to use that section … So rework completely on this section”, then “yes, put Train on main and switch on the AI logging but before doing any of it, do a deep analysis and cross-check everything … make it apple level classy”). Three parts (Workouts, Progress, Exercises), every day can be opened and shows everything that was done, a search on the first screen, a workout put together from it, logging for earlier days, “Do it again”, and the progress of training inside Train. The body with the muscles of each workout, a ring and meters for the week, plates on the bar, and movements that say what changed. What the check found and what was decided: `docs/superpowers/specs/2026-12-29-train-rework-design.md`; rules: the last ones in `docs/rules/training.md` and “Train in pictures” in `docs/rules/design.md`. Not tried on a real phone yet.

**Train, made new, with the 3D woman, is in the app** (owner, 29 December 2026: “Firstly push the previously built things to main and completely eliminate the AI workout feature”, “add all the other things u built recently”). What it is and its rules: “Train, made new” in `docs/rules/training.md`. The drawing it was built from: `prototypes/2026-12-29-train-new/`; how the woman and the covers are made: `prototypes/2026-12-29-woman/` and `-covers/`. Next, wanted by the owner: about 75 more exercises (kettlebell, bands, gym machines, arms, legs, core, stretching and yoga), the list goes to the owner before any is made. A trainer or a physio has to look at the movements, hers and his, and at the 28 workouts before the Play Store.

**A second look at Train, 29 December 2026** (owner: “Fix these issues”): its faults are fixed (the typed line, missing pictures, words, large text; rules in `docs/rules/training.md`). Seven of nine changes to the look are built (30 December 2026). Four decisions wait for the owner (`docs/superpowers/plans/2026-12-29-train-second-look.md`): how far the clock of a workout is believed, days narrower than 48 px, the part of the server that still reads workouts, and sets ticked with nothing typed.

**The AI for workouts is gone** (owner, 29 December 2026: “completely eliminate the AI workout feature for now it doesn't make any sense”). It was called “Tell it your workout”. AI logging is for meals only; `docs/rules/ai.md` says what is left on the server and why.

**A small decision on Train waits for the owner:** under 10 kg the advice says a weight that dumbbells do not have (`src/session.ts` adds 1 kg). Recommended: say "try the next weight up" there, without a number.

**Being built: Train, made better** (owner, 28 December 2026: “just think of making this training section better with more workout ideas and symbols of how to do the workouts and how many calories burnt roughly ... utilize the ai capabilities a lot”). The design is `docs/superpowers/specs/2026-12-28-train-better-design.md`, with four plans in `docs/superpowers/plans/`, each of which goes live alone. **The first one is being built on the branch `claude/stoic-rubin-25qyp9`** (“yes, build it with my 3D man, start with bench and pull-up”): `2026-12-28-train-1-show.md`, 74 exercises shown by the 3D man, a page for each, rough calories; the photos go, which settles “new exercise photos” below. It is finished, the bugs a review found in it are fixed, and it went to main on 28 December 2026 because the owner asked for it. **No trainer or physio has looked at the movements yet; that is due before the Play Store.** On 29 December 2026 the steps of all 74 were held against the film (owner: “Check them and fix them one by one carefully”): 43 movements and the words of four exercises were corrected, a test keeps them together (`tests/movesay.test.ts`), and the man can be brought a little closer. It went to main that day because the owner asked for it. Not begun: `-2-ideas.md` (18 workouts by time and things, less typing, the bar drawn), `-4-ai.md` (the AI trainer, in place of the list right below), `-5-return.md` (the rest on the lock screen, medals).

**More AI for Train, in the order I would build it, after the launch:** a photo of the plan a trainer wrote, turned into a plan of the app; "Change today's workout" in one's own words (no bench free, 30 minutes only; pain means stop and see a doctor or physio); "Why am I stuck?", where the app works out every number and the AI only writes the sentence. "Build my plan" and "Scan a machine" needed more than 29 exercises; the 74 of the branch are enough. The AI never sets a weight: progression stays rule based and tested.

**Without AI, and good:** a card about keeping one's strength while losing weight.

**Parked by the owner:** the iPhone app until Android is ready for production.

**Offered, no answer yet:** a line on Train that beginners may like the 3-day plan, splitting the long Android check, comparing cheaper AI models, a rest countdown on the lock screen, plainer everyday dishes in Explore, a new app icon.

**What only the owner can do before the store** is in `docs/RELEASE_CHECKLIST.md`: the Google Play developer account, the upload key and its four GitHub secrets, 15 to 20 testers for 14 days, the two Android clients for Google sign-in, the forms with the five Health Connect kinds, Supabase Pro, Sentry's data agreement, and removing the tester code. To try on a real phone: the keyboard's mic, signing out and in, Health Connect with a watch or a scale, the rest clock after closing the app, and one "Rest over" alert with the phone locked.

## What was done on 27 December 2026

**Evening of 27 December.** The mic of the keyboard works in the app (`captureInput`), the four meals have a thing in 3D and say how they stand, protein, carbs and fat are dials of liquid like the step ring, and the big calorie ring keeps its ticks: the owner said yes to all of it. The rules were split up by topic (`docs/rules/`). An opened dish shows its picture on top, whole. All of it is on main.

**Ten faults in accounts and sync**, found by walking the journeys on two phones (27 December 2026), are fixed and on main, with the journeys in `scripts/signin-check.mjs`; the database change for full accounts (`sync_room_live`) is applied. Known and left: two phones that log water for the same day keep the number of the one that synced last, and of two edits of one food the last synced wins.

**Signing out and Health Connect** (owner, evening of 27 December 2026; on main): signing out clears the phone once the account has everything and leads to the start page; Health Connect fills in weight and workouts, with distance and calories burned, besides steps. Both need a try on a real phone: sign out and in again with the owner's own log, and connect with a watch or a scale. Not built: writing to Health Connect, and kinds no screen shows (sleep, heart rate).

**Eleven faults in logging food** (27 December 2026), found by going through it on a small phone, are fixed and on main: raw dal and rice in a home recipe, a lost first tap in the AI check, barcodes with empty or per-serving numbers, names that found nothing, first amounts nobody eats, a recipe that logged nothing, the − that ended at 1 g, the browser's Back, the second tap on a +, and totals one calorie off their lines. Known and left: after midnight “Count it as yesterday” holds for every meal, and is asked again after a reload. Jaggery has no row of its own in the tables and is logged as brown sugar.

**Train, gone through on a small phone** (27 December 2026): the faults found are fixed and on main. A weight ten times last time's is asked about, the plan editor takes only reps that can be done, an empty workout name is refused, the rest clock survives closing the app, and a past workout no longer reads like one in progress. Confirmed by the owner: the question about a weight, moving a workout keeps the one that is next (`Programme.next`, one small field in the saved plan), no advice where last time has no reps, and the first weight added to a bodyweight exercise is a best. For the owner to decide, not built: a set ticked with nothing typed counts as the top of the range, and under 10 kg the advice is 1 kg more.

**An outside review** (27 December 2026) is on main and live: five faults (a logged dish that lost what was typed, the browser's Back in a sheet, three layouts on small phones and at the largest text), the daily AI limit counted one after another, and four small changes the owner chose: no dish twice on Meals, one line about swiping a food, the weigh-in in a sheet on Progress, and what each other way to log is for. Left out: folding numbers away in the AI check (the owner wants them all seen). Not chosen yet: a line on Train about the 3-day plan for beginners.

**The owner's six points of 27 December 2026** are on main and live (`8aaefff`): no light that moves over cards, no flash of the +, no "Move, copy or save", icons in Settings, a new swipe on foods, and Micronutrients with tiles, a dial and a page for each: `docs/superpowers/specs/2026-12-27-micronutrients-design.md`. The clean-up of the same day went before them (`7a40660`).

**The muscles in 3D** (owner, 28 December 2026): the card "Muscles this week" on Train is one body in real 3D, made from the owner's own Tripo model, that turns with a finger; the trained muscles are lit, with names and sets, and a tap goes close and lists the exercises. It takes the place of the ten small pictures. The owner saw the first version on a phone and asked for more quality and clean trunks; the second one, with clean trunks and 1.5 million triangles, is the one in the app. How smoothly it turns on a phone has not been measured. How it is made: `scripts/muscles_3d/README.md`; the rules: `docs/rules/design.md`.

**A daily check** of the website and the server runs on GitHub (Daily check in the Actions tab) and writes to the owner when something is down.

**Android first, iOS waits** (owner, 27 December 2026). My plan and Groceries are gone, the protein target, the weight steps and the search are put right, and the Android check proves more: `docs/superpowers/specs/2026-12-27-what-earns-its-place.md`. What stands between the app and the store is in `docs/RELEASE_CHECKLIST.md`, nearly all of it for the owner. After that: plain everyday dishes in Explore, if the owner wants them, then the iPhone app (`docs/superpowers/specs/2026-12-27-iphone-app-design.md`).

**An iPhone's first day** (27 December 2026) is on main: a friend of the owner lost everything typed in Safari, because iOS had opened Google's link back a second time and the sign-in failed with a message nobody read. The welcome now starts with the account, a failed sign-in is tried again and says so, the website goes straight to Google, AI logging is on for everyone signed in (10 a day each, 200 for all), and a message's seconds are counted from when it can be seen. The app on the Home Screen signs in by itself, with a one-time code from Safari. All of it is live, the database too (`supabase/README.md`). Not tried on a real iPhone.

**Google sign-in and the old name.** Sign-in, backup and sync are switched on, with a line in Settings and a way in on the welcome, and the old project name is gone from everything but the data on the phone and the old web address. How it works: AGENTS.md (Sync, Accounts, the first paragraph). Not tried yet: Google’s own dialog on a real phone. Open: `docs/RELEASE_CHECKLIST.md`, section 2b (Supabase Pro, more keys at Google for the Play build, an own web address).

**Factory AI's second report and amounts in grams** are on main since 26 December 2026 (`tests/provenfaults.test.ts`, `tests/easydish.test.ts`). Of its 24 faults 20 were still there and are fixed; one was fixed already, one was about buttons that have moved, and two do not happen: `behavior: 'instant'` works in Chrome 80 to 104, and a browser keeps the order of two saves (300 of 300). In the same go every ½, ¾ and quarter serving went, at the owner's wish: amounts are whole pieces or grams. The fix for calories below zero is in `supabase/functions/ai-food/sanitize.ts`, live as version 30 of the server since the same day (version 29: `65c06a0`). The device check then found a fault of its own: a pulled row fell shut on a busy phone (10 of 48 pulls), because the finger's last moves come with its lift. Fixed for rows and sheets, 0 of 48 since.

The five ideas ("Easier every day", next section) and the private error reports, steps 1 and 2, are on main and live (`65a8a65`). Error report check passed: Sentry showed `src/app.ts` with its line, no IP address, no city and no internet provider. The old issue with an IP address is deleted, and Sentry watches the website, mails new errors and has a dashboard.

**A pack of several, corrections, label photos and the round of real meals** (`tests/aipieces.test.ts`, `evals/app.mjs`) are on main and live since 25 December 2026; the server part (`supabase/functions/ai-food`) is version 29, its files those of `65c06a0` (version 28: `fcb4003`). About 900 real meals went through the app, the server and the AI: labels with every number right 30 of 30 in the last round, corrections 30 of 30, typed meals 25 of 26, the deciding test set 19 of 22 with every hard case right. Weak and known: a photo of a mixed plate is off by about half on average, mostly too high, because no photo shows the weight. A meal photo takes 5 to 8 s and a label about 14 s, most of it the AI service itself. The AI service has no web search (`AI_WEB_SEARCH`); Open Food Facts works.

**Favourites, swiping, AI first, times** (`docs/superpowers/specs/2026-12-26-favourites-swipe-times-design.md`) are on main and live with the meal photos (`cc41a2a`): what the owner asked for on 26 December after a snack the AI could not weigh. The server part (`supabase/functions/ai-food`) is live as version 28 since 25 December 2026, 16:29 UTC, after the AI test set: 15 of 19 right, every hard case among them. The four that were off are packaged products typed without a label, which the test set does not look up online. The files of version 27 are at `d592b4e`. The AI test set has its key in GitHub again. Still open: the AI service's web search (`searches=0` in the log line `ai-food lookup`).

**Meal photos** (`docs/superpowers/specs/2026-12-25-meal-photos-design.md`) are on main and stay on the phone. Next, in this order: Google sign-in as soon as the owner has the client id (`docs/RELEASE_CHECKLIST.md`, section 2b; AI logging then asks for sign-in in place of the shared tester code), then photos in the account. All three are for Opus.

**Step 3, checks for broken numbers** (`src/datacheck.ts`), is on main too. It looks through everything once in a run and after a save only through the days written to. It changes nothing on the screen, so it needed no Android device check.

The Sentry steps after that, without helpers, and the model for each: speed (start, Today, search, logging, charts) with a switch of its own, Sonnet; Android's own crashes by reading ApplicationExitInfo in a small plugin of ours, Sonnet first; dashboard, alerts and uptime, Haiku. Session Replay stays off. Two things are the owner's to decide: whether speed gets its own switch, off by default, and whether our own small plugin is enough on Android before Sentry's kit.

## Easier every day, 25 December 2026

On the work branch, waiting for the owner's yes: Settings as a short list, the search first when logging a food, errors beside their box, varied high protein dishes, and a workout editor of lines. What and why: `docs/superpowers/specs/2026-12-25-easier-every-day-design.md`. Five more ideas are written at its end.

## The look, Stage 4, 25 December 2026

On main since 25 December (`75a6c41`): the slab of Today in every part of the app, rings for dishes and muscles, a bar for each set, the week as columns, water that rises, and a light for each part. What and why: `docs/superpowers/specs/2026-12-25-rich-look-design.md`.

The same day the owner found on a Pixel 8 Pro that "Take a photo" opened the photo picker. Since Android 11 an app has to name the camera under `<queries>`; it does now, `scripts/check-permissions.mjs` fails a build without it, and the device check taps such a box and looks for the camera. It reaches a phone with the next APK, not through the website.

## Progress, Stage 3, 25 December 2026

Built on the work branch: Progress in four parts, charts up to a year, what the log says about the days of the week and the meals, one thing for the week, and body measurements. What and why: `docs/superpowers/specs/2026-12-25-progress-design.md`. On main since 25 December (`27b4370`). A second reader found ten faults in it and in Stage 4; all are fixed with a test each, on main since the same day (`7f82fae`).

## Meals, Stage 2, 25 December 2026

Stage 1 (the calmer Today) went to main on 25 December (`691f2c0`). Stage 2 is built on the work branch on top of it, in commits of its own: Meals is Explore, My plan and Saved, with a + on every dish, "Fits today", servings, kinds of dish and foods to leave out. What it does and why: `docs/superpowers/specs/2026-12-25-meals-design.md`; what to keep in mind when changing it: the Meals bullets in `AGENTS.md`.

Stage 2 went to main on 25 December (`27865c8`). What was planned as Stage 3 is part of it.

Pictures of food (26 December 2026): 229 are in, all 132 dishes of Meals and 97 everyday foods, made with AI as the owner asked. Millets are in the food list since the same day: jowar, bajra and ragi as flour (IFCT 2017) and roti, and ragi porridge with milk or with water. So are lauki sabzi, jeera aloo and makhana. The pictures also stand in the log sheet's search and beside the calories of an opened food. A food logged without a photo shows the one that fits on Today and in the food log (`src/foodpic.ts`). More everyday foods can be added at any time (`docs/DISH_IMAGES.md`).

## Today B+, Stage 1, 24 December 2026

The owner approved a calmer Today and a new Meals, built in four stages: Today, then Meals (Explore, My Plan, Saved), then three optional features (what fits my day, foods to leave out, serving size before logging), then a visual pass. Stage 1 is built, checked and approved. What changed and why: `docs/superpowers/specs/2026-12-24-today-bplus-design.md`. It also settles the Diets note below: Meals stays, and browsing is its Explore section.

## The new typeface, and what the owner decided, 24 December 2026

The owner found the words of the app "thin", "dull and hard to read" and too small, and liked only the big numbers. So the big numbers stay as they were, and every word is now set in Google Sans Flex, one to two pixels larger, a step stronger, with brighter greys (`docs/superpowers/specs/2026-12-23-typography-design.md`, its first section). Nothing else of the look changed: no layout, no colour of a card or a button, no drawing.

A quieter look, a new "Check your meal" with a glass that fills, and other layouts for Today, Meals and a workout were built or drawn on the same days. The owner looked at two versions of each layout and wants none of them: "I just liked the current dashboard ... Don't touch anything else." They are kept in the history of the work branch (commit cdf34c1) and are not part of the app. Do not bring any of it back without asking, one piece at a time.

Decided that day for later: the food suggestions and the Meals section go completely, and a **Diets** section takes their place, where people browse diets and choose the meals they want. That became Explore on the Meals tab (Stage 2 above).

## An outside review, 23 December 2026

The owner had the code read by another AI tool (Factory AI) and gave its 33 points over. Each was checked against the code before anything was changed: nearly all were true, some smaller or larger than written. Every fix got a test that failed first, and the rules that came of it are in `AGENTS.md`. What changed for the person using the app:

- **Logging.** After a search the amount box of a food was scrolled out of sight; now every screen of the log sheet opens at its top. What is changed on a food while its label is being read stays.
- **Nothing lost.** Two windows of the website no longer write over each other. The person's own targets, a half-written recipe and the tester code go only after a second tap, and "Open again" on a message asks before it closes something that is not saved. Steps typed by hand stay when the phone's own count comes in. A workout finished the next morning keeps its own day. A new start weight in Settings no longer writes over an older weigh-in.
- **Numbers.** Protein, carbs and fat that weigh more than the food, more than 10 litres of water a day and a daily target far out of reach are refused with words. "Eat less" takes as many weigh-ins as "eat more".
- **Forms.** Every form answers in the app's own words, with the cursor in the box that is meant. 21 forms and the welcome had left that to the browser.
- **Vibration.** Every choice gives the same light tap, everything saved the same answer, and looking around gives none.
- **Large text.** "Hamstrings", the calorie card and the exercises of the next workout are whole at up to twice the size.
- **Sync, before Google sign-in goes live.** Old days that leave a signed-out phone are not taken for deletions, an older target cannot go up over a newer one, a deletion reaches a phone that is changing the same food, and signing out names what is too large for the account.
- **Cleaner.** The website keeps the files of its last two releases on the phone instead of all of them, and styles nothing used are gone.

Not taken over, because it was there already: a limit for the numbers of an AI reply, and half of what was said about large text. All 63 screens and sheets were measured for cut and broken words at 320 and 360 px, at 100% to 200% text, light and dark. What changed was also walked through in Chrome 80, 84 and 104 and in Safari's engine as of iOS 15, 17 and 26.

## Typography, 23 December 2026

The owner asked to improve "fonts and typography wherever it feels bad", with ideas from the Framer community and elsewhere, "that makes the app look ultra premium", and likes the design otherwise. Every screen was photographed first and the faults listed. The main one: everything important stood in one stretched, extra bold cut, so nothing led. Now the type is Red Hat Display and Red Hat Text, and size does the work instead of weight: one large, light number per card, quiet titles, small print drawn for small print. The reasons, the other typefaces that were tried and the rules are in `docs/superpowers/specs/2026-12-23-typography-design.md`; `tests/type.test.ts` holds them.

Looked at on 68 screens at 320, 360 and 412 px, on a tablet and held sideways, at 100% to 200% text, light and dark, in Chrome 80 to today's and in Safari's engine as of iOS 15, 17 and 26: no broken words, no cut text. Found on the way: on iOS 15 the page was wider than the phone behind an open sheet, and the grocery editor cut "Whole wheat atta" on a tablet.

The owner chose Red Hat from three typefaces drawn on the same screen (Red Hat, Geist, Wix Madefor). The pictures of the README and of the store listing were taken again in it the same day.

## Four changes after a day of real use, 23 December 2026

The owner logged a day of food with the AI and sent three screenshots. What was asked for, and what the app does now:

- **"They are not accurate from the product description I told."** A packaged pizza, described by its name, was estimated as 350 g and 800 calories; as a margherita the real one weighs 410 g and has about 849. Both look-ups on the web had found no page, and nothing on the screen said so. Now the numbers a person gives with a food are used exactly, a product is looked for in Open Food Facts first, which is free, then on the web, the check screen asks "Which one was it?" where a name fits several products, and it says "Not found online, so these numbers are a guess" when there was nothing. The function's log says what each search did.
- **"A subtle animation and color change to red when the calories are crossed over the limit."** The calorie card on Today turns red over the target, with a second lap on the ring for how far over, and the moment it happens is played once, in 0.9 seconds. Ideas came from components of the Framer community (ticks that light up one after another, digits that run up, a thin bright edge); no code was copied.
- **"It should also show all the nutrition right away on that screen instead of tapping button."** On "Check your meal" a food stands open: its name, its amount and every number of a label, each in a box that can be changed. Of several foods, one tap opens each.
- **"So it has one name as a whole."** A meal of several foods that was read together is one line with one name in the food log, on Today and in the lists of the Macros and Nutrients sheets. A tap opens its foods with their weights and calories. Edit meal changes its name and the amount of everything in it, copies, moves or deletes it. Meals from before get a title made of their two biggest foods, until the person gives them a name.

Looked at from 320 px to a tablet, at 100% to 200% text, light and dark, in Chrome 80 to today's and in Safari's engine as of iOS 15, 17 and 26. Found on the way: in iOS 15 the name of a food ran into its calories when a list was drawn a second time (`tests/iphone.test.ts`).

Not tried yet: the search in Open Food Facts against the real service. It was built from its published rules and tested with stand-ins, because the machine it was built on may not reach it. The next packaged food writes `ai-food product ms=… 200 of=… fit=…` into the function's log: `of` is how many products came, `fit` how many were believed.

## Bug hunt, 22 December 2026

The owner asked to find all the bugs and fix them one by one. The code was read area by area, and the app was driven with planned and random taps in a browser, at several text sizes, in light and dark mode and in browser versions back to Chrome 75. Each bug was reproduced first, then got a failing test and a fix. More than 150 were found and fixed: saving, damaged backups, sync, food numbers, AI logging, training, imports, reminders, groceries, the check-in, offline use, old phones, and screens narrower or wider than usual. The commits after `23128e5` say what each one was, and the rules that came out of it are in `AGENTS.md`.

## Design and wording pass, 22 December 2026

The owner asked to check the whole app against a set of design, accessibility and writing skills, "with more emphasis on user interface, premium feel and accessibility, and no AI slop, jargon or generic typography", keeping the design they like. Every screen and sheet was looked at in pictures, light and dark, at 320, 360 and 448 px. What came out of it:

- Type: one family instead of a second, code-like font; no capitals, no numbered labels ("01 / CALORIES"); one look for every heading. The typeface itself was changed the day after (see "Typography, 23 December 2026").
- Shapes: one scale of corners (there were 36), one material for every box, one feel of a press.
- Words: about 200 lines rewritten in everyday words; food names as people say them (`src/names.ts`); no gym jargon; one word for one action. `tests/words.test.ts` guards the rules.
- Layout: the food log, Edit food, Nutrients, Progress, an open workout, Meals, Groceries and the welcome.
- Accessibility: 48 px to tap everywhere, contrast on the page's own grey, spoken names for everything on every card, large text and 320 px screens.
- A second look by a designer who had never seen the app (`tests/secondlook.test.ts`): buttons with an edge, circles that are empty until ticked, the next meal offered once with the plan's dish in its card, a back pill in Settings, one look for every Delete, one way to write what a food gives, exercise pictures that show the working moment.
- The veg mark on 2,203 more foods, told from the name, and never on a guess (`src/vegmark.ts`).
- Amounts people use (`src/portions.ts`): no ounces, no table codes. A third of the US foods offered "3 oz" first, 120 drinks one fluid ounce (so one tap logged 11 calories of juice), chia seeds a cup (816 calories), and 245 Indian dishes had no amount, so one tap logged 100 g of pickle. Several of a thing are counted as people count them: "8 cubes", "2 glasses (500 ml)".
- Food search looked at with about 390 everyday words: the food itself comes first, and "whisky", "momos", "chana masala" or "strawberry" no longer find nothing or the wrong thing.
- What the keyboard is on is never hidden behind the tab bar, the rest bar or a sheet's button (`tests/barclear.test.ts`).
- Phones whose browser part is from 2020 (Chrome 80 to 82): the weight chart was empty, the bars of a nutrient were missing, "Log to today" stood letter under letter, and the parts of the calorie card and of every food row stood one under the other. Up to Chrome 104 the last digit of the calories left was cut on a narrow phone at large text. No error said so (`tests/oldphones.test.ts`, the `@supports not selector(a)` block in `src/styles.css`, `public/old.js`).
- The Android check now reads the sheets and an open workout at large text for words broken in two, as it did for the tabs. "automatically" on the steps card had broken in two, and only the Android app shows that card.
- Caused in this pass and fixed in it: "Home workouts" in the welcome answered "Something went wrong" (`tests/selectors.test.ts`), and Android's back closed the app from Settings, which only the Android check could see (`tests/backbutton.test.ts`).
- The README, its banner and the store pictures show the app as it looks now.
- Found on the way and fixed: two wrong rows in the Indian food data (boiled egg, pasta), a set of 99,999 reps, rows that touched each other on old phones, a tap on + before the data was read, and ESLint errors the bug hunt had left in two tests.

The rules are in `AGENTS.md` ("Look", "Accessibility", "User-facing copy"). The whole report, with every text that was rewritten, is `.unslop-anything/visits/2026-12-22-1530-whole-app.md`.

Not checked on a real phone: TalkBack, how smoothly it draws, the widget's new lines, the rest alert with the phone locked. The AI was not tried with real photos, because every answer is paid for.

## The website on an iPhone, 22 December 2026

The owner asked why AI logging cannot be seen on the website, to use the app on an iPhone from the Home Screen. It is there, and hidden until the tester code is typed in on that device, as on Android: every AI answer is paid for, and the website is open to everyone. The website was then driven in Safari's own engine for the first time, in versions close to iOS 15, 17 and 26, from the welcome to a meal logged by text and by photo (with a stand-in for the AI, so nothing was paid for). What was wrong, and is fixed (`tests/iphone.test.ts`):

- On iOS 16.3 and older the app did not start at all and said "This browser is too old". Three search patterns, new since the food search was improved the same day, are unreadable there.
- Saving a backup from the Home Screen would have opened the file over the app with no way back. It goes to the share sheet now, with "Save to Files" in it.
- What is logged in Safari does not go along to the Home Screen, and nothing said so. The welcome says to add the app first, Settings says how to move, and a backup can be restored on the welcome.
- Reminders, Vibration and "Scan barcode" were offered, and none of them worked in Safari. Scanning does since 23 December, with a reader the app brings along (`src/scan.ts`).
- No button moved under the finger.
- On iOS 17 the calorie card kept its light colours when the phone turned dark, with text nobody could read, and the title stood apart from its date. On iOS 15 what a food gives ran out of its card.

Not checked on a real iPhone; the list is in `docs/RELEASE_CHECKLIST.md`, section 6. Open: opening AI logging to everyone on the website needs sign-in first, so that each person's logs can be counted, and iPhone users cannot pay through Google Play, so the paid tier needs its own way to pay there.

## Two old reviews checked again, 22 December 2026

The owner sent two reviews of the app by other AIs, from the weeks before, and asked whether they still count. Of more than 50 points nothing serious was left. Ten small ones were still true and are fixed:

- The cost on the Groceries card and in the list that is sent says how many prices it comes from.
- The chart of a nutrient says that today is not in its average yet.
- A message stands clear of the rest bar (2 px before). Found with it: at the largest text, or with a rest of 10 minutes on a small screen, "Skip" had gone to a row of its own and the bar stood under the message.
- A tap on the weight on Today opens it, as on the steps and the water.
- A meal added with AI can be undone, and comes back to the check screen as it was.
- One rule for vibration: logged or saved, chosen, deleted (`tests/buzzes.test.ts`).
- The tick of a goal that was reached stands after its words.
- "Per 100 g" and "Per serving" are read out with what they are for.
- The editor of a grocery item has Cancel, and its message says "Removed from the list", as its button does.
- One lowest and one highest weight in every box, 30 and 300 kg.

Found while checking them: a long line of the vitamins list ran out of its card at 150% text, and two buttons had lost the space between their words in Chrome 80.

The owner had also forgotten the tester code. Nobody but Supabase has it, and Supabase shows it to nobody, so the way out is a new one (12 characters or more, the secret `AI_TESTER_CODE`). A phone with the old code is asked for the new one on the screen that refuses it, and the meal goes on; before, its only button sent the old code again.

## Waiting on the owner

- What Google sign-in still needs before the store: `docs/RELEASE_CHECKLIST.md`, section 2b.
- Name the AI service in the privacy policy. AI logging left DeepSeek on 23 December 2026 for the service whose key and address the owner saved in Supabase as `ELEVENVOICE_API_KEY_FOR_GPT` and `ELEVENVOICE_BASE_URL`. The policy says "an outside AI service" until the owner says who runs it and in which country.
- The AI test set has not run with the new service. It needs the same two secrets in GitHub, and skips itself until then.
- Packaged foods are looked up online after the estimate shows (AGENTS.md, AI logging): in Open Food Facts first, which costs nothing, then with the AI service's own web search. Whether that one works is still not known: the service answered the two look-ups it has had (23 December) with "not found". Since then the log says how often it searched: `ai-food lookup … searches=0`, `400` or `404` means that the service offers no web search. At OpenAI’s price a search is 1 US cent plus what it reads, many times what a meal costs: count that in with the ₹30 tier.
- Before many people use AI logging: Open Food Facts allows about 10 searches a minute from one address, and all of the app's come from the server's. Past that it refuses, and the app falls back to the web search, which costs money. `ai-food product … 429` in the function's log says that it happens; the way out is a copy of its data on our own server (read its licence first, the Open Database Licence).

## Done

Steps 1 to 5 of the owner's order are merged into `main`:

1. Security hardening (#91): Content-Security-Policy, privacy policy, `SECURITY.md`.
2. Launch blockers: **deferred by the owner** until everything else is finished (Google sign-in, app name and app id, Play release).
3. India must-haves: barcode scan (already worked), water tracker (#92).
4. Retention: steps and water on Trends (#93), goal date on Today (#94), days logged this week instead of a streak (#95), home screen widget (#96).
5. Training depth: rest alert with the phone locked (#97), plate maths (#98), warm-up sets (#99), reps left in the tank (#100), supersets (#101), sets per muscle this week (#102), import from Strong, Hevy and MyFitnessPal (#103), next-time advice that uses reps left (#104).

Each feature is described under "Built" in `AGENTS.md`.

Then the polish list ("Next, in this order" below), items 2 to 7: motion under 300 ms (#106), exercise figures and empty-state drawings (#107), accessibility audit (#108), speed on a cheap phone (#109), backups from older versions (#110) and the full design check (#111). Item 1, the real-phone checks, is with the owner.

Since then: estimated vitamins and minerals for foods from labels, product pages and the AI (#112); test builds that update themselves on the phone through Obtainium (#113, #114); screenshots of the current app and a script to retake them (#121).

Then the Warm Paper restyle the owner asked for on 9 December, from one Juice design of Today: the design system across the app (#122), Today in the Juice page's layout (#123), every other screen in the same system (#124), the last glass parts flattened (#125) and one Log it per plan meal on Today (#126). Spec: `docs/superpowers/specs/2026-12-09-warm-paper-theme-design.md`. Screenshots in `docs/screenshots/` (everyday foods, for the README) and `docs/screenshots/india/` (Indian food, for the store) show the new look.

Then the repo's front page: the README rewritten with a banner, the screens, common foods from around the world and a contributing guide (#129), stale docs fixed (#130), the meal plan subtitle only saying "scaled" when the plan is (#131), and the privacy policy naming the page the Android app plays videos through (#132). The banner and social preview are made by `scripts/readme-art.mjs`; retake them with the screenshots.

Then what a new iPhone showed that the owner's phone did not (23 December 2026): nothing logged, Home workouts chosen, light mode. The three bars of the calorie card from the first day, a technique video and the large picture for the seven home exercises, no hard line under the clock, a finer grain, the tab bar nearer to the edge, and gym photos no longer stretched.

**The exercise photos are settled** (28 December 2026): the 22 old ones are gone from the branch `claude/stoic-rubin-25qyp9`, and the 3D man shows all 74 exercises. Until that branch is on main the old photos are still in the live app.

## Next, in this order

Do one item per pull request.

1. **Real-phone checks the emulator can't do.** The owner installs the latest debug APK (artifact `cals-and-reps-debug-apk` from the "Build installable test app" run on `main`). Check: the home screen widget updates after logging food and water, and switches to an empty day after midnight; the rest alert shows with the phone locked; importing a real Strong, Hevy or MyFitnessPal export works. Fix whatever they report.
2. **Animation and transition polish.** Done (see Motion in `AGENTS.md`). The theme is now Warm Paper (`docs/superpowers/specs/2026-12-09-warm-paper-theme-design.md`); motion lives in `src/motion.ts`. Cover tab changes, sheets opening and closing, ticking a set, logging food, the rings and bars filling, and the toasts. Respect reduced motion. Keep everything under 300 ms and never block a tap.
3. **Images.** Done (see Pictures in `AGENTS.md`). Simple empty-state illustrations (no food yet, no workouts yet, no weigh-ins yet). Draw them as original SVG in the app's style, with no stock or copyrighted art.
4. **Accessibility audit.** Done (see Accessibility in `AGENTS.md`; `scripts/axe.mjs`). Labels on every button, contrast in light and dark mode, screen reader order, and focus after a sheet closes. There are helper scripts from earlier sessions (`axe.mjs`); recreate them if they are missing.
5. **Speed on a cheap phone.** Done (see Speed in `AGENTS.md`). Check startup time, the food database load and long lists. Lazy-load anything that isn't needed on the first screen.
6. **Backups from older versions.** Done (`tests/backups.test.ts`). Make sure backups and sync records from earlier app versions still load (`migrate()` in `src/state.ts`), with a test for each `State` field added since November.
7. **Full design check.** Done (`tests/design.test.ts`). Go screen by screen at 360 and 393 px, in light and dark mode, and at 130% and 150% text. Fix anything that overflows, wraps badly or looks inconsistent.

The app name is decided: Cals and Reps, "Daily AI calories and workouts tracker" (`src/brand.ts`). The app id is decided and changed: `com.calsandreps.app` (10 December). The name of the paid AI tier is not decided; the owner is still thinking about it, so don't name it anywhere new and don't redeploy the `ai-food` Edge Function for its message until they have. The owner chose Google sign-in on 13 December, to be built once the app works fully and the UI and UX are finished. Then build sign-in and sync and prepare the Play release (`docs/RELEASE_CHECKLIST.md`).

## Owner items (not for an agent)

- The release signing key and the four GitHub secrets (`docs/ANDROID.md`).
- The Indian Nutrient Databank: credit in the app (there), a letter to its makers as a courtesy. Its paper is CC BY 4.0 (27 December 2026).
- A real meal photo with known amounts for the AI test set (`evals/cases.ts`).
- GitHub settings an agent can't change: the repo description and topics, the social preview image (`docs/readme/social-preview.jpg`, under Settings, General), and private vulnerability reporting (Settings, Security), which `SECURITY.md` asks people to use.

## Standing rules from the owner

- English only. No Hindi or other languages.
- Never use em dashes, in the app's copy or in messages to the owner.
- Never paste or commit API keys, passwords, `.env`, keystores or `android/local.properties`. AI keys live only in Supabase Edge Function secrets, and the AI test key only in GitHub Actions secrets.
- Never set `server.hostname` or `server.url` in `capacitor.config.ts`. Never change `appId` (`com.calsandreps.app`).
- Never add another health permission without the owner.
- Learn from GPL or AGPL apps (openGym, OpenNutriTracker); never copy their code.
- Tell the owner before any big decision. He is usually on his phone, so keep messages short and put the answer first.

## How to work

- Branch from `main` (`feature/<name>`), write the test first, then run `npx tsc --noEmit`, `npm run lint`, `npx vitest run` and `npm run build`.
- For any screen change, walk the real flow at phone width with Playwright (360 or 393 px; light and dark; 150% text) and look at the screenshots before opening the PR.
- Open the PR. Merge (squash) only when `test-and-build` and `Build installable test app` are green, plus `ai-test-set` when it runs (it runs for AI file changes).
- Run the Android device check (Actions, "Android device check", on `main`) once after a batch of screen changes, not for every PR. An emulator that dies part-way ("THE EMULATOR WENT AWAY", or "System UI isn't responding" in the screenshots) is the test machine, not the app: re-run the job once, then move on.
- Send the owner the debug APK from the latest `main` build when a batch is done.
- Commit messages end with a `Co-Authored-By` line for the model that wrote them.
