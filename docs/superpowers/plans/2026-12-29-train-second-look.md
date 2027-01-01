# Train, a second look: what is fixed and what the owner decides

From a plan the owner gave on 29 December 2026 (“Fix these issues”). Its base was main at 9eb3bfa. Build only the parts of “Look” and “Decisions” that the owner picked.

## Fixed

1. A typed line with a slip (“bench 400 3x8”) is asked about before it is logged, as in a workout.
2. A line on the way (“bench 40”) finds the exercise and says what is missing. It said “No exercise”.
3. A typed line works for an earlier day.
4. On the website without a signal, a picture that did not come leaves its place empty.
5. “10 minutes, about”, “Save to My workouts”, “about” beside every calorie number that was worked out, what was done today at 200% text on 320 px, and the picture of the next workout above its name at large text.

## Decisions

None of the four has been decided. On 30 December 2026 the owner named the fixes and the look only.

- **D1. Minutes of a workout.** `timeOf()` in `src/session.ts` believes the clock only between 0.6 and 1.5 times what the ticked sets need. A real workout of 52 minutes with 8 sets shows “about 25 min”, and fewer calories. Recommended: believe it up to 2.5 times the need, or the need and 30 minutes, whichever is more, and never over 3 hours.
- **D2. Days narrower than 48 px.** Month 41 px, week 39 px; 36 and 33 px at 320 px. Seven in a row cannot reach 48 px at 320 px. Recommended: write the exception into `docs/rules/design.md`, or take the calendar button out of the week, which gives each day 5 px.
- **D3. The server function still reads workouts** (`supabase/functions/ai-food/workout.ts` and `index.ts`), which the app no longer asks for. Recommended: take it out of the repository, and out of the live function only with the owner's yes.
- **D4. A set ticked with nothing typed counts the grey numbers.** Look 2 makes that visible. The owner may want more.

## Look

**Built on 30 December 2026: 1, 2, 3, 4, 7, 8 and 9** (owner: “yes, put the fixes on main and build the look changes”). 5 and 6 were not recommended, because they change the pictures the owner had just approved, and are not built. What differs from the text: the stage uses the whole width of its band in place of a square of 150 px; the row of what was done today lights up when the sheet of a finished workout is closed, because that sheet lies over it; the names of the workouts of a day keep the size every title of a card has.

Only tokens of `src/styles.css`, no new colours. Each has to hold at 320 px, at 200% text, in dark and light, in Chrome 80 and Safari 15. Motion under 300 ms, never in the way of a tap, off with Reduce motion.

1. **Shorter stage** (small). In the open exercise card the 3D stage is 290 px tall and pushes the first set off a screen of 360 by 760 (first tick at y 794). `.exstage .manbox` max-width from `min(100%,290px)` to `min(100%,150px)`, the dark band still full width, the 48 px zoom button stays, a tap on the figure zooms too. Hide “Up next” in the progress card (`.sprog small`) when it names the open card. Aim: first tick at y 632 or less, above the tab bar at y 683. The canvas has to be sharp at the new size (`src/views/moveman.ts`).
2. **Suggested, typed, done** (small). An input gets the class `sug` while its value was filled in by the app and nothing was typed in it; kept in memory for each session, exercise, row and field, never saved. `.set:not(.done) input.sug`: colour `--mute`, weight `--wt`, a dashed border in today's border colour; placeholders the same. `.set.done input`: background `--panel`, no border, weight `--wb`. `.done>.chk`: background `--acc`, tick `--acc-ink`. Background and border change in 180 ms `--out`; the tick keeps its 220 ms. No new tap.
3. **The card of a day, workout by workout** (medium). `dayCard()` in `src/views/trainhome.ts`. With more than one workout, each has a row: its name in `--wb`, “11 sets, about 30 min” in `--mute` at `--fs-note`, and a ghost “Edit” at the right (48 px, spoken “Edit <workout>”, `data-act="pastw"`). Then its exercises. A line of 1 px in `--rule` between them; `.dparts` goes. With one workout the card stays, with one “Edit” beside the totals. `tests/trainday.test.ts` changes with it.
4. **One row of actions** (small). In `src/views/train.ts`, “Add set” and the two links (How to, Change) in one row, columns 1.35fr 1fr 1fr, gap 8 px, all `.ghost`, 48 px high, the spoken names as they are. Under each other at `.bigtext`.
5. **One style of picture** (large). The small pictures of exercises are grey figures on black at 44 px. Made again with a clear ground, on `--panel` (`--panel2` in dark), 56 px, corners `--ri`. In “Log a workout of your plan” (`src/views/traindays.ts`) the cover of the workout (`coverUrl()`, on its own ground, 72 by 56 px) in place of the two lime bodies. Watch the size of the download.
6. **Lower tiles for the kinds** (medium). `.wtile` 104 px high in place of 124%; picture at the right, 58% wide, at 50% 16%; the ground fades left to right, `linear-gradient(90deg,var(--g) 30%,transparent 78%)`; name and count at the lower left. The first page gets 284 px shorter at 360 px. Look at all six pictures for both coaches, and at `tests/covers.test.ts`.
7. **“Done today” arrives** (small). Within one second of a typed line or a finished workout `.tdone` plays once: from `--jar` to `--card` in 240 ms `--out`, and the tick is drawn (`stroke-dashoffset` 30 to 0) in 240 ms.
8. **Facts in a line** (small). In the sheet of a workout one line, “15 min, at home, 9 sets, about 50 kcal”, in `--mute`, in place of the four pills (`ul.wfact`).
9. **Weeks without a set** (small). In “Sets a week” (`.w8`) a week without sets gets a class: aligned to the bottom, 8 px high, in `--track`. The spoken summary stays.
