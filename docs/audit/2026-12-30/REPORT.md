# Cals and Reps audit, 30 December 2026

Audited: `main` at `6d04eae` and every unmerged branch. All file and line references are to `6d04eae` unless a branch is named. No application code was changed. Weak spots in the live server are not listed here: `AGENTS.md` asks that they go to the owner in chat.

Finding classes: **VD** verified defect, **PD** probable defect, **PR** potential risk, **IO** improvement. "Verified" means reproduced, measured or checked by a script. Read-only findings say so.

## 1. Executive assessment

The app is in good shape for its size: strict TypeScript, no framework, careful escaping, 4,653 tests that pass, a clean lint and build, and polished screens. The main risk is losing data when one person uses two devices. Since 28 December everyone signs in, so everyone who uses a phone and the website is exposed to it.

| Area | Score /10 | Basis |
|---|---|---|
| Code quality | 8 | Lint clean, tests pass, consistent patterns. Large files (`views/train.ts` 1,635 lines, `views/settings.ts` 1,198) |
| Architecture | 7 | Clear layers. Settings sync as one record, and every save rewrites the whole state |
| Security | 7 | No secrets in history, CSP, database writes go through functions, output escaped |
| Reliability | 6 | Two reproduced ways to lose data across devices |
| Performance | 8 | Cold start 299 to 607 ms at 4x CPU throttle. Save cost grows with history |
| Nutrition accuracy | 6 | Good sources and Indian targets. Sodium is understated and some dish densities are wrong |
| Training functionality | 7 | Sets, records, estimated max, reps left, plates, rest timer, own programmes, import. No warm-up sets or deload. Home plan has no pulling |
| UI/UX | 8 | Consistent and clear. Some small targets and stacked floating bars |
| Accessibility | 7 | Automated check clean; no overflow at emulated 200% text. Some targets under 48 px. No screen reader run |
| AI integration | Not assessed | Code reviewed (check before save, daily limits, escaped output). Model accuracy was not run |
| Offline experience | 8 | Logging works offline after sign-in. The first start needs Google (owner decision) |
| Maintainability | 7 | Strong tests and written rules. Large view files |
| Production readiness | 6 | Fix SY-05, SY-06 and NUT-04 first. Real phone checks and Play setup are still open (`docs/NEXT.md`) |

**Do these first:** (1) SY-06, (2) SY-05, (3) NUT-04, (4) NUT-05, (5) TRN-01, then merge the ready branches in the order in section 10.

**Fixed after the audit, the same day:** SY-01, SY-02, SY-03, SY-05 and SY-06, with more losses of the same kind (water, steps, shopping items, plan days and measurements changed on two phones; settings on a first sign-in; a first download that broke off). Tests: `tests/twophones.test.ts`, `tests/account.test.ts`, `tests/storage.test.ts`. The findings below are written as they were found. Still true: a phone on an earlier version of the app can write its older copy over newer settings until it is updated.

## OPUS REVIEW REQUIRED

Nothing was switched or launched. These need deeper design reasoning:

1. **SY-05 and the settings merge.** The fix must hold while old and new app versions sync together. `records.ts:101` already strips `notes` from incoming settings; doing the same for saved workouts would drop workouts made on an old version unless they are merged in. Needs a migration and mixed-version design.
2. **SY-01, SY-02, SY-03 together.** Removing, setting aside and pruning local data all decide by record key, around offline gaps, account switching and the app being killed. Worth one pass over `sync/account.ts`, `sync/records.ts` and `logic.ts prune()`.
3. **PERF-01 storage redesign** (only when it is planned). Per-record storage touches saving, migration, the localStorage fallback and sync capture at once.

Server items reported in chat are candidates too.

## 2. Defect register

### High

