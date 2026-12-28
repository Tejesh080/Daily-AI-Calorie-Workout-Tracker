# Train 2: something to do today. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Whoever opens Train finds a workout that fits the time, the place and the things they have, and logs it with fewer taps.

**Architecture:** Three small rule files without a screen (`src/gear.ts`, `src/measure.ts`, `src/ideas.ts`) over the facts of Part 1, then one sheet and one card. An idea becomes an ordinary `Session` with its own `plan` and `name`, so the workout screen, the history and the muscles work with it unchanged.

**Tech Stack:** TypeScript strict, Vitest. No new package, no server.

**Spec:** `docs/superpowers/specs/2026-12-28-train-better-design.md`, Part 2 and “Measuring out a workout”.

## Global Constraints

Those of `2026-12-28-train-1-show.md` hold word for word. In addition:

- Needs Part 1, tasks 1 to 4 (`Gear`, `GEAR`, `factsOf`, `LIB` with 74 exercises, `moveThumb`) and task 6 (`burnAhead`, `burnText`).
- An idea never changes the person's plan, and `nextDay()` stays where it was: its `Session.day` is `'idea'`, which is in no plan.
- A weight is never made up here. It comes from `lastSets()`, as in `startSession()`.

## Review Focus

1. A workout is already running when an idea is started: the running one is not lost; the sheet offers “Go on with <name>”. (Task 3)
2. Everything on the list of things is switched off: ideas with own weight stay, and the list is never empty. (Task 3)
3. A tick on an empty set for an exercise never done before: no numbers are made up, the app asks as it does today. (Task 4)
4. “60 8 8 7”, “60x8,8”, “60 kg 8 reps 3 sets”, “22.5 kg 10/10/9”, Hindi digits, rubbish: read right or refused with an example, never half taken. (Task 4)
5. An old save, or one from another phone, with a thing the app does not know in `prefs.gear`: it is dropped and the rest is kept. (Task 1)

---

### Task 1: What you have (`src/gear.ts`)

**Files:** Create `src/gear.ts`, `tests/gear.test.ts`. Modify `src/state.ts` (`prefs.gear?: Gear[]`, `cleanPrefs()`), `src/views/train.ts` (`exchangeSheet`), `src/views/settings.ts` (a row “What you have” in the part about training).

**Interfaces:** consumes `Gear`, `GEAR`, `factsOf`. Produces:

```ts
export const GEAR_NAME: Record<Gear, string>; // Dumbbells, Barbell, Bench, Cable machine, Gym machines, Pull-up bar, Resistance band, Kettlebell, Chair or step
export const gearNow: () => Gear[];           // S.prefs.gear, else all in a gym (moveOf 'gym'), else ['chair']
export const canDoWith: (k: string, have: readonly Gear[]) => boolean; // every thing it needs is there; a bench stands in for a chair
export const setGear: (g: Gear, on: boolean) => void;
```

The sheet “What you have”: nine rows with `switchRow()`, nothing else. No “uncheck all”: nine taps at most, once.

- [ ] **Step 1: Write the failing test**

```ts
it('starts with everything in a gym and with a chair at home', () => { S.prefs.move = 'gym'; expect(gearNow()).toEqual([...GEAR]); S.prefs.move = 'home'; expect(gearNow()).toEqual(['chair']); });
it('needs everything an exercise needs', () => { expect(canDoWith('dbbench', ['dumbbells'])).toBe(false); expect(canDoWith('dbbench', ['dumbbells', 'bench'])).toBe(true); expect(canDoWith('stepup', ['bench'])).toBe(true); expect(canDoWith('pushup', [])).toBe(true); });
it('keeps what it knows of a strange list', () => { expect(migrate({ ...S, prefs: { ...S.prefs, gear: ['barbell', 'rocket', 3] } } as never).prefs.gear).toEqual(['barbell']); expect(migrate({ ...S, prefs: { ...S.prefs, gear: 'all' } } as never).prefs.gear).toBeUndefined(); });
it('offers no swap that needs what is not there', () => { S.prefs.gear = ['dumbbells']; expect(alternatives('bench', gearNow()).every((k) => canDoWith(k, ['dumbbells']))).toBe(true); });
```

- [ ] **Step 2: Run it:** `npx vitest run tests/gear.test.ts`. Expected: fails. **Step 3: Implement.** **Step 4: Run it** with `tests/core.test.ts tests/anysave.test.ts`. Expected: passed.
- [ ] **Step 5: Commit** `Train: say what you have, and be offered what fits`.

### Task 2: Measuring out a workout (`src/measure.ts`)

**Files:** Create `src/measure.ts`, `tests/measure.test.ts`.

**Interfaces, produces:**

