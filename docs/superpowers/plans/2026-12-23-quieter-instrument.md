# A quieter instrument: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Take out what makes the app look like other apps (rainbow glow, lime-filled buttons, coloured haze, card upon card) and add a few exact, useful details that belong only to it (the plates on the bar, a marked gauge, the goal in the weight line).

**Architecture:** Mostly tokens and rules in `src/styles.css`, with small, tested functions in the view helpers (`todaybits.ts`, `plates.ts`, `quick.ts`, `statblock.ts`). No new library, no new font, no change to saved data. Every task leaves a working app.

**Tech Stack:** Vanilla TypeScript, Vite 8, Vitest, Playwright for pictures.

**Spec:** the three reviews the owner passed on (23 December 2026, by Kimi, ChatGPT and Gemini), judged in “What the reviews say” below. Where a review and `AGENTS.md` disagree, `AGENTS.md` wins unless this plan says otherwise.

## What the reviews say, and what comes of it

Kimi looked at the version before Red Hat (`e4afd7d`), ChatGPT and Gemini at `496f206`, which looks like today's. K, C and G say who asked for it.

| Idea | Who | Decision |
|---|---|---|
| Replace the rainbow glow while the AI reads by one scan line and a plain dark pill | K C G | Task 1 |
| Lime as a signal, not a surface: cream main buttons in dark mode, workout days as rings | K C G | Task 2 |
| No glossy top half on buttons | K C G | Task 2 |
| Glass: less colour, lens at the rim only, denser tab bar, weaker background colours | K C G | Task 3 |
| Weight, steps and water as one card with hairlines | K C G | Task 4 |
| Weight line with goal line, soft fill, ringed last point | K C G | Task 5 |
| + menu: search first, scan beside it, then a list with today's values | K C G | Task 6 |
| 1 week, 1 month, 3 months as quiet words in the card's head; other days step back while dragging | K C G | Task 7 |
| Current exercise without the hard frame, done sets quieter, tick drawn by a stroke | K C G | Task 8 |
| Slim rest bar with a thin line on top | K C G | Task 9 |
| Plates drawn on the bar | K C G | Task 10 |
| Gauge: longer quarter ticks, a marker at the current place | K C G | Task 11 |
| Unboxed line marks in place of the little meal pictures | K | Task 12: they are the last coloured squares left |
| Quieter numbers in “Your week” and “Weigh-ins” | C G | Task 13 |
| Digits roll one after the other; one pass of light when protein reaches its target | K C (light: K C G) | Task 14 |

**Not taken, and why**

- Everything about Archivo's widths (K): the font is gone.
- A coloured stripe down the left of the current exercise (K C G): it is the best-known mark of a generated design (`edge-stripe`). The card gets a raised tone and the word “Now” where “Done” stands later.
- Taking the glass or the lens away: the owner asked for it on 21 December. It gets calmer, not removed.
- Background light by the time of day (K): two phones would never look the same, which is what the owner complained about.
- The page sliding sideways between tabs (K, partly G) and shrinking behind a sheet (K): C and G advise against one or both, and old phones pay for it.
- “Checking amounts…”, “Almost ready…” (K G): the app does not know that. It says what is true.
- A pulse in the last seconds of a rest (K G): only loading loops. The clock changes colour instead.
- A dial that fills on the welcome, a filled icon on the open tab (K only): the welcome already has its ring on the last step, and the open tab is marked twice.
- Groceries and Settings as lists with hairlines (C G): they are that already.

## Global Constraints

- Red Hat Display and Text only; weights 400, 500, 600; sizes only from the nine `--fs-*` tokens; line heights 1, 1.1, 1.25, 1.4, 1.5.
- Colours only from tokens in `:root`, each with a light and a dark value, and also in the three fallback blocks for browsers without `light-dark()`.
- Every transition and animation ends within 300 ms, delays included. Only loading indicators loop. Reduced motion turns all of it off.
- Text contrast 4.5 to 1, marks and edges of controls 3 to 1. Every control reaches 48 px to tap.
- 320 px wide to a tablet, text up to 2 times, Chrome 80 and iOS 15 upwards. No `:where()`, no `:is()`, no list in `:not()`, no look-behind; a row's `gap` stands in the rule that says `display:flex`; no `aspect-ratio` without a fallback.
- Plain English, sentence case, no em dash, no middle dot, no exclamation mark, printed marks (’ “ ” … –).
- A number, a drawing or a label stands once in a card. A button that is only a word is underlined, or stands in a cell of its own.
- Light mode keeps its black buttons with lime words: all three reviewers like it as it is.
- No change to `State`, sync or the server.