**SY-05 · VD · Sync: saved workouts and left-out foods** (effort M, confidence high)
- Where: `src/sync/records.ts:50-51` and `:96-103`; `src/sync/engine.ts:118-129`; `src/sync/runner.ts:95-98`; `src/state.ts:82` (`mine`, `out` are inside `prefs`).
- Evidence: all settings, including "My workouts" (up to 40) and left-out foods, are one record, and the last writer wins. Reproduced with the fake server: phone A saves a workout; phone B, not yet up to date, changes only the water goal; after both sync the workout and the left-out foods are gone from both (`repro/sy05-settings-overwrite.test.ts.txt`). The same kind of test with exercise notes (own records) keeps both.
- Impact: silent loss with no undo. Foods someone left out come back into dishes.
- Fix: one record per saved workout and per left-out food, or a three-way merge of settings against the last synced copy.
- Verify: add the two-device case to `tests/sync.test.ts`, run it, then `SYNC_RUNS=10000` as `docs/rules/accounts.md` asks.

**SY-06 · VD · Sync: two devices give a workout the same id** (effort S, confidence high)
- Where: `src/views/train.ts:1111-1114` (`${date}-${day}`); `src/setline.ts:102` (`${date}-line`); `src/sync/records.ts:66` (sessions keyed by id).
- Evidence: reproduced. Phone A types "bench 40 3x8", phone B, not yet up to date, types "squat 60 3x5" the same day. Both become `<date>-line`. After sync both phones have only the squats (`repro/sy06-same-workout-id.test.ts.txt`).
- Impact: a finished workout is lost for good. It does not need offline use.
- Fix: add a random part to new workout ids (activities already do, `src/logic.ts:331`) and find the day's typed workout by a field, not by its id. Only `setline.ts:102` depends on the id's shape.
- Verify: the two-device test keeps both workouts.

**NUT-04 · VD (accuracy) · Sodium leaves out added salt** (effort S for the note, M for the data, confidence high)
- Where: `src/data/plan.json` (16 foods marked "salt to taste", 15 under 60 mg per 100 g); `src/foods.ts:305-333` ("without salt" entries); `scripts/build_foods.py` recipes (11 of 37 list salt); `src/views/micro.ts:130-139`; `src/views/today.ts:229-236`; `scripts/build_plan.py:398` and `scripts/solve_plan.py` (the 2,000 mg rule checks unsalted values).
- Evidence: script over the app's own dishes at 2,000 kcal: days average 1,032 mg (veg) and 570 mg (Jain).
- Impact: Today can say "nothing too high" and the sodium limit looks met, while cooking salt, a large share of sodium at home, is not counted. No screen says so.
- Fix: add a usual salt amount to savoury dishes and recipes, or show sodium as "at least" with the line "Salt you add in cooking is not counted."
- Verify: a data test that every savoury home dish has salt or carries the mark.

### Medium

**NUT-05 · VD · Some Indian dishes keep dry-ingredient densities** (effort S, confidence high)
- Where: `public/foods.json` (`i-BFP148` and others); `scripts/build_indb.py:73` adds water for 5 dishes only; `scripts/build_plan.py:85` records that "INDB row omits batter water (381 kcal/100 g)".
- Evidence: "Plain dosa", first result for "dosa", is 381 kcal per 100 g against 210 for the USDA entry. Rice moong dal cheela 453, besan bathua cheela 374, jowar dosa 294, pesarattu 286, uttapam 256.
- Impact: one serving is reasonable, but logging by weight counts up to about 1.8 times too much.
- Related (PD): "Paneer pulao" `i-ASC118` has 22.7 g fat per 100 g and 725 kcal a plate. Cause not checked.
- Fix: give these recipes their cooked weight, keeping calories per piece.
- Verify: a data test that flags cooked dishes with more than 60 g dry matter per 100 g.

**TRN-01 · VD · The no-equipment plan never pulls** (effort S, confidence high)
- Where: `src/data/workouts.ts:168-178` and `:197-202` (Home A and B).
- Evidence: squats, push-ups, bridges, superman, plank, lunges, chair dips, wall sit, calf raise. No row or pull. Superman counts as a back set.
- Impact: months of pushing without pulling.
- Fix: add a safe towel or table row, or prone Y-T-W raises, or say on the plan that it has no pulling.
- Verify: a test that each plan has a pull movement.

### Low and information

