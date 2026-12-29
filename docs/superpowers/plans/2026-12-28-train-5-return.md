# Train 5: reasons to come back. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The rest counts down on the lock screen, and real milestones become medals that can be turned.

**Architecture:** Two separate things. The countdown is one notification by a small plugin of our own, in the way of `WidgetPlugin.java`; the phone counts by itself, so nothing runs in the background. Medals are a pure function over the finished workouts, never stored, and one drawn disc in WebGL with the number cut into it.

**Tech Stack:** Java with `androidx.core` 1.17.0 (already set in `android/variables.gradle`), TypeScript, WebGL 1, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-train-better-design.md`, Part 5.

## Global Constraints

Those of `2026-12-28-train-1-show.md` hold word for word. In addition:

- Needs no other part. Tasks 1 and 2 to 3 can be two pull requests.
- Permission for notifications is asked where it is asked today (`askRestAlerts()`), and nowhere else. A no is a no: the rest bar in the app works without it.
- No points, levels, streak that can be lost, or push message about medals.

## Review Focus

1. The rest is made longer, skipped, or the workout is finished while the phone is locked: the countdown changes or goes at once. (Task 1)
2. The person swipes the countdown away: it does not come back for this rest. (Task 1)
3. The app is stopped by the phone during a rest: the countdown ends by itself at zero, and “Rest over” still comes. (Task 1)
4. A workout is deleted, or its weight corrected, and a medal is no longer earned: it goes without a word. (Task 2)
5. A typing slip of 6000 kg in an old save: no medal for a thousand tonnes. (Task 2)

---

### Task 1: The rest on the lock screen

**Files:** Create `android/app/src/main/java/com/calsandreps/app/RestPlugin.java`, `src/restlive.ts`, `tests/restlive.test.ts`. Modify `MainActivity.java` (`registerPlugin(RestPlugin.class)` before `super.onCreate`), `AndroidManifest.xml` (`android.permission.POST_PROMOTED_NOTIFICATIONS`), `src/main.ts` and `src/views/train.ts` (where `scheduleRestAlert()` and `cancelRestAlert()` are called), `docs/rules/devices.md`, `docs/ANDROID.md`.

**Interfaces, produces:**

```ts
export interface RestLive { end: number; title: string; body: string }
export const restLive: (r: { end: number; total: number; name: string; done?: boolean } | null, now: number) => RestLive | null; // { title: 'Rest', body: 'Next: Bench press, set 3' }
export const showRest: (r: RestLive | null) => Promise<void>; // null takes it away; does nothing on the web
```

The plugin `RestLive` has `show({ end, title, body })` and `hide()`. In `show`, on a channel “Rest timer” of its own with low importance and no sound: `setSmallIcon`, `setContentTitle(title)`, `setContentText(body)`, `setOngoing(true)`, `setOnlyAlertOnce(true)`, `setShowWhen(true)`, `setWhen(end)`, `setUsesChronometer(true)`, `setChronometerCountDown(true)`, `setTimeoutAfter(end - now)`, `setRequestPromotedOngoing(true)`, `setCategory(CATEGORY_STOPWATCH)`, `setVisibility(VISIBILITY_PUBLIC)`, a tap that opens the app, and a `setDeleteIntent` that remembers `end`; `show` for an `end` that was swiped away does nothing. No foreground service, no style of our own, no colour behind it: Google does not promote those.

It appears when a rest starts. The “Rest over” alert of today stays as it is and takes its place at zero.

- [ ] **Step 1: Write the failing test**

```ts
it('says what comes next', () => expect(restLive({ end: 90_000, total: 90, name: 'Bench press, set 3' }, 0)).toEqual({ end: 90_000, title: 'Rest', body: 'Next: Bench press, set 3' }));
it('has nothing to show when the rest is over, skipped or not there', () => { expect(restLive(null, 0)).toBeNull(); expect(restLive({ end: 5, total: 90, name: 'x' }, 10)).toBeNull(); expect(restLive({ end: 9e4, total: 90, name: 'x', done: true }, 0)).toBeNull(); });
it('is taken away wherever the alert is', () => expect(callsOf('cancelRestAlert')).toEqual(callsOf('showRest(null')));
it('asks for the permission Android 16 wants, and for no service', () => { expect(manifest).toContain('POST_PROMOTED_NOTIFICATIONS'); expect(manifest).not.toContain('FOREGROUND_SERVICE'); });
```

- [ ] **Step 2: Run it:** `npx vitest run tests/restlive.test.ts`. Expected: fails. **Step 3: Implement. Step 4: Run it** with `tests/alarms.test.ts tests/restbar.test.ts`. Expected: passed.
- [ ] **Step 5: Device check** (`docs/rules/checks.md`), on Android 16 and on Android 10: start a rest, lock, see it count; +15 s; skip; swipe away; force stop. Pictures of the lock screen for the owner.
- [ ] **Step 6: Commit** `Train: the rest counts down on the lock screen`.

### Task 2: Which medals there are (`src/medals.ts`)

**Files:** Create `src/medals.ts`, `tests/medals.test.ts`.

**Interfaces, produces:**

```ts
export type MedalKind = 'lifted' | 'workouts' | 'weeks' | 'bench' | 'squat' | 'deadlift' | 'pushups';
export interface Medal { id: string /* 'workouts-100' */; kind: MedalKind; n: number; date: string; session: string }
export const STEPS: Record<MedalKind, readonly number[]>;
export const medalsOf: (all: readonly Session[]) => Medal[];                 // earned, oldest first
export const nextOf: (all: readonly Session[], kind: MedalKind) => { n: number; have: number } | null;
export const newMedals: (all: readonly Session[], s: Session) => Medal[];     // those that this workout brought
export const medalText: (m: Medal) => string;
```

| Kind | Steps | Words |
|---|---|---|
| lifted, tonnes in all | 10, 25, 50, 100, 250, 500, 1000 | “50 tonnes lifted” |
| workouts | 10, 25, 50, 100, 200, 365 | “100 workouts” |
| weeks in a row with two workouts or more | 4, 12, 26, 52 | “12 weeks in a row” |
| bench, squat, deadlift, kg for at least one rep | bench 40 60 80 100 120, squat 60 80 100 120 140, deadlift 60 80 100 140 180 | “80 kg bench press” |
| pushups in one set | 10, 20, 30, 50 | “20 push-ups in one set” |

Counted: ticked sets of finished workouts, up to `MOST_KG` and `MOST_REPS`, and a set that `oddSet()` would ask about only if it was the same or higher in another workout. Imported workouts count. A week that is still running neither adds nor breaks.

- [ ] **Step 1: Write the failing test**

```ts
it('gives the tenth workout its medal, on its day', () => expect(medalsOf(days(12)).find((m) => m.id === 'workouts-10')).toMatchObject({ n: 10, date: days(12)[9].date }));
it('takes it back when a workout is deleted', () => expect(medalsOf(days(9)).some((m) => m.kind === 'workouts')).toBe(false));
it('does not believe a slip', () => expect(medalsOf([gym({ bench: [[6000, 8]] })])).toEqual([]));
it('counts only what was ticked and finished', () => expect(medalsOf([gym({ bench: [[60, 8, 0]] }), open({ bench: [[60, 8]] })])).toEqual([]));
it('does not break a row on a Monday', () => expect(nextOf(fourWeeksUpTo('2026-12-27'), 'weeks')).toEqual({ n: 12, have: 4 }));
it('says what this workout brought, once', () => { const all = days(10); expect(newMedals(all, all[9]).map((m) => m.id)).toEqual(['workouts-10']); expect(newMedals(all, all[8])).toEqual([]); });
```

- [ ] **Step 2: Run it.** Expected: fails. **Step 3: Implement. Step 4: Run it.** Expected: 6 passed. 2,000 workouts in under 20 ms.
- [ ] **Step 5: Commit** `Medals: real milestones, worked out from the workouts`.

### Task 3: One medal, for the owner to see

**Files:** Create `src/medal3d.ts`, `tests/medal3d.test.ts`.

**Interfaces, produces:** `makeMedal: (c: HTMLCanvasElement, m: { number: string; unit: string; kind: MedalKind }) => { turn: (deg: number) => void; draw: () => void; free: () => void } | null`; `medalStill: (m) => string`, the same medal as SVG for lists, less motion and phones without WebGL.

A thick disc of dark satin metal in the studio light of the muscles, the rim ribbed, the number raised in the figures of the app (`--disp`) from a height map drawn on a canvas of 512 px, lime only in the grooves around it. Seven kinds differ by the shape of the rim, not by colour. No download.

- [ ] **Step 1: Write the failing test:** null without WebGL; `free()` gives the context back; `medalStill()` for every kind and step has no NaN and holds the number as text.
- [ ] **Step 2: Run it.** Expected: fails. **Step 3: Implement. Step 4: Run it.** Expected: passed.
- [ ] **Step 5: Send the owner a film of “100 workouts” and “80 kg bench press” turning, beside two of their own screenshots, and ask: like this? Stop here until the answer.** At most two more rounds.

### Task 4: Where the medals are

**Files:** Create `src/views/medals.ts`, `tests/medalsview.test.ts`. Modify `src/views/progress.ts` (one row), `src/views/train.ts` (`doneSheet()`), `src/styles.css`, `docs/rules/progress.md`, `docs/rules/design.md`.

- In Progress one row “Medals” with how many there are and what comes next (“Next: 100 workouts, 88 so far”). None yet: the row says “Your first: 10 workouts, 3 so far”. No grey tiles for those not earned.
- The sheet “Medals”: those earned, newest first, as `medalStill()` with words and day; below, “Next” with what each kind takes. A tap opens one in 3D: it turns once within 0.8 seconds when it opens, then only by a finger.
- After a workout that brought one, the finish sheet shows it with its words, in place of the personal bests' second line. No sound, the usual vibration for finished.

- [ ] **Step 1: Write the failing test:** the three texts above word for word; two medals in one workout show both; a deleted workout takes the row back; `esc()` on nothing that comes from a save.
- [ ] **Step 2: Run it.** Expected: fails. **Step 3: Implement. Step 4: Run it.** Expected: passed.
- [ ] **Step 5: Look at it** at 320 px, 200% text, dark and light. **Step 6: Commit** `Medals in Progress and after a workout`.

### Task 5: Finish the part

- [ ] `docs/NEXT.md`, `docs/STORE_LISTING.md`, whole test suite, build, device check. Ask the owner whether this may become a pull request.