## Review Focus

1. Text at 2 times on a 320 px page: the list in the + menu, the range words beside “Trends”, the rest bar. Nothing cut, nothing broken inside a word. (Tasks 6, 7, 9)
2. A new phone with nothing logged: no weight line, no values in the + menu, a gauge at 0 without a marker, no plates under an empty box. (Tasks 5, 6, 10, 11)
3. The day goes over its target: the marker and the long ticks during and after the red moment. (Task 11)
4. Odd loads: under the bar, 61 kg, 300 kg, a weight still being typed. (Task 10)
5. Another day on screen: the values in the + menu belong to that day, not to today. (Task 6)

---

### Task 1: One scan line while the AI reads

**Files:** Modify `index.html` (drop `.aura`), `src/glass.ts` (drop `aura()`), `src/views/ai.ts`, `src/styles.css`. Test: `tests/glass.test.ts`, `tests/motion.test.ts`, `tests/aisheet.test.ts`.

**Interfaces:** Produces `waitWords(from: 'describe' | 'photo', slow: boolean): string` and `SLOW_MS = 8000` in `src/views/ai.ts`.

- [x] **Step 1: failing tests**

```ts
// glass.test.ts, replacing "while the AI reads"
expect(html).not.toContain('class="aura"');
expect(css).not.toMatch(/conic-gradient|@property --aura|\.tpill::before/);
expect(rule('.tpill')).toMatch(/background:var\(--pillbg\)/);          // one dark in both modes
expect(rule('.aithumb i')).toMatch(/border-bottom:1\.5px solid var\(--eaten\)/);
expect(rule('.aithumb i')).toMatch(/animation:scan [\d.]+s [^;]*infinite/);
// motion.test.ts: the only loops
expect(d.v, d.sel).toMatch(/^(sweep|scan|scanx|dots)\b/);
// aisheet.test.ts
expect(waitWords('photo', false)).toBe('Reading your photo');
expect(waitWords('describe', false)).toBe('Reading your meal');
expect(waitWords('photo', true)).toBe('Still reading');
```
And one with fake timers: the sheet says “Still reading” 8 s after the question was sent, not at 7.9 s, and never after the answer is in.

- [x] **Step 2:** `npx vitest run --dir tests glass motion aisheet`, expected: these fail, the rest pass.
- [x] **Step 3:** Implement. Photo: a 1.5 px line in `--eaten` with a short fade above it goes down the picture and up again (`transform` only, 1.8 s, alternate). Typed meal: the same line stands upright and passes over the quoted words from left to right. The pill is matte: no gradient, no floor of colour, its three dots stay. With reduced motion the line is not drawn.
- [x] **Step 4:** Same command, expected: PASS. Then the pictures `aiwait` and `aiphoto`, dark and light.
- [x] **Step 5:** Commit: “While the AI reads: one scan line instead of a rainbow”.

### Task 2: Lime is a signal, not a surface

**Files:** Modify `src/styles.css`. Test: `tests/design.test.ts`, `tests/secondlook.test.ts`.