| ID | Class | Where | What | Fix and check | Effort, confidence |
|---|---|---|---|---|---|
| SY-01 | PR | `sync/records.ts:127-139` | The local food is removed before the server copy is validated; an unreadable copy deletes it | Validate first; test with a bad record | XS, high (read) |
| SY-02 | PR | `sync/account.ts:279-281`, `:303-305` | Set-aside changes are saved with a delayed save, then the set-aside copy is dropped | Await `flushSave()` first; test a kill between | XS, medium |
| SY-03 | PD | `sync/account.ts:313`, `logic.ts:223-233` | Pruning old days goes by record key, so an uncaptured edit to a food over 400 days old is dropped | Compare content; test an offline edit | S, medium |
| SY-04 | info | `logic.ts:210-233` | Signed in, food days older than about 400 days leave the phone and are not fetched back | Say so, or offer a full export from the account | S, high |
| APP-01 | VD | `app.ts:130`, `:138-139` | After the first unexpected error, later ones show no message | Reset the flag after a while; test two errors | XS, high |
| DATA-01 | VD | `datacheck.ts:19-28` | A correct day with fractional calories is reported as a wrong total (error report only) | Already fixed on `claude/ecstatic-hawking-tj8ocg`; merge | XS, high |
| NUT-02 | VD | `nutrients.ts:225-230` | B1, B2, niacin and B6 use the moderate-activity ICMR-NIN values for everyone; sedentary men need 1.4, 2.0, 14 and 1.9 mg, not 1.8, 2.5, 18 and 2.4 | Pick by `profile.activity` | S, medium (secondary source) |
| NUT-03 | IO | `trend.ts:17-30` | Five weigh-ins over ten days can set an optimistic goal date | Wait for three weeks, or show a range | S, high |
| NUT-06 | VD | `views/micro.ts:133`, `nutrients.ts:201-209`, `:71` | Says targets are ICMR-NIN, but fibre default, potassium, selenium, E, K and omega-3 are Australian values. Omega-3 counts only fish-type fats, so vegetarians cannot move it | Name the source; treat omega-3 as information for vegetarians | XS, high |
| LO-01 | VD | `leaveout.ts:10-11` | Leaving out Curd still offers lassi with buttermilk (buttermilk is listed under Milk) | Add buttermilk and lassi to Curd; test | XS, high |
| LO-02 | info | `data/plan.json` | The Jain plan includes sprouted dishes, which some Jains avoid | Ask the owner | XS, low |
| TRN-02 | PD | `views/musclebody.ts:108-127` | Leaving Train and returning while the 3D body loads shows no body until a redraw | Call `showBody()` after ending a stale load | XS, medium (read) |
| AI-01 | IO | `views/ai.ts:773-775` | Closing the sheet while the AI reads throws the answer away, though one of the day's 10 is used | Keep the answer and offer it | S, high |
| TOOL-01 | VD | `scripts/screenshots.mjs:263` | Waits for `#sheet .micros`, which no longer exists, so the store screenshots stop at shot 6 | Wait for `.mts` | XS, high (run) |
| UI-01 | VD | `styles.css:764-771` | Water "+" takes taps in 46x38 px at 320 px; the card takes the rest | Enlarge; measure | XS, high (measured) |
| UI-02 | VD | `styles.css:513`, `views/saved.ts:102` | Favourite button is 40x48 px | Add to the 48 px list | XS, high |
| UI-03 | info | week strip, set table | Day buttons 33 to 39 px wide; set fields 42 px tall at 320 px with 200% text | Accept or reflow | S, high |
| S-02 | IO | `supabase/functions/ai-food/index.ts:13`, `:180-182`, `:259-263` | The function still reads workouts although the app removed that feature | Remove when the owner decides | XS, high |
| S-03 | IO | `supabase/migrations/20261227000300*.sql:42-45`, `:73-75` | Each push counts all of a user's rows twice | Keep a running total in a new migration | S, high |
| DEAD-01 | info | `scripts/build_plan.py`, `solve_plan.py`, `build_indb.py` docstring | Code that builds output nobody writes; a stale note about permission | Delete and update | XS, high |

Withdrawn after checking: NUT-01 (recalculation does use the latest weight) and S-01 (a zero cap switching all AI off is what the code comment at that line says it should do).

## 3. Feature by feature

How checked: C code read, T existing tests, R run in a browser, S script.

