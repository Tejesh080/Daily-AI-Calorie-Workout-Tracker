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
- The AI card is on since the owner's yes to its cost and the privacy text on the same day (`2026-12-28-tell-your-workout-design.md`), and stands in the + menu as well.
- A tick with nothing typed logs last time's reps, which stand grey in the box: one tap a set on a day like the last one.
- There is one answer to “how many workouts” everywhere: days, each once. A home workout logged in minutes counts, a walk does not, and for someone who only walks it is the walks.

## The look

The owner, before the first version was tried: “add something in the UI ux and some micro animations and some color changes and some transition colors or make that page look a bit interesting because all I can see is that animated man green radium color buttons and black and white text make it apple level classy”. What was kept is the design system: a charcoal page, one light slab, and colour only for data. What is new is that Train has data to colour:

- **The body beside each workout**, front and back, with its muscles lit: what the next workout trains, what a finished one trained. Made from the owner's own 3D body (`scripts/muscles_3d/tiles.mjs`), and drawn as one picture.
- **A picture for each muscle and each sport** where there was an empty circle or one heart for all of them.
- **The week as a ring** in as many parts as workouts are planned, with three meters for sets, time and calories, and eight weeks as glasses filled to their height.
- **The plates on the bar** for the weight in the box, in the colours plates have.
- **Movement that says something**: the pill of a switch slides, another day comes in from its own side, muscles light up, plates slide on. Each once, none with less motion.

## What the check found

Every journey was walked as a person would in a browser with made-up logs (someone who trains, someone who walks, a new one; 320 to 1280 px, large text, light and dark, no network), and the code was read from end to end. What was wrong is fixed, each with a test. The larger ones:

- The same week had different numbers of workouts in different places (the line under the title, the week, the calendar, Progress, the finish sheet), because each counted in its own way.
- A workout logged in minutes was a walk to one screen and a workout to the next.
- For someone who walks, one workout took the place of all walks in the big number.
- The search knew the 74 exercises of the app and nothing else: about 110 common ones more are found now, with their muscles, and walks and sports too.
- The grey number in an empty box could be more than was ever done.
- Back from a day of the calendar led to today, not to the calendar.
- A told workout had no name, and was put on today even when the words said another day.

## Why it was hard before

Train grew from the built-in plan, one request at a time: a plan editor, swapping, pairs, plates, how hard it was, muscles, calories, the man. Each piece was checked by itself. Nobody walked through the whole as somebody who only wants to find an exercise and log it, and no other app was looked at. A new piece on Train is tried as part of a whole journey from now on: find it, log it, see it the day after.
