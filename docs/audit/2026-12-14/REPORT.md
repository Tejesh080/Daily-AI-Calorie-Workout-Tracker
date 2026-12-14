# Cals and Reps: hands-on audit, 14 December 2026

One ranked report of what is still wrong with the app today, written after using it as a phone user would. No app code, data, app id or Capacitor settings were changed. This pull request adds only this report and the screenshots it cites.

## Summary

- **No P1 (broken) findings remain.** The one P1 from the first pass (a test that used the weekday where the app uses the plan rotation day) was fixed in #230 while this audit was running.
- **Seven fixes landed during the audit (#230 to #236).** They cover most of what the first pass found: chip rows that hid choices, controls under the fixed bars, the on-screen keyboard, motion, haptics, the privacy link, Send list and Windows line endings. Each fix was re-checked in the browser on the new main and they hold; the list is at the end.
- **3 P2 and 9 P3 findings remain.** The most important: on Meals, **Remove deletes a logged meal in one tap with no Undo**, and **Finish workout sits behind the rest bar** when the last "Reps left?" question is left open.
- **Meal plans:** varied, on target for calories and protein, and Jain-clean. They lean hard on soya, tofu and hung curd, every day, and the prep lists give no quantities.

## What was tested

| | |
|---|---|
| Commit | main at `92493bf` (14 December 2026, after #236). The first pass ran on `7958be3`; every finding below was re-checked on `92493bf`. |
| Build | `npm ci`, `npm run build` (passes), `npm run lint` (passes), `npx vitest run`: 1048 passed, 2 failed (both Windows only, finding 12) |
| Browser | `npx vite preview`, Chromium through Playwright, phone emulation with touch |
| Sizes | 393 px and 360 px wide, 786 px tall |
| Modes | light and dark; Android text size 1.3 and 1.5 (font sizes scaled and `--ts`/`bigtext` set as `src/textscale.ts` does); reduced motion |
| People | a new user through welcome and the first breakfast, and an Indian vegetarian account with 5 weeks of food, weigh-ins, steps, water and workouts |
| Clock | 14 December 2026, 7:40 pm, Asia/Kolkata |

How each kind of check was made:

- **Reachability:** every button, link and field was scrolled to the middle of its scroller, then hit-tested at its centre (`elementFromPoint`). A control counts as blocked only if nothing it can be scrolled to makes it tappable.
- **Overflow:** every chip row was checked for choices past the edge of the screen.
- **Tap targets:** measured after the 44 px `::after` boxes in `src/styles.css:378-379`.
- **Contrast:** WCAG ratios with every colour normalised to sRGB, in 24 screen and mode combinations.
- **Keyboard:** the viewport was shrunk to 380 px while a field had focus.
- **Haptics and motion:** read from every `haptic(` call site and every transition and animation in the code, and checked in the browser where a screen shows them.

Not covered: a real Android phone and the Android device check workflow, so nothing here was felt as a vibration or seen in the Android WebView. See "Limits" at the end.

## Findings

Priority: P1 broken, P2 looks or feels bad, P3 nice to have. Effort: S small (under an hour), M medium (a day or less), L large.

### 1. Remove on Meals deletes a logged meal in one tap, with no Undo

- **Where:** Meals tab, a plan meal logged today. Button `src/views/meals.ts:133`, handler `munlog` at `src/views/meals.ts:196-204`.
- **What is wrong:** After a plan meal is logged it shows "Logged · Change · Remove". One tap on Remove deletes the food entry and shows "Removed from today's breakfast" with no Undo button. In the browser: 1 entry before the tap, 0 after, no Undo on the message. The same food deleted from its edit sheet needs two taps (`edel` uses `arm()`).
- **Why it matters:** This deletes something the person logged, and they may have changed it since (grams or items). `Remove` sits right next to `Change`, so a slip costs data. It also breaks the house rule that a delete takes two taps or offers Undo (AGENTS.md, `arm()`).
- **Suggested fix:** Show the message with Undo through `undoable()` in `src/feedback.ts` (the same snapshot that one-tap logging uses). That keeps it to one tap and makes it safe. Or use `arm('munlog', drawTab('meals', ...))`. Add a test next to the meals tests.
- **Screenshot:** `01-meals-remove-one-tap.png` (the row with Remove; the Undo on screen belongs to the log that came before)
- **Priority:** P2 · **Effort:** S

### 2. Finish workout is hidden behind the rest bar after the last set

- **Where:** Train, live workout, the last set. `afterTick()` in `src/session.ts:180` and `moveOn()` in `src/views/train.ts:809-814`.
- **What is wrong:** When the last set is ticked, every set is done, so `show` is null. But `wait` is `asking && show?.[0] !== ex`, which is true when `show` is null. So `moveOn()` keeps the "Reps left?" question in view instead of bringing up Finish. The last rest ("Rest, then the walk") then covers Finish workout and Discard. Measured at 393 px: Finish at 679 to 727 px, rest bar at 646 to 710 px, and a tap on Finish's centre lands on the rest bar. If the question is answered, Finish ends up clear (552 to 600 px).
- **Why it matters:** This is the moment the person wants to finish. The question is optional and many people skip it, so they have to scroll or skip the rest to find the button. (The progress card at the top also has a Finish button, but it is scrolled far out of view.)
- **Suggested fix:** In `afterTick()`, set `wait` to false when `show` is null, so `moveOn()` reveals `.sfin`. The question sits about 450 px above the Finish row, so both fit above the rest bar on a 786 px screen. Add a case to `tests/train.test.ts` for the last set with the question open.
- **Screenshots:** `02-finish-behind-rest-bar.png` (question left open), `02b-finish-clear-when-answered.png` (question answered)
- **Priority:** P2 · **Effort:** S

### 3. The week row on Meals breaks onto two lines at large text

- **Where:** Meals, Meal ideas. `weekNav()` at `src/views/meals.ts:93-96` (`.row.sb.wknav`).
- **What is wrong:** On any week other than this one, the middle label reads "Plan week 3 of 4". At text size 1.3 on 360 px, and 1.5 on 393 px, the row wraps. "Next week" drops to its own line under "Last week", left-aligned, and the row grows from 45 px to 101 px (110 px at 1.5).
- **Why it matters:** Last and Next stop reading as a pair, it looks broken, and it pushes the day chips and the day's meals down. The app treats large text as a supported mode (`bigtext`), so this layout is meant to hold.
- **Suggested fix:** Keep the row on one line (`flex-wrap:nowrap` on `.wknav`, with the middle label `min-width:0` and centred). Under `.bigtext`, shorten the buttons to "Last" and "Next" (each keeping "week" as `.sr` text, so the spoken name still contains the visible word).
- **Screenshot:** `03-week-row-breaks-large-text.png`
- **Priority:** P2 · **Effort:** S

### 4. Clearing water and deleting a shopping item take one tap with no Undo

- **Where:** Water sheet "Clear water for today": button `src/views/water.ts:63`, handler `src/views/water.ts:90-100`. Shop item "Delete" in the edit form: button `src/views/shop.ts:31`, handler `src/views/shop.ts:134-141`. "Untick all": `src/views/shop.ts:104`, `149-153`.
- **What is wrong:** Each one acts on the first tap, with no Undo. In the browser, Clear water closed the sheet with "Water cleared for today", and Delete took the list from 17 items to 16 with "Item deleted". Neither message had Undo.
- **Why it matters:** These are small losses, but they break the rule every other delete in the app follows (`arm()`, or Undo on the message).
- **Suggested fix:** Use `arm()` with `drawSheet('water', ...)` and `drawTab('shop', ...)`, or add Undo through `undoable()`. Untick all can stay one tap if it gets Undo.
- **Screenshot:** none (code and browser check)
- **Priority:** P3 · **Effort:** S

### 5. At large text the log sheet starts with three rows of choices before the search box

- **Where:** Log sheet ("Add to breakfast"). `foodSheet()` at `src/views/food.ts:290-293`: `dayChips()`, then `slotChips()`, the search box, then "Other ways to add".
- **What is wrong:** At text size 1.5 on 360 px, the chips wrap to 2 rows for the day, 2 for the meal and 3 for other ways. The search box sits halfway down the screen, and the first most used food is cut off at the bottom.
- **Why it matters:** Logging a usual food in one tap is the main flow of the app, and at large text it now needs a scroll first.
- **Suggested fix:** Under `.bigtext`, fold Day and Meal into one summary chip ("Today, breakfast") that opens the two rows. Or move "Other ways to add" below the results at large text.
- **Screenshot:** `05-log-sheet-large-text.png`
- **Priority:** P3 · **Effort:** M

### 6. Two failure messages still give no warning buzz

- **Where:** `src/views/ai.ts:441` (a photo that cannot be opened) and `src/views/train.ts:763` (sets, rest or reps out of range in the programme editor).
- **What is wrong:** Both call `toast()` instead of `refuse()`. #234 moved every other "cannot do that" message to `refuse()`. The first one even buzzes `tap` on success but stays silent on failure.
- **Why it matters:** The same kind of moment should feel the same everywhere.
- **Suggested fix:** Use `refuse(...)` in both places. Then add a source check to `tests/haptics.test.ts` that fails on a bare `toast('Couldn't` or `toast('Sets` in a failure branch.
- **Screenshot:** none (code)
- **Priority:** P3 · **Effort:** S

### 7. Confirmed deletes and starting a workout give no haptic

- **Where:** Confirming taps after `arm()`: `discard` at `src/views/train.ts:974-988`, `pastdel` at `src/views/progress.ts:538-544`, `sreset` at `src/views/shop.ts:154-161`, `wipe` at `src/views/settings.ts:464-470`. Also `exdrop` at `src/views/train.ts:840-849` and `startSession()` at `src/views/train.ts:773-797`.
- **What is wrong:** The first tap of `arm()` buzzes a warning (`src/app.ts:349`), but the second tap, which really deletes, is silent. Deleting a food (`edel`, `src/views/edit.ts:247`) and resetting the programme (`progreset`, `src/views/train.ts:669`) do buzz on the confirm. Starting a workout, one of the app's biggest moments, is silent.
- **Why it matters:** The confirming tap is the one that matters, and the app treats the same act differently on different screens.
- **Suggested fix:** Buzz `press` (or `warning`, as `edel` does; pick one) after every confirmed delete or reset, and `press` in `startSession()`.
- **Screenshot:** none (code)
- **Priority:** P3 · **Effort:** S

### 8. The vibration setting is not applied again after a restore or "Delete all data"

- **Where:** `setHaptics()` is called only at start (`src/main.ts:121`) and from the switch (`src/views/settings.ts:417`). `restoreok` (`src/views/settings.ts:454-463`) and `wipe` (`src/views/settings.ts:464-470`) replace the whole state with `setState()` but leave the old setting in force.
- **What is wrong:** If a backup with vibration off is restored on a phone where it is on, the phone keeps buzzing until the app restarts. After "Delete all data" with vibration off, the new default (on) does not apply until a restart either.
- **Why it matters:** The switch in Settings shows one thing while the phone does another.
- **Suggested fix:** Call `setHaptics(S.prefs.haptics !== false)` after `setState()` in both places, or inside `setState()` in `src/app.ts`.
- **Screenshot:** none (code)
- **Priority:** P3 · **Effort:** S

### 9. Switches and segmented buttons jump instead of sliding

- **Where:** `.switch i::after` at `src/styles.css:536-537` and `.seg button` at `src/styles.css:524,531`. For example, "Show meal plan on Today" (`plantoggle`, `src/views/meals.ts:179-184`) and the Progress metric buttons (`tmetric`, `src/views/progress.ts:400-404`).
- **What is wrong:** The handlers call `render(true)`, which builds a new element in its final state, so the CSS transitions never run. In the browser, the switch knob went from `translateX(20px)` to `none` in the first sampled frame, and the pressed segment's background was already white.
- **Why it matters:** These are the most-touched toggles, and a knob that jumps feels cheap next to the rest of the app's motion. The dead CSS also misleads anyone reading the stylesheet.
- **Suggested fix:** Redraw only the button with the `patch()` path behind `drawTab()`/`drawSheet()`, keeping the element so its transition plays. Or drop the transition and play `flash()` on the new element. `tests/motion.test.ts` could guard the switch.
- **Screenshot:** none (measured in the browser)
- **Priority:** P3 · **Effort:** M

### 10. The rest bar appears and disappears without any motion

- **Where:** `drawRest()` at `src/views/train.ts:374`, `.rest` at `src/styles.css:623`.
- **What is wrong:** The bar is put in and taken out with no transition, while toasts and sheets rise and fade.
- **Why it matters:** It is a large dark block that appears at the bottom of the screen right after a tap. A short rise would tie it to the tick that caused it.
- **Suggested fix:** Use the existing `rise` keyframes on `.rest` (200 ms, within `MAX_MS`). Reduced motion already turns it off in CSS.
- **Screenshot:** none
- **Priority:** P3 · **Effort:** S

### 11. `settle()` records a tween as done even when its element was not found

- **Where:** `src/motion.ts:22-36` (the loop at 27-31).
- **What is wrong:** `last.set(id, j.to)` runs even when `querySelector` found nothing. The next render that shows the element starts from the final value, so that change is never animated.
- **Why it matters:** It is rare (a tweened element drawn while it is not in the root that `settle()` is given), but then a ring or bar update silently loses its animation.
- **Suggested fix:** Only call `last.set()` when the element was found. Otherwise put the job back in `pending`.
- **Screenshot:** none (code)
- **Priority:** P3 · **Effort:** S

### 12. A test fails on Windows, and old Windows checkouts keep CRLF line endings

- **Where:** `tests/community.test.ts:17` (`normalize(join(...))`), checked at line 46.
- **What is wrong:**
  - On Windows, `normalize()` returns `docs\readme\...`, so "reads markdown links, images and HTML links alike" fails.
  - "is open source under the MIT licence" also fails on a checkout made before `.gitattributes` (#236), because `LICENSE` is still CRLF on disk (`git ls-files --eol` shows `i/lf w/crlf`).
  - A fresh clone gets LF, so only the first failure is permanent. CI on Linux is not affected.
- **Why it matters:** `npm test` "must pass before any commit" (AGENTS.md), and contributors on Windows see red.
- **Suggested fix:**
  - Use `path.posix` in `localLinks()`, or replace `\` with `/` after `normalize()`.
  - In CONTRIBUTING.md, tell existing Windows clones to re-clone, or, with no uncommitted work, run `git rm --cached -r . -q` then `git reset --hard` once to pick up LF.
- **Screenshot:** none (test output)
- **Priority:** P3 · **Effort:** S

## Area notes

### Bugs

- No console errors or page errors on any screen, sheet or flow, in either pass. That includes welcome, logging, editing, a full workout, Progress, Shop and Settings.
- One-tap logs show Undo, and every other delete or reset in the app goes through `arm()` (except findings 1 and 4).

### Every screen

| Screen | State today |
|---|---|
| Welcome | 3 steps work, missing sex and empty fields are refused with a message (and, in the code, a warning buzz), target preview correct (2,200 kcal, 156 g protein) |
| Today | Clean at every size and mode. One tap from an empty Today opens the log sheet for breakfast |
| Log sheet, food detail, edit, quick add, barcode (web) | Clean. Portion chips now wrap. Barcode falls back to typing the number on the web, as intended |
| Meals | Day chips wrap (fixed). Week row at large text (finding 3), Remove (finding 1) |
| Train, programme editor, live workout | Clean except the end of a workout (finding 2) |
| Progress, past workout, weigh-ins | Clean |
| Shop | Clean. Send list now reports a failed copy. One-tap Delete (finding 4) |
| Settings | Clean. Privacy link now has a 44 px target |

### UI and UX

- Warm Paper is applied consistently.
- Nothing runs off the side of the screen at 360 px, and nothing is clipped.
- Taps to log a usual breakfast from Today: 2 (Log breakfast, then the + on the food).

### Animations

- Every CSS duration and delay is within 300 ms.
- The photo slideshow now runs only while a photo is on screen and the app is in front, and never with reduced motion (`makeLoop()` in `src/motion.ts`, #233). This was checked in the code and `tests/motion.test.ts`. In the browser, the first workout's exercises had no start and end photos to watch.
- The screen entry no longer replays (`makeEntry()`).
- Weight, steps, water and the Progress head number now roll.
- Remaining: findings 9, 10 and 11.

### Haptics

- #234 gave every "cannot do that" message a warning buzz (`refuse()`), one buzz for a browser-refused form (`warnOnInvalid()`), one success per log, and a long rest-over buzz that follows the setting.
- The barcode buzz now goes through `haptic()` too.
- Remaining: findings 6, 7 and 8.

### Accessibility and Android

- **Contrast:** 0 failures in 24 combinations (light and dark, all six screens, the log sheet, food detail, a workout with the rest bar, the programme editor, weigh-in, water and nutrient sheets, and large text). Tightest margins: 4.72:1 in light (needs 4.5) and 5.79:1 in dark. This was measured on `7958be3`; the colour tokens in `src/styles.css` have not changed since.
- **Tap targets:** the small controls (`.ghost.sm`, `.btn.sm`, `.link`, `.tplus`, the week pill, the privacy link) reach 44 px through their `::after` box. No control is blocked at any scroll position, on any screen or main sheet, at 393 and 360 px, at text size 1.3 and 1.5, in light and dark.
- **Large text:** the rest bar (92 px at 1.3 and 1.5) always clears the tab bar.
- **Keyboard (#235):** with the viewport shrunk to 380 px, the focused field stayed visible and tappable in all five cases tried (set weight in a workout, age in Settings, the weigh-in sheet, grams in food detail, the shop's add box). The tab bar steps aside, and the rest bar stays above the field.
- **Back button:** not testable in a browser. `backAction()` is covered by `tests/native.test.ts`.

## Meals and prep

All four diets have 28 different days (no day repeats across the 4 weeks), the 112 meal names in each diet are unique, and no Jain meal or item names onion, garlic, ginger, potato, carrot, radish, beet or mushroom. Days average 2,027 to 2,037 kcal before scaling to the person's target, with 142 g (veg), 146 g (egg), 154 g (non-veg) and 149 g (Jain) protein. The plan-based shopping list costs about ₹232 a day (veg), ₹246 (egg), ₹281 (non-veg) and ₹216 (Jain).

What a home cook in India would notice, with ideas:

1. **Soya every day.** Veg and Jain have soya (dry chunks, roasted or boiled soybeans) on all 28 days, about 155 g a day of soya foods on average and up to 230 to 260 g. Veg week 1 uses 380 g of dry chunks plus 350 g of boiled soybeans. *Idea:* give two or three days a week a soya-free protein (paneer bhurji, besan chilla with curd, sprout and dal days), and rotate dry chunks with soybeans rather than stacking both on one day.
2. **Tofu is the most expensive line, from one shop.** Veg uses 750 to 1,100 g of firm tofu a week (on 23 of 28 days), and the shop list prices 850 g at ₹336 a week, from BigBasket only. Outside metros, tofu is hard to find fresh. *Idea:* offer paneer or hung curd as the default and tofu as the swap, or add a "no tofu" switch next to the diet.
3. **Hung curd needs a lot of curd.** Every veg day uses hung curd: 1.3 to 1.7 kg a week. Straining roughly halves curd, so that is about 3 kg of curd to set. The prep line says "Set curd and strain half overnight", which a cook will read as a small bowl. *Idea:* put the amount in the prep line ("Set about 3 kg of curd, strain overnight for 1.5 kg hung curd") and say it keeps 4 to 5 days, so strain twice a week.
4. **Prep lists have no quantities.** "Pressure-cook a batch of rajma or chole" and "Stock soya chunks, tofu and paneer" do not say how much. The plan already knows the grams. *Idea:* generate the amounts from the week's meals (the shopping list already does this) and print them in the prep line.
5. **Whey shows up 3 times in 28 days, all in week 1.** A tub bought for three scoops is mostly wasted. *Idea:* either use whey regularly in the snack slot (two or three times a week, every week) or replace it with a lassi or curd snack.
6. **Batter for a week.** Veg week 4 has idli or dosa on 8 meals, and the prep says to grind batter on Sunday. Fermented batter keeps only about 3 to 4 days in the fridge, less in summer. *Idea:* "Grind batter Sunday and Wednesday", or point to store-bought batter, which the shop list already includes.
7. **The Jain plan has the least variety.** It uses 79 distinct foods across 28 days, against 106 to 120 for the other diets, because many dishes are ruled out. *Idea:* add Jain versions of more regional dishes (Gujarati and Rajasthani kadhi, gatte, sev tameta, raw banana sabzi) so the four weeks feel as varied as the others.

Screenshot of the shop line: `m-shop-tofu-line.png`

## Top 10 overall

1. **One-tap Remove on Meals:** add Undo (finding 1, P2, S).
2. **Finish behind the rest bar:** reveal Finish after the last set (finding 2, P2, S).
3. **Real-phone check before the closed test:** the keyboard handling from #235 on an Android 8 phone and an Android 14 or later phone (adjustResize and pan behave differently), and the device check workflow on light, dark and large text. The browser can only shrink the viewport (see Limits).
4. **Week row at large text** (finding 3, P2, S).
5. **Soya and tofu load in the veg and Jain plans:** add soya-free days and a paneer default (meals 1 and 2).
6. **Prep lists with amounts, starting with hung curd** (meals 3 and 4).
7. **Two taps or Undo for every delete:** water clear, shop item (finding 4, P3, S).
8. **Haptics consistency:** `refuse()` in the last two places, a buzz on confirmed deletes and on starting a workout, and `setHaptics()` after a restore (findings 6, 7 and 8, all S).
9. **Log sheet at large text:** fold Day and Meal into one chip (finding 5, P3, M).
10. **Switches that slide and a rest bar that rises** (findings 9 and 10, P3).

## Fixed during the audit, re-checked on 92493bf

| First-pass finding | Fixed in | Re-check |
|---|---|---|
| `tests/today.test.ts` used the weekday for plan meals | #230 | Suite: 1048 passed. The 2 left fail only on Windows (finding 12) |
| Meals day chips: Fri, Sat and Sun off screen at 360 px and large text | #231 | 0 scrolling rows, 0 blocked, at 393 and 360 px and text size 1.3 and 1.5. `fixed-meals-day-chips-wrap.png` |
| Activity sheet: 5 of 9 activities off screen | #231 | Same. `fixed-activity-chips-wrap.png` |
| Log sheet "Home recipe" and food portion chips off screen | #231 | Same |
| Controls under the tab bar or rest bar at the end of a page or sheet | #232 | 0 blocked on 11 screens and sheets at every size and mode |
| Keyboard covering the focused field in a workout and in Settings | #235 | Field visible and tappable in 5 of 5 cases. `fixed-keyboard-set-field.png` |
| Photo slideshow ran forever and ignored reduced motion; entry animation could replay | #233 | Code and tests (see Animations) |
| No warning buzz on refused forms; raw `navigator.vibrate` bypassing the setting | #234 | Code and tests |
| Privacy policy link 86 x 16 px with no larger target | #236 | `::after` 86 x 44 px, taps 20 px below centre still land |
| Send list silent when copying fails on the web | #236 | Shows "Could not copy the list". `m-shop-tofu-line.png` |
| No `.gitattributes`; device check tests needing `sh` on Windows | #236 | Device check tests pass on Windows |

## Limits

- **No real phone.** Vibration, the Android WebView, Health Connect, notifications, the back button, the share sheet and the home screen widget were read from code, not used.
- **The keyboard** was simulated by shrinking the viewport. A real keyboard can also pan the page instead of resizing it, which `src/keyboard.ts` handles through `visualViewport`, but that path was not exercised.
- **Large text** was simulated by scaling every font size in the stylesheet and setting `--ts` and `bigtext`. That matches how Android's text size reaches the WebView (fonts grow, boxes do not), but it is not the real setting.
- **The Android device check workflow** (four emulators) was not run. It needs the Actions tab and is the right next step after the P2 fixes.