| Feature | Checked | State | Findings |
|---|---|---|---|
| Food search | C T R S | Good: 28 common Indian searches all return a sensible first result; same-named entries are shown once. "momos" has no entry of its own | NUT-05 |
| Food data (13,304 foods) | C S | No duplicate ids, missing calories or macros, or negative values; calorie and macro mismatches are alcohol, sweeteners, fibre and powders | NUT-04, NUT-05 |
| Portions | C T R | Named portions and grams | NUT-05 |
| Log, edit, copy, delete | C T R | Two taps or Undo | none |
| Barcode | C T | Open Food Facts; camera not run | none |
| AI text, photo, label | C T R (signed out) | Person checks before saving | AI-01 |
| Targets | C T | Mifflin-St Jeor, activity factor, 7,700 kcal per kg, floors 1,500 and 1,200 | NUT-02, NUT-03, NUT-06 |
| Micronutrients | C T R | Indian targets with exceptions | NUT-02, NUT-04, NUT-06 |
| Food history | C T R | About 400 days stay on a signed-in phone | SY-04 |
| Dishes, own meals, leave out | C T R | Sized to calories; veg, Jain and non-veg | LO-01, LO-02 |
| Water, steps, weight | C T R | Health Connect read-only, not run on a phone | UI-01 |
| Exercises and demos | C T R | Start and end pictures, how to | PERF-02, TRN-02 |
| Workouts, sets, rest timer | C T R | Reps left, plate calculator, resumes after closing | SY-06 |
| Progression and records | C T | Suggestions from last time, estimated max, records | none |
| Plans, swaps, supersets | C T | Own programmes | TRN-01 |
| Volume | C T R | Sets per muscle this week | none |
| Recovery, deload, warm-up sets | C | Not offered | gap |
| Import (Strong, Hevy, MyFitnessPal) | C T | Present | none |
| Weight trend and charts | C T R | 7-day average; week, month, 3 months | NUT-03 |
| Dates, time zones, units | C T | Local days, after-midnight choice; kg and cm, pounds converted when typed or imported | none |
| Sign in and out, delete account | C T | Google only, so no passwords or recovery (owner decision, 28 December). Sign-out waits until the account has everything | SY-02 |
| New and returning users, empty states | C T R | Start page, three setup steps, helpful empty screens | none |
| Navigation, back, deep links | C T | Hash routes | none |
| Offline, reconnect, kill | C T | Saved after 250 ms and on hide | SY-05 |
| Several devices | C T S | Last writer wins per record | SY-01, SY-03, SY-05, SY-06 |
| Export and privacy | C T R | Full backup, food log CSV. No workout or weight CSV | gap |
| Notifications, permissions, widget | C T | Not run on a phone | none |

## 4. UI and UX plan, screen by screen

Screens were rendered at 360 and 393 px in light and dark (26 pictures), and checked for overflow at 320 and 360 px with emulated 200% text. No overflow, cut-off words or page errors were found.

| Screen | What works | Improve |
|---|---|---|
| Start | One clear action, warm pictures | The lower third is empty at 360x780: centre the content, or show a sample day |
| Today | Calories left first; macros, meals, habits in one scroll | Say on the micronutrient line when sodium is incomplete (NUT-04). In dark mode the calorie card is near white and glares at night: try a dimmer card |
| Log sheet | Type, say, photo, scan, label, recipe and "Your foods" within one tap | Offer "per 100 g" beside per-portion values |
| Food detail | Big total, meal picker, two add buttons, "Recipe estimate" label | For home recipes, let the person say less or more oil |
| Edit food | Amount first, save always in reach | none |
| Micronutrients | Fill levels read at a glance | "K" means both vitamin K and potassium; label vitamin K too. See NUT-06 for omega-3 |
| Food log | Honest "today is not counted yet" | none |
| Meals and Saved | Fits-today filter, good empty state | none |
| Train and History | Next workout up front; calendar | none |
| Workout | Last time, plates, reps left, timer | Rest bar plus tab bar cover about a fifth of the screen and the next sets: hide the tabs during a workout or dock the timer into them |
| Progress | Plain sentences under each chart | Show the goal date as a range in early weeks (NUT-03) |
| Settings and data | Clear groups, two-tap delete | Add workout and weight CSV beside the food log export |

