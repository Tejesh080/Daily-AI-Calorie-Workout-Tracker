# Where the build stands and what comes next

Read this first in a new session, then `AGENTS.md`. Updated 24 December 2026, after the new meal check and the larger type. Where each part of the plan stands is in the "Status" section at the top of `docs/PLAN.md`.

**The current plan is `docs/PLAN.md`**: the audit fixes still to do (Part A), the text cleanup (Part B), the look of the app (Part C), and the owner's decisions. The owner chose to build it in that order, one item per pull request, at most two at once. On 13 December the owner accepted every pick in section 8, and Parts C and most of D were built (#208 to #224); what is left and what waits on the owner is in the Status section. The sections below are the history up to 9 December.

## A meal check that reads at a glance, and larger type, 24 December 2026

The owner sent three screenshots of the live app: the section for AI logging "looks bland ... makes the app feel its poor", the fonts are "thin ... and very small too", the chart is "not understandable for me", and "the whole app should feel its smooth and liquidy". What changed:

- **The meal check.** The name of the meal is the title. Under it stands a glass: the liquid is what has been eaten today with this meal, the line is the target, and past the line it turns red. Then protein, carbs, fat and four more numbers, one line for each food, one field to tell the AI what is wrong, and "Add to dinner". About half of the words went.
- **While it reads,** the glass stands there already, and two thin threads of light run round the rim of the phone in the colours of the app, lime and warm orange. The idea of a softer light at the edge is that of the newest iOS; the drawing and the colours are our own.
- **Type.** Google Sans Flex with round ends for every word, stronger and 1 to 2 px larger everywhere, growing with the width of the phone. The big figures stay as they were, because the owner likes them (`docs/superpowers/specs/2026-12-23-typography-design.md`).
- **Movement.** What is chosen slides over from the old choice, buttons spring back, a sheet that grows rises from where it stood, the liquid pours in and comes to rest.
- **Edit food and the food sheet** have the same amount control and the same tiles for the eight numbers, all in view.
- **Screens that agree.** Meals offered for dinner respect the limits for saturated fat and sodium, Train has a quiet Start button on a rest day, as Today says it is one, and several lines got shorter.

Looked at from 320 px on, at 100% to 200% text, light and dark, in Chrome 80, 84, 104 and today's and in Safari's engine as of iOS 15, 17 and 26. Found on the way: a grey band over the Add button and faint lines over the liquid on iPhones, and "Saturated" broken in two in its tile.

**Waiting for the owner:** two versions each of the open workout, Today and Meals, drawn on the real app. Once one of each is chosen they are built, and the pictures of the README and of the store listing are taken again.

## A quieter instrument, 23 December 2026

The owner passed on three design reviews (by Kimi, ChatGPT and Gemini) and asked for a plan made of them, to be worked through step by step. The plan is `docs/superpowers/plans/2026-12-23-quieter-instrument.md`: it says what was taken from each and what was left out, and why. All three said the same: the app had its own face already, but rainbow, lime, haze and glass were laid over it. What changed for the person using the app:

- **Colour.** In dark mode the main button and the chosen day are cream, like the calorie card. Lime is left for the +, for progress and for what is reached. Workout days, ticked sets and things bought are rings with a tick. Buttons have no gloss, the page has half the colour behind it, and the glass bends only at its rim.
- **Today.** The ring reads like a dial: long ticks at the quarters and a marker where the day stands. Weight, steps and water are three rows of one card, and the weight line shows the goal once it is near. The four meals have small line drawings.
- **The + menu.** One thing leads, the food search or "What did you eat?", with the barcode beside it. The rest is a list that says what the day has already.
- **A workout.** The plates for the next set are drawn on the bar, with "20 + 1.25 kg on each side of the 20 kg bar" beside it. The exercise to do now stands out by its tone and the word Now, the next set by its ring, and the rest bar is as low as its buttons.
- **Progress.** The weight is the one large number, and how far back a chart looks is three quiet words beside its title.
- **While the AI reads** one green line goes over the photo or the words, in place of a glow of six colours.
- **The first screen** shows a roti, dal and a glass of chai over "your dal, roti and chai", not an empty plate with a fork.

Left out on purpose: a coloured stripe down the current exercise, pages that slide sideways, the page shrinking behind a sheet, a background that changes with the time of day, and steps like "Checking amounts" that the app cannot know. Looked at from 320 px to a tablet and held sideways, at 100% to 200% text, light and dark, in Chrome 80, 84, 88, 104 and today's and in Safari's engine as of iOS 15, 17 and 26. Found on the way and put right: on iOS 15 a button cut off the line under its own word, a date broke before its year, the AI's waiting screen could open scrolled past its words, and at twice the text "workouts" stuck out of its card.

