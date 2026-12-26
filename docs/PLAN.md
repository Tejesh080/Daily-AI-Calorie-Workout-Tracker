# Cals and Reps: the plan from here

Written 10 December 2026, after pull request #155. It replaces the "batches" way of working: from here we build **one item at a time, in the order you choose**. Reply with the order you want, or just "go" to use the order in section 7.

## Status on 13 December 2026

- **Part A (audit fixes): done**, A1 to A10 (#157 to #166).
- **Part B (text cleanup): done**, B1 to B8 (#167 to #174).
- **Part C (looks): done.** C1, C3, C7, C9 to C11, C13, C15 to C17 and the Shop table fix (#175 to #185), then after your answers on 13 December: one solid button per screen (C2, #208), the Today hero card (C4, #209), the + docked in the tab bar (C12, #210), warm black and white exercise photos (C18, #211), meal rows with one More button (C5, #212), one week strip on Today and Train (C14, #213), the welcome drawing and target card (C8, #214) and a quiet morning (C6, #216).
- **Part D (decisions and later items): mostly done.**
  - Before 13 December: 44 px tap targets (#186), tap the current tab to scroll up (#187), quick add from "No match" (#188), empty states with an action (#189), an Added mark on search rows (#190), open a day from the chart (#191), headings for screen readers (#192), open a done day from the Train strip (#193), big numbers at large text (#194), copy a meal (#195), Activity and Pace as buttons (#196), height in feet and inches (#197), one-line Add item (#198), a history sheet for each lift (#199), pick any older day (#200), fold a finished exercise (#201), a Daily goals card (#202), choose lifts (#203), sort search results by a nutrient (#204).
  - Your decisions, 13 December: Sex needs a tap and crash reports are asked on set-up (D1, D2, in #214), Undo after one-tap logging (D3, #222), "Discard changes?" in Edit food (D4, #217), dollars change prices only (D5, #223), Send list on Shop (D6, #215), Training under the meals (D16, #220), Most used ranked for the meal (D17, #218), averages leave out today (D18, #219), your own meals on the Meals tab (D19, #221), the weekly check-in on Today (D20, #224).
  - Waiting on you: D21 (an empty workout off the programme: the app has no way to start one yet; add a "Start an empty workout" button?) and D22 (check on your phone whether the keyboard pops up when the log sheet opens). D23 kept, D24 waits for the tier's name.
  - Not started: list your own exercises, a simpler programme editor, regrouped Settings, pantry items grouped and a card per store on Shop, and the three dollar-only shopping bugs (after the India launch).
- **Part E (launch work): begun.** Google sign-in was switched on on 26 December 2026 (`docs/RELEASE_CHECKLIST.md`, section 2b); the paid AI tier waits on its name.

## 1. Where we are

Today's audit walked every screen at phone width and ranked 25 fixes. **16 are merged** (#140 to #155):

| # | What changed |
|---|---|
| 1 | The round + is hidden during a workout, so it no longer covers the set ticks |
| 2 | Messages at the bottom use the full width and stay long enough to read |
| 3 | Small coloured text, the rest-over bar and dark sheets are readable; charts use each nutrient's colour |
| 4 | "Serving size" hides when you pick "Per 100 g" |
| 5 | A new weight carries to the later sets; "Use 65 kg for all sets"; planks read in seconds |
| 6 | The Jain shopping list has no onion or roots |
| 7 | Saving your profile keeps your own targets; diet saves on tap |
| 8 | "Log again today" keeps your edits; moving a food takes that meal's time |
| 9 | Meals shows what is logged; a hidden plan meal can come back |
| 10 | Number boxes select their number when tapped |
| 11 | Today shows the amount on every food; bigger rows to tap |
| 12 | Large text no longer clips or overlaps |
| 13 | After a tick the next set is in view; the rest names what is next; Finish shows when done |
| 14 | The targets preview is honest at the calorie floor |
| 15 | Delete and discard need a second tap, and the warning resets after 4 seconds |
| 16 | Restore backup asks first and says what the file holds |

**Android check.** Run on `main` after the first 12 of these: on the re-run, every light and dark step passed on both emulators (Android 15 and 16). Both then died when the test switched to large text, which happened in 3 of the 4 runs today. So large text is checked in the browser only for now, and the last four fixes have not had an Android run yet. Fixing that step is item A10 below.

## 2. Part A: finish the audit fixes (10 items)

Small means a short job, medium about twice that. Two are already half built from the batch that was stopped.

| # | Item | What you will see | Size |
|---|---|---|---|
| A1 | Nutrition numbers agree | Protein past its target is not shown as "over" in red. A vitamin at its target counts. "1,000" looks the same everywhere. The Nutrients sheet opens on the vitamins. | Small, half built |
| A2 | Today's workout card | After training it says "Done today: Upper A" instead of "Start Upper A". Its own "Training" heading. Time worked out from your programme, not fixed text. | Medium, half built |
| A3 | Cards never touch | Gaps between cards on Progress and Train. The "Sets per muscle" bars draw at full height. | Small |
| A4 | Progress chart numbers | Axis numbers fit at large text. A real minus sign. "3.1 kg since 6 Nov" when you have fewer days than the range. | Small |
| A5 | No "missed" before you started | Days before your first log are plain, not marked missed, on Today and Train. | Small |
| A6 | Weigh-ins easy to change | Tap a weigh-in row to open it. Remove it from the sheet with a second tap. No one-tap delete. | Medium |
| A7 | Your own foods first | Foods you log rank first in search. Your saved meals sit at the top of the log sheet. | Small |
| A8 | Log sheet shows food, not controls | "Other ways to add" on one row. "Same as yesterday" inside the list. The Search key closes the keyboard. | Medium |
| A9 | Count in pieces | "2 × chapati" with a stepper on the amount screen, and in the list. | Medium |
| A10 | Fix the Android check's large-text step | Tooling only: find why the emulator dies when the text size changes, so large text is checked on Android again. | Medium |

## 3. Part B: text cleanup (8 items)

**What the review found.** Most of the app is not wordy. It is worst in four places: Settings (482 words, half of them notes), an open workout (438 words, 181 of them "Last time" sentences), the Train tab (more than half is tips), and small sheets with a grey note under the form. The pattern: each screen explains itself in full sentences, the same explanation is repeated on two to five screens, and one thing often has two or three names.

**Rules for all text from now on**

1. Say it once. If a tip is on another screen, delete it here.
2. Number first, sentence last: "+75 g protein", "Last: 62.5 kg × 8, 8, 7, 7".
3. Limits: button 1 to 3 words. Heading up to 4 words, never a sentence. A note is one sentence of up to 12 words, one per card. A message is up to 8 words and says what happened.
4. Do not explain what the screen shows. "How it works" goes behind an info button or a first-time hint.
5. Safety and honesty notes stay in view, in one short sentence: the calorie floor, "estimate", "at least", "not medical advice". Shortened, never removed.
6. One name per thing, one verb per action: Log (food, weight, a workout), Add (inside a sheet), Save (a form), Remove (off a list), Delete (gone for good).
7. No database words on everyday screens (USDA, INDB, IFCT, CSV). Sources live in the food detail and in About.
8. Indian examples (roti, dal, paneer, samosa). One way to write units.

**One name per thing** (the name to keep, then what it replaces)

- **workout**: session
- **programme**: rotation, strength plan, training plan
- **meal plan**: the plan, high-protein plan, plan suggestions
- **Calories**: Energy, Today's budget
- **target** for calories, protein and nutrients; **goal** for weight, steps and water
- **your own targets**: Custom daily targets
- **your foods**: my foods, your own foods
- **Add** for the + menu; **Quick add** only for the calories-only form
- **Add from label**: From label, Create from a label
- **Move** a meal: Time and day
- **reps left**: Reps left in you?, reps in the tank, reps to spare
- **this phone**: this device
- **reached** a target: hit

| # | Screens | Examples of the change | Size |
|---|---|---|---|
| B1 | Today | Remove "Not logged yet" and "Today's budget". "From your meal plan" becomes "Suggested". "Eaten 1,430 of 2,240 kcal" becomes "1,430 of 2,240 kcal eaten". The 6/7 message becomes "6 of the last 7 days logged. A missed day never resets it." | Medium |
| B2 | Log sheet | The + menu is titled "Add". Search rows lose the database tag, and "300 g, as last time" becomes "300 g". "No match. Try fewer words." Shorter source notes. | Medium |
| B3 | Workout in progress | "Last time: 62.5 kg × 8 (2 left), 62.5 kg × 8, 62.5 kg × 7, 62.5 kg × 7. Beat it by one rep on at least one set." becomes "Last: 62.5 kg × 8, 8, 7, 7 (2 reps left)" and "Aim: one more rep on any set". "How to do it" becomes "How to". "Reps left in you?" becomes "Reps left?". | Medium |
| B4 | Train tab and programme editor | "Ringed days are gym days. 2 of 4 sessions done this week." becomes "2 of 4 workouts this week". The tips card closes into one row, "How a workout runs". Shorter editor labels. | Medium |
| B5 | Small sheets (quick add, label, barcode, recipe, save meal, edit food) | One note per sheet at most. "What was it? (optional)" becomes "Name (optional)". The kJ tip shows only for dollars. | Small |
| B6 | Progress, check-in, weight, steps, water | The 7-day average is explained once, not in five places. One wording for each piece of check-in advice. "estimated 1 rep max" is said once in the heading, not on six rows. | Medium |
| B7 | Meals and Shop | The switch reads "Show meal plan on Today". The 51-word vitamins note becomes three short lines. Shop rows read "550 g · Malai paneer, 200 g packs". One price tip, not two. | Medium |
| B8 | Settings, Pro, reminders, welcome | The credits fold into "Food data and credits". "Custom daily targets" becomes "Your own targets". "Your log, weight and workouts stay on this phone." Shorter welcome steps, with the safety note kept in view. | Medium |

Every item lists its exact strings before it is built, and you see before and after screenshots.

## 4. Part C: looks (18 items)

**What the review found.** The app already looks calm and grown-up: warm paper, flat cards, colour only for data, a dark mode that matches. What holds it back is hierarchy, not colour. The food you logged is the smallest, greyest text in the app. The same kind of row is a different size on each tab. Most screens show three or four solid black buttons at once. A number with a label is drawn six different ways. The big moments (welcome, an empty morning, a finished workout) are plain forms with none of the app's own drawings.

**Keep as it is:** the Warm Paper look, dark mode, the calorie ring and its big number, the week strip and the 6/7 pill, the plate drawings, the workout screen's layout and rest bar, the + menu tiles, the chart layout, the sheets, the shopping rows, and today's motion.

**Foundation (do these first, they lift every screen)**

| # | Item | The change | Size |
|---|---|---|---|
| C1 | One type scale | Seven text sizes for the whole app in place of about 25, and three weights. Every list row is 15 px in ink; only its second line is grey. | Medium |
| C2 | One solid button per screen | Solid black only for the main action. A chosen chip becomes a soft outline with a tick. | Medium |
| C3 | One way to show a number | One "number, unit, label" block used on Progress, Meals, Today, welcome, Settings and the food sheets. | Medium |

**Today**

| # | Item | The change | Size |
|---|---|---|---|
| C4 | Today top | One hero card: calories left, the ring, and the three macros under it. Protein shown once, not twice. The second card shrinks to four small rings. | Medium |
| C5 | Today meals | Readable food names (15 px ink). The plate drawing moves to the meal header with the meal total. One action row per meal. | Medium |
| C6 | A quiet morning | With nothing logged: only the meal that fits the clock is open. The others are single rows. No bars full of zeros. | Medium |
| C7 | Weight, steps and water tiles | The same layout for all three. | Small |

**Moments**

| # | Item | The change | Size |
|---|---|---|---|
| C8 | Welcome | A line drawing and a short promise on step 1. Your calorie target appears as a small version of Today's card, with the ring drawing in. | Medium |
| C9 | Finish workout | A drawing with a tick that pops, numbers that roll up, this week's circles, personal bests landing one by one. | Medium |
| C10 | Four more drawings | Shopping before a list, Strength before a workout, a search with no match, a chart on day one. | Medium |

**Getting around**

| # | Item | The change | Size |
|---|---|---|---|
| C11 | Tab bar and header | A soft pill behind the active tab that slides. A hairline under the header once you scroll. | Small |
| C12 | A home for the round + | Dock it in the middle of the tab bar so it stops covering numbers. Needs your call (D9). | Medium |
| C13 | Section labels on every tab | Today's small uppercase labels on Progress, Train, Meals and Settings, so pages read in groups. | Small |
| C14 | One week strip | Today and Train use the same design and order. | Small |
| C15 | Settings rows | Switches become tidy list rows. A quieter About. | Medium |

**Polish**

| # | Item | The change | Size |
|---|---|---|---|
| C16 | Sets as chips | Past workouts and "last time" show sets as small chips ("62.5 × 8") instead of a sentence. | Medium |
| C17 | Strength list | Trend lines with an end dot. "+6.3 kg in 5 weeks" or "steady". | Small |
| C18 | Exercise photos | Warm black and white to sit with the paper look; the video stays in colour. Optional (D12). | Small |

All of it stays inside the Warm Paper rules: existing colours only, original drawings, motion within 300 ms.

## 5. Part D: later (from the audit, not scheduled)

Good ideas the audit confirmed but ranked below the above. We can pull any of them forward.

- **Logging:** go to any older day from Today, "Copy instead" when moving a meal, quick add straight from "no match", an "added" state on search rows, order foods by a nutrient.
- **Training:** list your own exercises, open a done day from the Train week strip, compact finished exercise cards, choose which lifts show under Strength, a lift history sheet, a simpler programme editor.
- **Progress:** open a day from a chart bar, goal date beside the chart.
- **Settings and welcome:** button groups in place of the Activity and Pace dropdowns, a "Daily goals" card, height in feet and inches, regrouped Settings.
- **Shop:** pantry items grouped, one-line "Add item", cards per store.
- **Everywhere:** every control at least 44 px to tap, tap the current tab to scroll to the top, proper headings for screen readers, empty states with an action.
- **Dollars only (after the India launch):** three shopping bugs in the Australian plan.

## 6. Part E: launch work (unchanged)

1. Google sign-in and cloud sync (Supabase, Mumbai), with account deletion.
2. Google Play release: signing, store listing, declarations, real-phone tests, then the 14-day closed test with 12 testers.
3. Store assets with the name Cals and Reps: icon, splash, feature graphic.
4. The name of the paid AI tier, then its strings and the server message. Yours to decide; I will remind you tomorrow.

**Only you can do:** the release signing key and four GitHub secrets, the Sentry token, written permission for the Indian Nutrient Databank, a real meal photo for the AI test set, the repo description and social preview, and deleting the old `audit/*` branches on GitHub.

## 7. Suggested order

1. **Part A** in the order listed (A1 to A9), then A10. These are bugs and daily friction.
2. **Part B** in the order listed. Daily screens first.
3. **Part C**: C1, C2, C3 first, then Today (C4 to C7), then the moments (C8 to C10), then the rest.
4. One Android check after each part, and I send you the test app when you ask for it.

Where two items touch the same lines I build them back to back: A2 then B1 then C4 and C5 (Today), B3 then C16 (last time lines), A3 then C13 (spacing).

## 8. Your decisions

My pick is in brackets. "Yes to all" accepts every pick. The first six I asked earlier today.

**Answered 13 December 2026: "Yes to all".** Every pick below is accepted (D9 dock the + in the tab bar, D10 fold the other meals every morning, D11 calories eaten in the ring, D12 try warm black and white photos, D13 the last seven days on both strips, D14 the drawing on step 1; D23 keep, D24 wait). Sign-in will be Google, built once the app works fully and the UI and UX are finished.

**Needed soon**

- **D1. Sex at sign-up** needs a tap instead of starting on Male. (Yes)
- **D2. Crash reports:** ask once during set-up instead of on by default. (Yes)
- **D3. Undo** button on the bottom message after one-tap actions. (Yes; it changes the "messages never take taps" rule)
- **D4. Closing "Edit food" with unsaved changes** asks "Discard changes?". (Yes)
- **D5. Dollars** change prices only, not the meal plan, until Australia. (Yes)
- **D6. "Send list"** button on the shopping list. (Yes)
- **D7. Meal actions:** "Move" and "Save as meal" go behind one "More" button per meal. Each food stays one tap from change; moving a whole meal becomes two taps. (Yes)
- **D8. Chosen chips** become a soft outline with a tick, so only the main button is solid black. (Yes)

**Needed when we reach the item**

- **D9. The round +:** dock it in the tab bar (my pick), or keep it floating and slide it away while you scroll.
- **D10. A quiet morning:** fold the other meals every morning (my pick), or only on the first day.
- **D11. Calorie ring centre:** show calories eaten (my pick), or keep the percentage.
- **D12. Exercise photos** in warm black and white. (Try it; easy to undo)
- **D13. Week strip order** on Today and Train: the last seven days on both (my pick), or Monday to Sunday on both.
- **D14. Welcome:** the drawing sits on step 1 with no extra tap (my pick), or a separate first screen.
- **D15. Reading cards** ("How each session runs", "About these numbers", "Sunday prep") close into rows that open on tap. (Yes)
- **D16. Today's workout card** moves up to sit right after the meals. (Yes)
- **D17. "Most used"** in the log sheet is ranked for the meal being logged. (Yes)
- **D18. Averages** on Progress and the food log leave out today's unfinished day, as the weekly check-in does. (Yes)
- **D19. Meals tab:** your own saved meals first when plan suggestions are off. (Yes; since 25 December they are the Saved part of Meals, and nothing is planned until someone starts a plan)
- **D20. The weekly check-in** also shows on Today when it has advice. (Yes; needs a small change to saved data, with a test)
- **D21. An empty workout started off the programme** does not move the rotation, and finishing it offers "Save as a workout". (Yes)
- **D22. The log sheet's search box** takes focus only when opened from "Search food". (Yes, after you check on your phone whether the keyboard pops up on open today)
- **D23. "Reps left?"** stays after every set and stays optional, because the advice for next time uses every set. (Keep)
- **D24. The Pro card** in Settings and its colour wait for the tier's name. (Wait)

## 9. How each item is built

- One item, one pull request, on its own branch from `main`.
- Test first, then the type check, lint, all tests and the build.
- The real flow walked at 360 and 393 px, in light and dark, and at 150% text, and the screenshots looked at before the pull request opens.
- Merged only when "test-and-build" and "Build installable test app" are green.
- English only, no em dashes, no secrets, the app id never changes, no new health permissions.