The six `proto/today-*` looks already explore Today and Micronutrients. Pick one and port it into the real views rather than merging prototype code (section 10).

## 5. Competitor gap matrix

"yes" is what the cited source says; "?" was not checked. Prices are US list prices from third-party or store pages and change often.

| | Cals and Reps | MyFitnessPal | MacroFactor | Cronometer | Strong | Hevy | Fitbod | Cal AI | HealthifyMe |
|---|---|---|---|---|---|---|---|---|---|
| Barcode | yes | paid (reported) | yes | ? | n/a | n/a | n/a | yes | ? |
| AI photo or voice | yes, free, 10 a day | ? (sources conflict) | yes | paid | n/a | n/a | n/a | yes | yes, incl. Indian dishes |
| Indian dishes | 956 INDB plus IFCT and recipes | ? | ? | ? | n/a | n/a | n/a | ? | yes |
| Micronutrients | about 20 with Indian targets | ? | ? | up to 84 | n/a | n/a | n/a | ? | ? |
| Target that adapts to logs | weekly step of 150 kcal | ? | yes | ? | n/a | n/a | n/a | ? | ? |
| Workout log and records | yes | ? | ? | ? | yes | yes | yes | ? | ? |
| Automatic programme | fixed plans, own plans | ? | ? | ? | ? | paid (Trainer) | yes | ? | ? |
| Muscle view | sets per muscle | ? | ? | ? | ? | charts | recovery map | ? | ? |
| Price | free | about $19.99 a month | $11.99 a month, no free tier | about $40 to 60 a year | about $4.99 a month | free tier, then paid | about $12.99 a month | about $14.99 a month | ? |

**Missing:** target that learns real energy use, muscle recovery, deload and warm-up sets, automatic programming, custom micronutrient targets, workout and weight CSV.
**Keep and lead with:** free, offline, Indian food with veg and Jain choices, own dishes with pictures sized to the person, honest estimates, plate calculator.
**Remove:** the workout-reading server path (S-02), the unused week builder (DEAD-01), and prototype code once a look is chosen.

## 6. Recommendations

**A. Engineering corrections:** SY-05, SY-06, NUT-04, NUT-05, TRN-01, then the Low list. Fix TOOL-01 before the next store screenshots.

**B. Premium polish:** workout screen without stacked bars; dimmer dark calorie card; per 100 g in search; workout and weight CSV; a clearer goal-date range; larger water and favourite targets.

**C. What could set it apart** (each works without new AI):

| Idea | Benefit | Data needed | Complexity | Main errors | How to validate |
|---|---|---|---|---|---|
| Oil and ghee control on home dishes | Removes the largest guess in Indian food | Recipe ingredient grams (in the build script for home recipes) | M | Wrong default | Default equals today's value; weigh a few dishes |
| "My katori and roti" sizes | Portions match the person's kitchen | One-time size entry | M | Bad first measure | Kitchen scale check |
| Salt habit (less, usual, more) | Sodium becomes useful | One preference | S to M | Still an estimate | Compare with a weighed week |
| Target from real energy use | Fixes wrong activity guesses | Logs and weigh-ins already stored | M to L | Missed foods bias it low | Only with complete weeks; simulate on made-up data first |
| "No back sets this week" | Turns the muscle view into advice | Already computed | S | Wrong muscle tags | Unit tests on the tags |

## 7. Roadmap