At the end two readers who had not seen any of it looked once more, one at the code, one only at the pictures. From the first came: on a 360 px phone the words "1 week, 1 month, 3 months" no longer come between "Daily average, protein" and its number; in Chrome 80 to 83 the arrows of weight, steps and water keep their place at large text; a day whose steps were only ticked says the same in the + menu as on Today. From the second came: numbers that lay on their side on the plates are words now; the two rows of the + menu are parted at one place; the date under "Today" stays on one line on a 412 px phone on Wednesdays too; "3,000" beside a chart no longer hangs out of its card; a dark photo under the light tab bar no longer looks like a second chosen tab; "At the limit: saturated fat" at 25 of 25 g, not "Close to the limit". The pictures of the README and of the store listing are of the new look.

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

- Before Google sign-in goes live: `docs/RELEASE_CHECKLIST.md`, section 2b. Built on 23 December 2026 and waiting for it: room for one account (50,000 records, 25 MB), the web page for deleting an account, the policy with accounts, the data safety answers and the sheet that asks before Google opens. Three migrations wait to be applied.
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

**Before Google Play: new exercise photos.** The 22 photos in `public/demos/` have to be replaced, because where they first came from cannot be shown, and the 7 home exercises (`HOME_EX`) have none. The owner decided on pictures made by an AI image model, start and end of each movement, one style for all 29, and will make the key; it goes in through the secure form, never into the repo or the chat. First a trial of push-up and squat for the owner to see, then the rest, each checked for right form. Never give the old photos to the model. A photo is `public/demos/<key>.jpg`, 960 by 320, two moments beside each other, with its entry in `FACE` (`src/illustrations.ts`); `player()` and `exThumb()` ask `k in EX` whether there is one, so that test has to change with the first home photo.

## Next, in this order

Do one item per pull request.

1. **Real-phone checks the emulator can't do.** The owner installs the latest debug APK (artifact `cals-and-reps-debug-apk` from the "Build installable test app" run on `main`). Check: the home screen widget updates after logging food and water, and switches to an empty day after midnight; the rest alert shows with the phone locked; importing a real Strong, Hevy or MyFitnessPal export works. Fix whatever they report.
2. **Animation and transition polish.** Done (see Motion in `AGENTS.md`). The theme is now Warm Paper (`docs/superpowers/specs/2026-12-09-warm-paper-theme-design.md`); motion lives in `src/motion.ts`. Cover tab changes, sheets opening and closing, ticking a set, logging food, the rings and bars filling, and the toasts. Respect reduced motion. Keep everything under 300 ms and never block a tap.
3. **Images.** Done (see Pictures in `AGENTS.md`). Exercise visuals for exercises without a demo photo (`public/demos/`), and simple empty-state illustrations (no food yet, no workouts yet, no weigh-ins yet). Draw them as original SVG in the app's style, with no stock or copyrighted art.
4. **Accessibility audit.** Done (see Accessibility in `AGENTS.md`; `scripts/axe.mjs`). Labels on every button, contrast in light and dark mode, screen reader order, and focus after a sheet closes. There are helper scripts from earlier sessions (`axe.mjs`); recreate them if they are missing.
5. **Speed on a cheap phone.** Done (see Speed in `AGENTS.md`). Check startup time, the food database load and long lists. Lazy-load anything that isn't needed on the first screen.
6. **Backups from older versions.** Done (`tests/backups.test.ts`). Make sure backups and sync records from earlier app versions still load (`migrate()` in `src/state.ts`), with a test for each `State` field added since November.
7. **Full design check.** Done (`tests/design.test.ts`). Go screen by screen at 360 and 393 px, in light and dark mode, and at 130% and 150% text. Fix anything that overflows, wraps badly or looks inconsistent.

The app name is decided: Cals and Reps, "Daily AI calories and workouts tracker" (`src/brand.ts`). The app id is decided and changed: `com.calsandreps.app` (10 December). The name of the paid AI tier is not decided; the owner is still thinking about it, so don't name it anywhere new and don't redeploy the `ai-food` Edge Function for its message until they have. The owner chose Google sign-in on 13 December, to be built once the app works fully and the UI and UX are finished. Then build sign-in and sync and prepare the Play release (`docs/RELEASE_CHECKLIST.md`).

## Owner items (not for an agent)

- The release signing key and the four GitHub secrets (`docs/ANDROID.md`).
- `SENTRY_AUTH_TOKEN` in Vercel and GitHub, for readable crash reports.
- Written permission to use the Indian Nutrient Databank data before a public launch.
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
