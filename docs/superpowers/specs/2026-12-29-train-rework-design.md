# Train, made again

29 December 2026. The owner: “why does it feel so hard to find a workout search for a workout and then log it properly … The progress of the workouts made is also very hard to track in same section. We can't go to previous days and see what's happening there And the progress if you have done walking, it's only showing walking on the previous days … So rework completely on this section”.

## What was wrong

- No search. An exercise could only be found inside a workout that was already running, in a list of 74 names.
- Only a workout of the plan could be started. Whoever did something else had no way to log it but a new workout in the plan.
- A gym workout could not be logged for an earlier day at all. Only walks could.
- The week showed seven days, and a day opened one of the things done on it: a walk hid behind a workout, or the other way round.
- What training adds up to stood at the bottom of another tab (Progress, Activity).
- The workout screen had every box of every exercise open and three buttons of the same size under each.
- The AI that logs a workout from words was finished and switched off, and nothing said so.

## What other apps do

Hevy, Strong, Jefit and Fitbod agree on this: start an empty workout and add exercises from a search with muscle and equipment; the sets of last time beside the ones of today; one tap to do an old workout again; a calendar whose days open; a page for each exercise with how to do it and its history. That is what people who trained with another app look for, so it is the way it works here too.

## What it is now

One tab, three parts:

1. **Workouts**: the week, each day a button, and the calendar for any other. Today: the next workout with Start, the search, a walk or sport, the workouts of the plan. A day before: everything that was done, with sets, and the same ways to add to it.
2. **Progress**: workouts, sets and kilos of this week beside last week's, a bar for each of eight weeks (minutes for someone who walks), a month whose days open, strength, muscles, every workout.
3. **Exercises**: done lately, by muscle, all 74, with a search by name, muscle and equipment. A tap opens the page of the exercise: How to, Your sets, and one button that logs it.

In a workout only the exercise to do now has its boxes; the ones to come are a line each.

## Decisions

- No new kind of saved data: a workout put together has `day: 'own'`, one for an earlier day `back: 1` until it is saved. Old saves load as they are, and an older app reads the new ones.
- An earlier day gets no clock, rest or advice, and no length is made up for it.
- The Progress tab keeps weight, body size, food and steps. Its row “Workouts” and a card in Activity lead to Train.
- The 18 ready-made workout ideas (`2026-12-28-train-2-ideas.md`) are not in it.
- The AI card stays off until the owner has said yes to its cost and the privacy text (`2026-12-28-tell-your-workout-design.md`).