| Order | Item | Priority | Effort | Depends on | Done when |
|---|---|---|---|---|---|
| 1 | SY-06 | P0 | S | none | Two-device test keeps both workouts |
| 2 | Server items from chat | P0 | S | owner | Owner confirms each |
| 3 | SY-05 | P0 | M | design (OPUS list) | Stale device keeps others' workouts; `SYNC_RUNS=10000` passes; old saves load |
| 4 | NUT-04 note | P0 | S | none | Every sodium comparison says what is left out |
| 5 | Merge ready branches | P1 | S | none | Order in section 10, device check green |
| 6 | NUT-05 | P1 | S | none | Data test passes |
| 7 | TRN-01 | P1 | S | trainer view if possible | Home plan has a pull |
| 8 | UI-01, UI-02, APP-01, TOOL-01, LO-01 | P1 | S | none | Each row's check |
| 9 | SY-01 to SY-03, NUT-02, NUT-03, NUT-06, AI-01, TRN-02 | P2 | S each | 3 | Each row's check |
| 10 | PERF-01, PERF-02 | P2 | M to L | migration plan | Save under 20 ms at 2 years of data |
| 11 | Sodium values in data; polish (B) | P2 | M | 4 | Data test; screenshots |
| 12 | Ideas (C) | P3 | M to L | user feedback from the closed test | Set per idea |

## 8. Performance

Measured with `vite preview`, 4x CPU throttle, in this container (not a phone), 3 runs each.

| Measure | 2 weeks of data | 2 years (2.0 MB state) |
|---|---|---|
| Cold start to the Today card | 299 ms | 607 ms |
| One save (stringify, parse, write) | about 9 ms | about 75 ms (35 + 17 + 23) |

Tab switch 110 to 195 ms; food search 40 to 155 ms after a 120 ms pause; long tasks on load and add 50 to 170 ms. Build: main script 476 kB (169 gz), logic 289 (96), vendor 220 (57), foods 117 (45), CSS 177 (36), scanner 959 kB, `foods.json` about 3 MB.

- **PERF-01** (Low to Medium, measured): `state.ts:666` writes the whole state on every change (`app.ts:118`). About 1 MB grows per year. Store days and records under their own keys.
- **PERF-02** (Low): `body3d.ts:265` loads the 7.9 MB fine body (4.8 MB gzipped) when a man opens Train unless the phone reports little memory or a slow link (`studio.ts:86-89`). iPhones report neither, so they always download it. `dist` is 31 MB, about 12 MB of it 3D.
- Kotlin, Rust, WebAssembly or Workers are not worth it now: nothing measured needs more compute. The one growing cost is storage layout.

## 9. Science and accuracy

- Energy: Mifflin-St Jeor times an activity factor; deficit at 7,700 kcal per kg; floors of 1,500 and 1,200. Standard and cautious. It does not model the body adapting, which the weekly check of 150 kcal partly covers.
- Macros: protein by goal weight and training, capped as a share of energy; fat 25%; carbs the rest.
- Exercise energy: (MET minus 1) x kg x hours from the 2024 Compendium, shown as "about" and not added to the food target, which already counts activity. Sound.
- Weight: 7-day average and a slope over up to 28 days (NUT-03).
- Volume: 10 to 20 sets a muscle a week, a second muscle counted as half.
- Recovery: not modelled, and no claim is made.
- AI: the owner's notes say a mixed plate photo is off by about half on average. Keep "check before saving", and consider saying that photo amounts are rough.
- Claims to correct: "nothing too high" for sodium (NUT-04) and the ICMR-NIN line (NUT-06).

## 10. Branches and integration

Trial merges were made in a throwaway copy. The first five merged in the order shown; together they passed lint, 213 test files with 4,654 tests, and the production build.