```ts
export const DOSE: Record<Size | 'fast', { sets: number; range: string; rest: number }>; // the table in the design
export const MOST = 8, LEAST = 3, WEEK_MOST = 20;
/** A list of exercises with sets, reps and rest that takes about `minutes` (null: as many sets as the table says). */
export const measureOut: (keys: readonly string[], minutes: number | null) => Prescription[];
/** Takes sets away, small ones first, until no muscle has more than WEEK_MOST ticked sets in the week. */
export const capWeek: (days: readonly Prescription[][]) => Prescription[][];
```

The order is big, middle, small, fast, hold; an exercise with the effort `fast` takes the row `fast` whatever its size. Then one step at a time, looking at `sessionMinutes()` after each, until it is at most `minutes`:

1. Small, fast and hold go to 2 sets, from the last one up. 2. Middle to 2, from the last one up. 3. The last exercise goes, down to `LEAST`. 4. Big to 2, from the last one up. 5. The last exercise goes, down to one.

Then, from the first one down, a set more (4 at most) for big, middle and the rest, as long as it still fits. (Tried on the 18 ideas below: each lands on its minutes and keeps all its exercises.)

- [ ] **Step 1: Write the failing test**

```ts
it('puts the big ones first and gives each its sets', () => expect(measureOut(['curl', 'squat', 'plank', 'dbrow'], null)).toEqual([['squat', 3, '6-10', 150], ['dbrow', 3, '8-12', 90], ['curl', 3, '12-15', 60], ['plank', 3, '30-45 s', 45]]));
it.each([10, 15, 20, 30, 45, 60])('fits in %i minutes', (min) => { const x = measureOut(['squat', 'bench', 'row', 'ohp', 'curl', 'pushdown', 'calf', 'plank'], min); expect(sessionMinutes(x)).toBeLessThanOrEqual(min); expect(x.length).toBeGreaterThanOrEqual(min < 20 ? 1 : 3); });
it('names nothing twice, knows no strange key and stops at eight', () => { expect(measureOut(['curl', 'curl', 'nope'], null)).toHaveLength(1); expect(measureOut(Object.keys(LIB), null)).toHaveLength(8); });
it('keeps a week within bounds', () => { const days = capWeek(Array(4).fill(measureOut(['bench', 'dbbench', 'incline', 'dbfly'], null))); expect(setsIn(days, 'Chest')).toBeLessThanOrEqual(WEEK_MOST); for (const d of days) for (const r of d) expect(r[1]).toBeGreaterThanOrEqual(1); });
```

`setsIn(days, group)` counts with `muscleGroups()`, as `weekMuscleSets()` does.

- [ ] **Step 2: Run it.** Expected: fails. **Step 3: Implement.** **Step 4: Run it.** Expected: 9 passed.
- [ ] **Step 5: Commit** `Train: rules for how much of each exercise`.

### Task 3: Workout ideas (`src/ideas.ts`, `src/views/ideas.ts`)