**Interfaces:** Produces tokens `--btn` / `--btn-ink`: light `#141513` / `#D4FF3A`, dark `#F1EEE5` / `#141513` (the calorie card's own cream).

- [x] **Step 1: failing tests**

```ts
for (const s of ['.btn', '.savebtn.dirty', '.qask', '.akgo', '.wk button.now']) expect(rule(s), s).toMatch(/background:var\(--btn\)/);
expect(rule('.tabs .add')).toMatch(/background:var\(--acc\)/);         // the one lime control
expect(rule('.tw .r.did')).not.toMatch(/background:var\(--okc\)/);     // a ring and a tick
expect(css).not.toMatch(/\.btn[^{]*\{background-image:linear-gradient/); // no gloss
expect(css.match(/--btn:#F1EEE5/g)!.length).toBe(2);                   // both dark fallbacks
expect(contrast('#141513', '#F1EEE5')).toBeGreaterThan(12);
```

- [x] **Step 2:** run, expected FAIL. **Step 3:** implement: also `.player.draw .pb svg`; `.plnow` takes the look of `.tgt.ok`; the edge of buttons is one 1 px line of light along the top and a small shadow under them. **Step 4:** PASS, pictures `today`, `train`, `addai`, `welcome`, `trends` in both modes.
- [x] **Step 5:** Commit: “Lime for what is reached and for the +, cream for the main button in dark mode”.

### Task 3: Calmer glass and background

**Files:** Modify `src/styles.css`, `src/glass.ts` (`lensFor`). Test: `tests/glass.test.ts`, `tests/design.test.ts`.

- [x] **Step 1: failing tests**

```ts
expect(lensFor(66)).toEqual({ bezel: 15, scale: 53 });                 // the rim only: the words lie on a calm patch
expect(lensFor(40).scale).toBeLessThan(lensFor(66).scale);
for (const m of css.matchAll(/saturate\((\d+)%\)/g)) expect(+m[1]).toBeLessThanOrEqual(130);
const wash = [...rule('body::before').matchAll(/var\(--(?:eaten|fat|pro)\) (\d+)%/g)].map((m) => +m[1]);
expect(Math.max(...wash)).toBeLessThanOrEqual(7);
```

- [x] **Step 2:** FAIL. **Step 3:** `lensFor(h) = { bezel: round(min(16, h * .23)), scale: round(min(60, h * .8)) }`; blur saturation 130%; the tab bar's fill `.76` light and `.82` dark; the three washes at most 7%. **Step 4:** PASS; pictures `today`, `train2`, `progress` at 2.6 times sharpness, the bar over text and over the calorie card.
- [x] **Step 5:** Commit: “Calmer glass: the lens at the rim, half the colour behind the page”.

### Task 4: Weight, steps and water in one card

**Files:** Modify `src/views/today.ts` (`habitTiles`), `src/styles.css`. Test: `tests/today.test.ts`, `tests/todaynumbers.test.ts`, `tests/firstread.test.ts`.

**Interfaces:** Produces the markup `<section class="card led">` with rows `.lrow`; each row is one button (`data-act` `wopen`, `stopen`, `h2oopen`, as today) that ends in the arrow `svg.go`; water keeps its three quick buttons under its row.

- [x] **Step 1: failing tests:** one `class="card led"`, three `.lrow`, no `.tplus`; each row's button holds its name, its number and its context; the three `data-act` once each; `+ Glass`, `+ Bottle` and `−` unchanged; hairline between rows (`.lrow+.lrow{border-top:1px solid var(--line)}`).
- [x] **Step 2:** FAIL. **Step 3:** implement: name 15 px/500, number 22 px in the display cut, context in small print, the line or bar in the right 40%, large text puts it under the number. **Step 4:** PASS; pictures `tiles` at 320, 360, 412 and at 1.3 and 2 times text.
- [x] **Step 5:** Commit: “Weight, steps and water in one card with hairlines”.

### Task 5: The weight line knows the goal

**Files:** Modify `src/views/todaybits.ts`, `src/views/today.ts`, `src/styles.css`. Test: `tests/today.test.ts`.

**Interfaces:** Produces `weightSpark(vals: number[], goal: number): { line: string; area: string; end: [number, number]; goal: number | null } | null` (box 100 by 36; `end` and `goal` in per cent of the box from the top left). Replaces `sparkPath` if nothing else uses it.

- [x] **Step 1: failing tests**

```ts
expect(weightSpark([80], 75)).toBeNull();
expect(weightSpark([86, 85, 84.5], 78)!.goal).toBeNull();              // far off: no line that would lie
const near = weightSpark([79.4, 79, 78.6], 78)!;
expect(near.goal!).toBeGreaterThan(near.end[1]);                       // lower on the screen than today
expect(near.goal!).toBeLessThanOrEqual(96);
expect(weightSpark([80, 80, 80], 70)!.end).toEqual([100, 50]);         // a flat week is a flat line
```

- [x] **Step 2:** FAIL. **Step 3:** the goal joins the scale only when it is at most 1.5 kg, or the line's own height, from the nearest weigh-in. Dashed in `--mute`; a fill that fades to nothing; the last point is a ring with a dot, drawn as an element of its own so the stretched picture does not squash it. **Step 4:** PASS, pictures with a goal near and far.
- [x] **Step 5:** Commit: “The weight line shows the goal once it is near, and where you are now”.

### Task 6: The + menu, search first and then a list

**Files:** Modify `src/views/quick.ts`, `src/styles.css`. Test: `tests/loglayout.test.ts`, `tests/move.test.ts`, `tests/tidy.test.ts`, `tests/iphone.test.ts`, `tests/secondlook.test.ts`.

**Interfaces:** Consumes `--btn` (Task 2). Produces `quickLines(d: string): { act: string; name: string; value: string; icon: string }[]`, exported for tests.

- [x] **Step 1: failing tests**

```ts
// a day with 84.5 kg, 1,750 ml and 7,820 steps, next workout Upper body A
expect(quickLines(T).map((l) => [l.act, l.name, l.value])).toEqual([
  ['qweight', 'Log weight', '84.5 kg'], ['qwater', 'Log water', '1.75 L'], ['qsteps', 'Log steps', '7,820'],
  ['qtrain', 'Start workout', 'Upper body A'], ['qactivity', 'Log an activity', 'Walk, run or sport']]);
expect(quickLines(YESTERDAY_EMPTY).slice(0, 3).map((l) => l.value)).toEqual(['', '', '']);
// a walker has no workout line; an open workout reads "Open workout" with its own name
expect(sheet).toMatch(/class="qtop".*data-act="qsearch".*data-act="qscan".*class="card qlist"/s);
```

- [x] **Step 2:** FAIL. **Step 3:** implement. Without AI, Search food is the one filled button; with AI, “What did you eat?” is, and search and scan are two plain cards under it. The list is one card with hairlines, 56 px a row, icon, name, value in grey, arrow; the value goes under the name when both do not fit. The tiles' own bounce goes: they arrive with the sheet. **Step 4:** PASS; pictures `add`, `addai` at 320 and 412, and at 2 times text.
- [x] **Step 5:** Commit: “The + menu: search first, then a list with the day's own numbers”.

### Task 7: How far back, in quiet words

**Files:** Modify `src/views/statblock.ts` (`rangeSeg`), `src/views/progress.ts`, `src/views/today.ts` (`trendCard`), `src/styles.css`. Test: `tests/statblock.test.ts`, `tests/trends*.test.ts`, `tests/tap.test.ts`.

**Interfaces:** `rangeSeg(act: string, days: number): string` keeps its signature and returns `<div class="rng" role="group" aria-label="How far back">` with three buttons.

- [x] **Step 1: failing tests:** `rangeSeg('trange', 30)` holds `class="rng"`, not `class="seg"`, the three words, one `aria-pressed="true"`; on Progress it stands in the same row as `<h2>Trends</h2>` (`.trow`); `.rng button` is in the `tap48` list; the chosen one is underlined 2 px in ink and not only by colour; while a day is picked the chart has the class `picked` and its bar `on`, and `.picked .tbar{opacity:.4}` leaves `.on` at 1.
- [x] **Step 2:** FAIL. **Step 3:** implement; the same control heads the chart of the Macros and Nutrients sheets. The guide line and the instant drag stay as they are. **Step 4:** PASS; pictures `trends`, `nutri`, a picked day of Calories, 320 px at 2 times text.
- [x] **Step 5:** Commit: “How far back a chart looks: three quiet words in its head”.

### Task 8: The exercise to do now

**Files:** Modify `src/views/train.ts` (`exCard`), `src/styles.css`. Test: `tests/trainwords.test.ts`, `tests/design.test.ts`, `tests/motion.test.ts`.

- [x] **Step 1: failing tests:** `.ex.cur` has no `0 0 0 1.5px` ring and its own background `var(--up)`; the current card says `<span class="tgt now">Now</span>` where a finished one says Done, and says it once to a screen reader; `.set.done input` uses `var(--mute)`; `.chk.just svg path` draws with `stroke-dasharray:15` in at most 220 ms; the small picture has a hairline inside.
- [x] **Step 2:** FAIL. **Step 3:** implement: `--up` is `#FFFFFF` light, `#232527` dark. **Step 4:** PASS; pictures `workout`, `workout2` in both modes.
- [x] **Step 5:** Commit: “The exercise to do now stands out by its tone and a word, not by a frame”.

### Task 9: A slim rest bar

**Files:** Modify `src/styles.css`, `src/views/train.ts` (`drawRest`). Test: `tests/barclear.test.ts`, `tests/design.test.ts`, `tests/secondlook.test.ts`.

- [x] **Step 1: failing tests:** `--rest-h` is 56 px; `.rbar` is 2 px high along the top in lime on the dark bar in both modes; the buttons have no fill of their own and stand in cells parted by hairlines, 48 px to tap; the bar gets the class `last` from 5 s left to 1, and only then `.rest.last b` is lime; the name of the next exercise still has up to three lines; the large-text layout keeps its two rows.
- [x] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS; pictures `workout2` at 320, 412 and 2 times text; a message over the bar.
- [x] **Step 5:** Commit: “A slim rest bar with its time along the top edge”.

### Task 10: The plates on the bar

**Files:** Modify `src/plates.ts`, `src/views/train.ts` (`plateLine`, `paintPlates`), `src/styles.css`. Test: `tests/plates.test.ts`, `tests/trainsmall.test.ts`.

**Interfaces:** Produces `plateArt(side: number[], before?: number[]): string`: one `<i class="pl" style="--h:…">` per plate, biggest first, with its weight on it; plates not in `before` also have the class `new`. Empty for no plates, and for more than 8.

- [x] **Step 1: failing tests**

```ts
expect(plateArt([20, 1.25]).match(/class="pl"/g)).toHaveLength(2);
expect(plateArt([20, 1.25])).toMatch(/>20<.*>1\.25</s);
expect(plateArt([])).toBe('');
expect(plateArt(plates(400)!.side)).toBe('');                          // more than 8 a side: the words alone
expect(plateArt([20, 2.5], [20]).match(/class="pl new"/g)).toHaveLength(1);
expect(heights([25, 20, 15, 10, 5, 2.5, 1.25])).toEqual([...heights([25, 20, 15, 10, 5, 2.5, 1.25])].sort((a, b) => b - a));
```
And in the workout: 61 kg shows the plates and says what they cannot make; under 20 kg only the words; typing a new weight updates the drawing; a screen reader hears the sentence once and none of the drawing.

- [x] **Step 2:** FAIL. **Step 3:** implement: the end of a bar, a collar, then the plates in two tones of the panel colour, their weight written along them; heights 52 to 28 px; a new plate slides on in 180 ms with a lime tint that fades. The words beside it are only “Each side of a 20 kg bar”, since the numbers stand on the plates. **Step 4:** PASS; pictures at 62.5, 100, 180 and 61 kg, at 320 px and 2 times text.
- [x] **Step 5:** Commit: “The plates for the next set, drawn on the bar”.

### Task 11: The gauge reads like an instrument

**Files:** Modify `src/views/todaybits.ts` (`calArcs`), `src/views/today.ts` (`heroHtml`), `src/styles.css`. Test: `tests/today.test.ts`, `tests/crossing.test.ts`.

**Interfaces:** `calArcs(eaten, target)` also returns `turn: string`, the marker's angle in degrees (`'0'` to `'360'`), and `mark: boolean` (false at 0 and over the target).

- [x] **Step 1: failing tests:** `calArcs(1120, 2240)` gives `turn: '180'`, `mark: true`; `calArcs(0, 2240).mark` and `calArcs(2300, 2240).mark` are false; the mask has a second circle with 4 ticks, 17 px long against 12; a tick stands at 12 o'clock; the marker has the arcs' own 300 ms transition; it is not drawn while `.cross` plays.
- [x] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS; pictures at 0, 3%, 64%, 99% and 118%, and the crossing frame by frame.
- [x] **Step 5:** Commit: “The calorie gauge: long ticks at the quarters and a marker where you are”.

### Task 12: Meal marks as line drawings

**Files:** Modify `src/views/today.ts` (`PLATES`, `plate`, `thumb`), `src/views/meals.ts`, `src/styles.css`. Test: `tests/design.test.ts`, `tests/secondlook.test.ts`.

- [x] **Step 1: failing tests:** each of the four meals has an original mark of one stroke width in `currentColor`; `src/views/today.ts` holds no colour code any more; `.mthumb` has no background.
- [x] **Step 2:** FAIL. **Step 3:** chai glass (breakfast), thali with three bowls (lunch), samosa (snacks), handi with a lid (dinner), 24 px, stroke 1.8 as the tab icons. **Step 4:** PASS; pictures `today2`, `meals2` in both modes.
- [x] **Step 5:** Commit: “Four small line drawings for the meals, without a box”.

### Task 13: One leading number on a screen

**Files:** Modify `src/views/statblock.ts`, `src/views/checkin.ts`, `src/views/progress.ts`, `src/styles.css`. Test: `tests/statblock.test.ts`, `tests/type.test.ts`.

**Interfaces:** `statGrid(blocks, cols, quiet = false)`: `quiet` adds the class `q`, whose numbers are 22 px instead of 32.

- [x] **Step 1: failing tests:** “Your week” and “Weigh-ins” are quiet, “All 4 meals together” is not; `.sbg.q .stb b` uses `--fs-head`.
- [x] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS; picture `progress`. **Step 5:** Commit: “On Progress the weight leads, the week's numbers step back”.

### Task 14: Two small movements

**Files:** Modify `src/styles.css`, `src/views/today.ts`. Test: `tests/motion.test.ts`, `tests/today.test.ts`.

- [x] **Step 1: failing tests:** the digit columns start 0, 18, 36 and 54 ms apart from the right and end within 300 ms; the calorie card gets the class `glint` once, when protein reaches its target on today's screen, not on a day that had it already, not on another day, not while the day goes over; the light lasts 280 ms and takes no tap.
- [x] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** Commit: “Digits roll one after the other, and the calorie card catches the light when protein is reached”.

### Task 15: Look at all of it, and write it down

- [x] **Step 1:** every screen at 320, 360 and 412 px, dark and light, and at 1.3 and 2 times text; the accessibility scan on each. Expected: 0 violations, nothing cut, nothing wider than the page.
- [x] **Step 2:** Chrome 80, 84 and 104, and Safari's engine of about iOS 15, 17 and 26: Today, the + menu, a workout with the rest bar, Progress, the AI waiting. Expected: the same layout, no error.
- [x] **Step 3:** `unslop-anything` detector on `src`, and a fresh look at the new pictures. Expected: no new hit.
- [x] **Step 4:** `AGENTS.md` (Look, Motion, the parts named above) and the notes in `docs/NEXT.md`; retake `docs/screenshots` and `docs/screenshots/india`.
- [x] **Step 5:** whole check (`npm run lint`, `npm test`, `npm run build`), push the work branch, run the Android device check once. Expected: green on Android 15 and 16.
- [x] **Step 6:** before and after pictures side by side for the owner, in dark mode at their phone's size, and the question about main.

## What came out differently

Worked through on 23 December 2026. Where the code differs from a task above, the code is right, for these reasons:

- **Task 1.** The line goes one way and fades at the end: going back up, its trail would run ahead of it. It is lime, the colour of progress. In the red of calories it looked as if something was wrong with the words under it.
- **Task 6.** The two rows of buttons are one grid, so that both are parted at one place.
- **Task 8.** A ticked set and a thing bought are a ring with a tick, not a full disc, and in a workout the ring is fainter than its tick. The card at the top says "Exercise 1 of 7: Barbell bench press": with "Up next" there, "Now" on the card and "Next" in the rest bar, one exercise had three words.
- **Task 9.** The bar is 54 px high: buttons of 48 px and 3 px on either side. When the rest is over it says 0:00, not "Go", which looked like a button.
- **Task 10.** The numbers are not on the plates, where they lay on their side, but in the words beside the bar: "20 + 1.25 kg on each side of the 20 kg bar". The bar is drawn with no weight on it too, so that typing one moves nothing. A new plate has no lime tint.
- **Task 11.** The gap between eaten and left is gone and the arcs begin half a tick before the top, so that all 48 ticks are there and one stands at 12 o'clock.
- **Task 12.** Lunch is a plate with a roti and two bowls. Three bowls were too small to see, and two over a line made a face.
- **Task 15.** Older faults found by looking, and put right here: the line under a word on iOS 15, a date that broke before its year, the AI's waiting screen scrolled past its words, the numbers of the week and of the charts at twice the text, the date under "Today" on a 412 px phone on Wednesdays.