| Order | Branch (PR) | Against main | Content | Recommendation |
|---|---|---|---|---|
| 1 | `claude/ecstatic-hawking-tj8ocg` | 22 behind, clean | DATA-01 fix and test | Merge |
| 2 | dev tools update (#229) | 36 behind, clean | Test and build tools | Merge |
| 3 | app minor updates (#250) | 36 behind, clean | Capacitor plugins | Merge, then Android build and device check (not run here) |
| 4 | `actions/cache` 5 to 6 (#118) | 351 behind, clean | CI only (not run here) | Merge with a green CI run |
| 5 | `feature/audit-2026-12-14` (#237) | 361 behind, clean | Earlier audit, docs | Merge or close; of its 12 findings, 9 are fixed or obsolete, one was not found, one is partly open, one was not rechecked |
| none | `feature/pickday-ondemand` (#226) | 370 behind, conflicts | Date box made on tap | Close: `main` passes the device check with the box on the page |
| none | TypeScript 7 (#117) | 476 behind, clean text | Major compiler update | Do not merge: typescript-eslint refuses 7.0 and the type check has 16 errors in 3 test files that use the compiler API (`src` has none) |
| none | `proto/today-{alive,bento,daylight,glass,mood,rang}` | 0 behind | Design prototypes behind `?look=` | Do not merge as they are. `alive` and `rang` change `main.ts` in different ways and conflict |

Before adopting a prototype: `daylight` uses `color-mix()`, which Chrome 80 and Safari 15 lack; `alive` handles the "+" buttons itself and skips the app's usual tap handling; `mood` has an opt-in 600 ms movement over the 300 ms rule. No prototype saves or sends anything.

The `audit/*`, `device-check-log*`, `security-policy`, `india-launch` and two `claude/*` branches hold nothing that is not already on `main`.

## 11. Coverage and verification

Inventory at `6d04eae`: 1,921 tracked files. 44 remote branches and 257 pull request heads were listed (240 merged, 11 closed unmerged, 6 open). `coverage.tsv` beside this file has each reviewed file, its blob hash and reviewed lines, so a later audit can reuse work for unchanged blobs.

| Tier | Files | Lines | Reviewed |
|---|---|---|---|
| App and server code | 225 | 35,726 | 100% |
| Scripts and tooling | 67 | 8,073 | about 40% |
| Tests | 231 | 39,997 | run; sampled by reading |
| Generated data | 3 | 2,152 | checked by script |
| Docs | 78 | 5,798 | read as needed |
| Assets and other excluded | 1,317 | 9,989 | not reviewed |

This is not 100% of the repository. Not read line by line: `scripts/android-check.mjs`, `objects_3d.py`, `signin-check.mjs`, `muscles_3d/`, `moves/`, art, font and icon scripts, `iphone-check/world.mjs`, `device-check-failed.sh`, `public/licences.html`, the food table in `plan_weeks.py`, licence and git settings files.

**Run and passed:** `npm ci`; `npm run lint`; `npx vitest run` (213 files, 4,653 tests); `npm run build`; `npm audit --omit=dev` (none; with dev tools 1 high, in `tar`); `scripts/axe.mjs` (no rule or focus problems, empty account at 360 px); own layout check at 320 and 360 px; speed measurements; screenshots; the merged-branch run above; a scan of 5,835 blobs across all history for keys (only the public Supabase anon key); read-only checks of the live Supabase project (10 of 10 migrations match; function list and advisors).

**Reproductions:** SY-05 and SY-06 are saved in `repro/` as text files; copy one into `tests/` as `.test.ts` to run it. Both fail on `main`. DATA-01 was shown with a failing test, and scripts printed the dosa densities and dish salt averages.

**Not run:** Android build and device checks, real phones and iPhone, camera, Google sign-in against the live service, `signin-check.mjs`, `SYNC_RUNS=10000`, AI accuracy (would call a paid model), Play Store steps.

**Less certain:** ICMR-NIN sedentary values come from a secondary summary (the NIN brief note confirms the moderate column); competitor facts are third-party and approximate; 200% text was emulated, not Android's text zoom.

## Sources

- https://metabolichealthdigest.com/nutrient-requirements-for-indians-icmr-nin-2020
- https://nin.res.in/rdabook/brief_note.pdf
- https://www.fitbudd.com/post/myfitnesspal-app-cost
- https://apps.apple.com/us/app/-/id341232718
- https://apps.apple.com/us/app/-/id1553503471
- https://www.strongerbyscience.com/macrofactor/
- https://cronometer.com/gold
- https://cronometer.com/blog/cronometer-updates-whats-new-improved
- https://www.hevyapp.com/hevy-pricing-comparison/
- https://aitoolsbakery.com/blog/hevy-review/
- https://apps.apple.com/app/id464254577
- https://www.techradar.com/health-fitness/fitbod-app-review
- https://fitbod.me/black-friday-2026/
- https://www.eesel.ai/en/blog/cal-ai-pricing
- https://apps.apple.com/us/app/-/id6480417616
- https://apps.apple.com/in/app/id943712366
- https://techcrunch.com/2023/09/21/khosla-backed-healthifyme-introduces-ai-powered-image-recognition-for-indian-food/