**Files:** Create both and `tests/ideas.test.ts`. Modify `src/views/train.ts` (one card, below the plan's next workout), `src/styles.css`, `docs/rules/training.md`.

**Interfaces, produces:**

```ts
export interface Idea { id: string; name: string; for: string /* one line */; min: number; at: 'home' | 'gym'; x: string[] }
export const IDEAS: readonly Idea[]; // 18, below
export const ideasFor: (have: readonly Gear[]) => Idea[]; // every exercise can be done, or be swapped for one that can (alternatives()[0]); at least 3 stay
export const bestIdea: (all: readonly Session[], day: string, have: readonly Gear[]) => Idea; // see below
export const ideaRows: (i: Idea, have: readonly Gear[]) => Prescription[]; // measureOut() after the swaps
export const startIdea: (i: Idea, now?: number) => Session | null; // null while another workout is running
export const startWorkout: (name: string, x: Prescription[], now?: number) => Session | null; // day 'idea'; Part 4 uses it too
```

`bestIdea()`: score of an idea is the sum, over its exercises, of `1 / (1 + sets this week)` of the main muscle, by `weekMuscleSets()`, divided by the number of exercises. At home before gym when `moveOf(S.prefs)` is not `'gym'`. The same day gives the same idea; one done in the last 3 days waits.

| id | Name | Minutes, place | Exercises |
|---|---|---|---|
| quick10 | 10 minutes, no equipment | 10 home | bwsquat, pushup, plank |
| wake | Wake up your body | 10 home | jack, birddog, bridge |
| akhara | Dand and baithak | 15 home | dand, baithak, plank |
| legs15 | Legs at home | 15 home | bwsquat, revlunge, bridge, wallsit |
| core15 | Strong middle | 15 home | deadbug, sideplank, legraise, birddog |
| sweat20 | Out of breath in 20 minutes | 20 home | jack, climber, bwsquat, burpee, kneepushup |
| gentle20 | A gentle start | 20 home | highpushup, bridge, birddog, wallsit, superman |
| chair20 | All you need is a chair | 20 home | stepup, highpushup, chairdip, bss, plank |
| home30 | Whole body at home | 30 home | bwsquat, pushup, revlunge, pike, bridge, plank |
| db20 | Dumbbells, 20 minutes | 20 home | goblet, dbfloor, dbrdl |
| db30 | Dumbbells, whole body | 30 home | goblet, dbfloor, dbrow, dbrdl, lateral |
| band20 | One band | 20 home | bandrow, bandapart, bwsquat, pushup |
| push45 | Chest, shoulders and triceps | 45 gym | bench, incline, ohp, lateral, pushdown |
| pull45 | Back and biceps | 45 gym | pulldown, row, cablerow, facepull, curl |
| legs45 | Legs in the gym | 45 gym | squat, rdl, legpress, legcurl, calf |
| machines30 | Machines only | 30 gym | legpress, chestpress, cablerow, legext, legcurl |
| barbell45 | One barbell | 45 gym | squat, bench, row, rdl |
| arms30 | Arms and shoulders | 30 gym | ohp, lateral, curl, pushdown, hammer |

The card on Train: “Something else today?”, the name of the best idea, three `moveThumb()`, “20 min, about 40 to 80 kcal”, Start, and “All ideas”. It is not a `.hero`. Somebody without a plan (`move: 'walk'`) sees it first. The sheet “Workout ideas” has two rows of choices (10, 20, 30, 45 minutes; home, gym), the list, and at its end “What you have”. An idea opened shows its exercises with sets and reps, each a tap to its page, and Start.

- [ ] **Step 1: Write the failing test**

```ts
it('has 18 ideas that keep their word', () => { expect(IDEAS).toHaveLength(18); for (const i of IDEAS) { const x = ideaRows(i, GEAR); expect(sessionMinutes(x), i.id).toBe(i.min); expect(x, i.id).toHaveLength(i.x.length); for (const k of i.x) expect(k in LIB, k).toBe(true); } });
it('needs nothing but the floor, a chair, dumbbells or a band at home', () => { for (const i of IDEAS.filter((i) => i.at === 'home')) for (const k of i.x) expect(canDoWith(k, ['chair', 'dumbbells', 'band']), k).toBe(true); });
it('is never empty', () => expect(ideasFor([]).length).toBeGreaterThanOrEqual(3));
it('offers what had least this week, and the same thing all day', () => { train('2026-12-28', { bench: 12, incline: 9, ohp: 9 }); const i = bestIdea(sessions(), '2026-12-29', GEAR); expect(i.id).not.toBe('push45'); expect(bestIdea(sessions(), '2026-12-29', GEAR).id).toBe(i.id); });
it('leaves the plan where it is', () => { const next = nextDay(); finish(startIdea(IDEAS[0])!); expect(nextDay()).toBe(next); expect(sessions()[0]).toMatchObject({ day: 'idea', name: '10 minutes, no equipment' }); expect(isGymSession(sessions()[0])).toBe(true); });
it('does not take over a running workout', () => { startIdea(IDEAS[0]); const id = S.active; expect(startIdea(IDEAS[1])).toBeNull(); expect(S.active).toBe(id); });
it('brings the weights of last time', () => { train('2026-12-20', { curl: 3 }, 12.5); expect(startIdea(byId('arms30'))!.ex.curl[0]).toMatchObject({ kg: 12.5, r: '', ok: 0 }); });
```

- [ ] **Step 2: Run it.** Expected: fails. **Step 3: Implement.** Take the lines of `startSession()` that make the sets into `startWorkout()`, so both do the same. An idea that misses its minutes: change its list, not the rule.
- [ ] **Step 4: Run** it with `tests/session.test.ts tests/train.test.ts tests/trainplans.test.ts`. Expected: passed.
- [ ] **Step 5: Look at it** at 320 and 412 px, dark and light, 200% text. Compare with the cards beside it.
- [ ] **Step 6: Commit** `Train: 18 workouts for the time and the things you have`.

### Task 4: Less typing in a workout

**Files:** Create `src/quickset.ts`, `tests/quickset.test.ts`. Modify `src/views/train.ts` (the tick, `exCard()`), `docs/rules/training.md`, `docs/NEXT.md` (the open decision (a)).

**Waits for the owner's yes** to the tick, the first half. The second half does not.

**Interfaces, produces:**

```ts
export const sameAsLast: (s: Session, k: string, i: number) => SetRow | null; // last time's set i (or its last one) if it has reps; null when never done
export const setsFrom: (text: string, timed: boolean) => { kg: number | ''; r: number }[] | null; // "60 kg 8, 8, 7"
```

- A tick on a set with no reps: takes `sameAsLast()`, ticks it, and for 5 seconds the toast says “Logged as last time: 60 kg × 8” with Undo. A weight that was typed stays. Never done before: asks as today.
- In every exercise a row “Type all sets” opens one text box, placeholder “60 kg 8, 8, 7”. Enter fills and ticks them, with Undo. The keyboard's own mic works there. What it cannot read stays in the box, with “Write it like 60 kg 8, 8, 7”.
- `setsFrom()` reads: a weight with kg or lb, a number followed by x, a first number with a half in it, or a first number more than twice the next one; reps apart by comma, space, slash or “and”; “3x8” and “3 sets of 8”; `heardIn()` (to be exported) and `weighed()` of `src/tell.ts` for words and pounds. At most 10 sets. `MOST_KG`, `MOST_REPS`, `MOST_SECONDS` hold.

- [ ] **Step 1: Write the failing test**

```ts
it.each([
  ['60 kg 8, 8, 7', [[60, 8], [60, 8], [60, 7]]], ['60 8 8 7', [[60, 8], [60, 8], [60, 7]]], ['60x8,8', [[60, 8], [60, 8]]], ['22.5 kg 10/10/9', [[22.5, 10], [22.5, 10], [22.5, 9]]],
  ['60 kg 3x8', [[60, 8], [60, 8], [60, 8]]], ['3 sets of 12', [['', 12], ['', 12], ['', 12]]], ['15 12 10', [['', 15], ['', 12], ['', 10]]],
])('reads %s', (said, want) => expect(setsFrom(said, false)?.map((x) => [x.kg, x.r])).toEqual(want));
it.each(['', 'heavy', '60 kg', '9999 kg 8', '60 kg 8, 8, 8000'])('refuses %s', (said) => expect(setsFrom(said, false)).toBeNull());
it('takes last time, and makes nothing up', () => { train('2026-12-20', { bench: [[60, 8], [60, 7]] }); const s = start(['bench', 'curl']); expect(sameAsLast(s, 'bench', 2)).toMatchObject({ kg: 60, r: 7 }); expect(sameAsLast(s, 'curl', 0)).toBeNull(); });
```

“60 8 8 7” and “15 12 10” look alike. So without a unit the first number is a weight only when it is more than twice the next one. “20 12 10” is then three sets of own weight, or for a barbell a bar of 20 kg: for an exercise that is not done with own weight (`isBodyweight(k)` false) `setsFrom()` gets `kg: ''`, and the row asks for the weight as it does today.

- [ ] **Step 2: Run it.** Expected: fails. **Step 3: Implement.** **Step 4: Run** it with `tests/session.test.ts tests/restbar.test.ts tests/keeptyped.test.ts`. Expected: passed.
- [ ] **Step 5: Commit** `Train: a tick logs last time, one line logs all sets`.

### Task 5: The bar, drawn (`src/views/barart.ts`)

**Files:** Create `src/views/barart.ts`, `tests/barart.test.ts`. Modify `src/views/train.ts` (`plateLine()`), `src/styles.css`.

**Interfaces, produces:** `barArt: (total: number, bar?: number) => string`: an SVG of one end of the bar with the plates of `plates(total, bar).side`, largest inside, height by weight (25 and 20 kg full height, 1.25 kg a third), width 14 to 6, the number on plates from 5 kg up. `''` when `plates()` is null, or for the bar alone. `aria-hidden`: `plateText()` below it says the same in words. Colours from the tokens in greys, not the colours of competition plates: most gyms here have black ones.

- [ ] **Step 1: Write the failing test:** `expect((barArt(80).match(/class="plate/g) ?? []).length).toBe(plates(80)!.side.length); expect(barArt(20)).toBe(''); expect(barArt(NaN)).toBe(''); expect(barArt(300)).not.toMatch(/NaN|undefined/); expect(widthOf(barArt(300))).toBeLessThanOrEqual(160);`
- [ ] **Step 2: Run it.** Expected: fails. **Step 3: Implement. Step 4: Run it**, with `tests/plates.test.ts`. Expected: passed.
- [ ] **Step 5: Look at it** for 22.5, 60, 102.5 and 180 kg at 320 px, dark and light.
- [ ] **Step 6: Commit** `Train: the plates on the bar as a picture`.

### Task 6: Finish the part

- [ ] `docs/rules/training.md` (ideas, things, measuring out, quick sets), `docs/STORE_LISTING.md` (one sentence on ideas), `docs/NEXT.md`.
- [ ] Whole test suite, build, device check. Expected: green.
- [ ] Show the owner Train with the card, the sheet, one started idea and the bar, and ask whether this may become a pull request.
