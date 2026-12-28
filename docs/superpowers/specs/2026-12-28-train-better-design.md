# Train, made better: design

28 December 2026. For the owner to approve, then for any agent to build from. Nothing of it is built.

## Why

The owner: “For now just think of making this training section better with more workout ideas and symbols of how to do the workouts and how many calories burnt roughly and these are just basic features need to utilize the ai capabilities a lot and integrate better features ... what ever we do so The quality should be immaculate.” With it came twelve screenshots of other apps.

Whom it is for: people in India who lose fat at home or in a gym, many of them beginners, most on Android.

**What makes this app different from the others:** the apps looked at either plan training (Fitbod, Gravl, Ladder, Hevy) or count food. This one knows both, and it owns a 3D body no other app has. So Train should do three things nobody else does together: show every exercise on a body you can turn, make a workout from your own words, and explain your progress from what you lifted and what you ate.

## What is there today

- 29 exercises, 3 plans, a workout screen with rest timer, plates and warm-ups in words, advice for the next weight, personal bests, sets per muscle on a 3D body.
- No list of what an exercise needs, no workouts outside the plan, no estimate of calories burned for the app's own workouts, no page for one exercise.
- **The 22 gym photos have to go before Google Play**, because where they came from cannot be shown (`docs/NEXT.md`). The 7 home exercises have a line drawing. Part 1 below settles both.
- “Tell it your workout” is built, tested and switched off.

## Goals

1. Somebody who never trained sees how an exercise is done, without internet and without a video.
2. There is always a workout that fits: 10 minutes at home or an hour in the gym, with what the person has.
3. Everybody sees roughly what a workout burned, and is never told more than can be known.
4. The AI takes work off the person: it makes, changes and reads workouts, and answers from their own numbers.
5. Every screen looks like the rest of the app.

## Not in this plan

- **Sleep, stress, recovery score, biological age** (screenshots 1, 2, 4). The app has no data for them, the permission for sleep was taken out on purpose, and a guessed score about health is close to a medical claim.
- **Counting reps with the camera.** In a study of 44 people the phone recognised 61% of push-up and squat sets, and between 0 and 96% depending on where it stood (JMIR 2026). Look again after the launch.
- A chat window with a coach, a feed, challenges against others, a fifth tab, a watch app, an iPhone version, a price.

It has failed if a picture shows wrong form, if the AI gives somebody with chest pain a workout, or if burned calories are added to the food target.

## Three decisions, with what was weighed

**A. How an exercise is shown**

| Way | For | Against |
|---|---|---|
| Pictures from an AI image model, start and end (the owner's choice before, parked) | Look like photos | Two for each of 74 exercises, form errors in hands and joints, no movement, one style is hard to hold |
| Bought or open sets of pictures and clips | Fast | Look like every other app. The rights to the pictures of the best known open set were asked about and are not clear. The house rule is no stock art |
| **One description of each movement that moves the app's own bodies (chosen)** | About 250 bytes for an exercise. Turns to any side. Works offline. Form can be tested with numbers. The same description moves a simple figure now and the owner's 3D man later | Somebody who knows the exercises has to look at each one. The simple figure is a symbol, not a person |

It was tried before it was written down: `docs/superpowers/plans/2026-12-28-train-tryout.mjs` holds seven exercises as numbers (squat, push-up, row, press, deadlift, lunge, bridge) and draws them from any side. It is throwaway code, kept for its poses and its sums.

**B. What the AI may do**

| Way | For | Against |
|---|---|---|
| A coach to chat with | Feels clever | Long answers nobody can check, a cost for every line, advice on pain |
| The AI writes the whole plan with its numbers | Simple to build | Working out sets, rest and follow-up was the weak spot of all six models tested in December 2026, and strong ones still handed out plans to people who should see a doctor first (PACE-Bench) |
| **The AI chooses, the app measures out (chosen)** | The AI understands the person's words and picks from the app's own exercises. Sets, reps, rest, minutes and every weight come from the app's tested rules. Pain is caught by the app before any AI is asked | The app needs rules for sets and time (Part 2) |

**C. In which order**: everything at once, or five parts that each go live alone. **Chosen: five parts**, because each is useful by itself, and the first settles a thing the store release waits for.

## The five parts

### Part 1. Show every exercise (no AI, no server)

- **The figure.** A body made of rounded limbs in cream, working muscles in lime, the bar or dumbbells in grey. In lists it stands still beside the name, 44 px. In How to it is large, does three reps when it opens and stops; a tap does three more, a finger across it turns it. With less motion set on the phone it shows start and end side by side.
- **74 exercises instead of 29**, among them dumbbells at home, own weight, machines and bands, and two that Indians know from the akhara: dand and baithak. Each knows what it needs, how hard it is and which muscles it works.
- **Its own page** (a sheet): the figure, How to, the video if there is one, your best, the last sessions as a line, a note of your own (“seat on 4”), and what to do instead.
- **Calories burned**, as a range: “About 90 to 170 kcal burned”. On the next workout, on a finished one, and on a walk or a sport.
- The 22 photos go.

### Part 2. Something to do today (no AI, no server)

- **What you have**: nine switches (dumbbells, barbell, bench, cable machine, gym machines, pull-up bar, band, kettlebell, chair or step). It decides which workouts and swaps are offered. Nobody has to fill it in: at home it starts with a chair, in a gym with everything.
- **Workout ideas**: 18 ready workouts of 10 to 45 minutes. On Train one card shows the one that fits best (muscles that had least this week, things you have) with “All ideas” below it. The sheet sorts by minutes and by place. An idea is logged and counts for the week, and leaves the plan where it is.
- **Less typing**: a tick on an empty set logs last time's reps (recommended in `docs/NEXT.md`, waits for the owner). A line “60 kg 8, 8, 7” fills all sets of an exercise at once, typed or through the keyboard's mic.
- **The bar, drawn**: the plates on each side as a picture, above the words that are there.

### Part 3. The 3D man does the exercise

The owner's own body, the one on “Muscles this week”, does the same movements, with the working muscles lit, turned by a finger. The movement is there from Part 1, so an exercise adds no download; the two files that say which bone each point follows are under 1 MB together. **First a trial**: squat, push-up and shoulder press as a film. The shoulders and the hips are where such a body looks wrong, and only a film shows it. If the owner does not like it, the figure of Part 1 stays, and nothing else changes.

### Part 4. The AI trainer (needs a yes to cost, privacy text and deploy)

One box on Train, “What do you want to do?”, with a camera beside it. The same daily allowance as meals.

1. **Make a workout**: “30 minutes, only dumbbells, no jumping”. It comes back as a list with figures, minutes and calories, to change or start.
2. **Change today's**: “The bench is taken”, “I only have 20 minutes”.
3. **Make my plan**: “3 days, at home, more for my shoulders”. Shown day by day; replacing a plan takes two taps.
4. **Your trainer's sheet**: a photo of the paper becomes a plan. Here sets and reps are copied from the paper, never made up, and what could not be read is asked.
5. **What machine is this?**: a photo of a machine opens the page of that exercise, or says that it does not know it.
6. **Ask about your training**: “Why is my bench stuck?” The app first works out the facts by itself (weights, how often, protein, how fast the weight goes down). The AI only words the answer, and an answer with a number that is not among the facts is thrown away and the facts are shown.
7. “Tell it your workout” goes live with it, if the owner says so.

Without AI and for everybody: **one line under the week**, the most useful of those facts (“Your squat is up 5 kg this month while your weight goes down”).

While the AI works, the light that already runs round the sheet (`aura()`) is the only sign of it. Nothing new is needed there.

### Part 5. Reasons to come back (no AI)

- **The rest on the lock screen**: a countdown with the name of the next set. On Android 16 it also stands in the status bar; before that it is a normal notification that counts down.
- **Medals in 3D for real numbers**: total weight lifted, workouts done, weeks in a row, and round numbers in the main lifts. A medal carries its number and the date, can be turned, and says what the next one takes. No points, no levels, no words of praise.

## Numbers the rules are made of

**Calories.** From the 2024 Adult Compendium of Physical Activities. 1 MET is 1 kcal for each kg in an hour. Counted is only what comes on top of resting (MET minus 1).

| Effort | MET | Compendium | For |
|---|---|---|---|
| light | 2.8 | 02024 | plank, crunch, holds |
| steady | 3.5 | 02054, many exercises, 8 to 15 reps | most exercises |
| heavy | 5.0 | 02052, squats and deadlifts | squats, deadlifts, leg press, lunges with weight |
| fast | 7.5 | 02020, vigorous calisthenics | burpee, mountain climber, jumping jack, swing |

- The mean of a workout by its ticked sets is `M`. The range goes from `(M × 0.8 − 1)` to `(M × 1.2 − 1)`, times body weight, times hours; the low end rounded down and the high end up to ten. 70 kg, 45 minutes, all steady: 90 to 170 kcal.
- Hours are the shorter of the time it took and one and a half times what those sets need, so a workout left open does not burn 900 kcal.
- Activities: walk 3.8, run 7.5, cycle 7.0, cricket 4.8, badminton 5.5, football 7.0, swim 6.0, yoga 2.3, surya namaskar 3.5, home workout 3.8. Any other name gets no number.
- What a watch measured (`Session.kcal`) always stands in place of the estimate.
- **Never added to the food target.** The target already counts training (`Profile.activity`). The line under the number says so: “An estimate from your weight, the time and the exercises. Your food target already counts your training.”
- Why a range: 166 studies measured 6 to 62 kJ a minute for a whole session. One exact number would be made up.

**Measuring out a workout** (`measureOut()`), for ideas and for the AI:

| Size | Sets, reps, rest |
|---|---|
| big | 3 sets, 6-10, 150 s |
| middle | 3 sets, 8-12, 90 s |
| small | 3 sets, 12-15, 60 s |
| hold | 3 sets, 30-45 s, 45 s |
| fast ones | 3 sets, 15-20, 45 s |

Big ones first, then middle, small, fast, holds. Too long for the minutes asked: small ones go to 2 sets, then middle ones, then the last exercise goes. Time left: a fourth set, big ones first. The exact order of steps is in the plan of Part 2; it was tried on all 18 ideas, and each lands on its minutes. At most 8 exercises in a workout, and in a plan at most 20 sets a week for a muscle.

**Weights never come from here.** They come from last time and `nextStep()`, as today.

## Safety

- `hurts()` in the app reads the words before any AI does: pain in the chest, fainting, dizzy, pregnant, an operation, a slipped disc, a heart condition, an injury, and the same in Hindi written in English letters. Then no AI is asked, nothing is used up, and the sheet says: “Stop for now if something hurts. Please ask a doctor or a physio which exercises are right for you.” with a call to 112 for chest pain and fainting.
- The server has the same rule in its instructions, and an answer marked as pain carries no exercises, whatever else it says.
- Somebody who knows the exercises (a trainer or a physio the owner asks) looks at every movement before it goes live. A test with numbers cannot replace that.

## What goes to the AI

The person's words, the photo they take, the things they have, minutes, the names of the exercises in today's workout, and for a question the facts it is answered from: weights lifted, workouts done, average protein, and in words whether their weight goes down. **Never** the name, the body weight, the age, a food log, or anything from Health Connect. The paragraph for `docs/privacy-policy.md` is in the plan of Part 4.

## What each screenshot gave

| Screenshot | Taken from it | Left out |
|---|---|---|
| 1, 2, 4 PERI, health scores | One plain sentence that joins things (Part 4, the line under the week) | Scores for sleep, stress, age |
| 3 PERI, workout | Calories burned; the change of a lift with a small line (exercise page) | “Very hard” from a pulse the app does not have |
| 5 Progressive overload | The plates drawn on the bar | Its row of buttons: the workout screen stays calm |
| 6, 7 Solva | Medals for real numbers, turned with a finger | “Mythic” and other ranks |
| 8 Home or gym | Ideas by minutes and place | |
| 9 All workouts | One sheet with all ideas | Photo covers of models |
| 10 Equipment | What you have, as switches | |
| 11 Exercise page | A page for each exercise | Tabs inside it: one page is enough |
| 12 Plan | Picture and muscles beside each exercise | |

## Order and what each part needs

| Part | Plan | Waits for | Needs from the owner |
|---|---|---|---|
| 1 | `plans/2026-12-28-train-1-show.md` | nothing | a yes to the figure; a trainer to look at the movements |
| 2 | `plans/2026-12-28-train-2-ideas.md` | Part 1, tasks 1 to 4 | a yes to “a tick logs last time” |
| 3 | `plans/2026-12-28-train-3-man.md` | Part 1 | a yes after the film |
| 4 | `plans/2026-12-28-train-4-ai.md` | Parts 1 and 2 | cost, privacy text, deploy |
| 5 | `plans/2026-12-28-train-5-return.md` | nothing | a yes to the first medal |

Parts 1 and 2 and the lock screen change nothing in what Google Play is told about data. Part 4 does.

## Left to the builder

Bodies of functions, class names, the three cues of a new exercise (in the style of `EX`), the exact poses of the 67 exercises that are not in the try-out, the look within the tokens. Not left: names and numbers in this document and in the plans.

## Sources

- [2024 Adult Compendium: conditioning](https://pacompendium.com/conditioning-exercise/), [sports](https://pacompendium.com/sports/), [walking](https://pacompendium.com/walking/), [running](https://pacompendium.com/running/), [cycling](https://pacompendium.com/bicycling/), [water](https://pacompendium.com/water-activities/). Read on 28 December 2026.
- [Energy cost of resistance exercise, a review of 166 studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC11393209/)
- [PACE-Bench, AI models and exercise plans, December 2026](https://arxiv.org/abs/2612.28470)
- [Where the phone stands and how well it counts reps, JMIR 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC12978916/)
- [Android live updates](https://developer.android.com/develop/ui/views/notifications/live-update)
- [The question about the pictures of free-exercise-db](https://github.com/yuhonas/free-exercise-db/issues/12). The answer could not be read.
- What is said about other apps comes from their store pages, the owner's screenshots and [reviews](https://www.sensai.fit/blog/smartgym-vs-hevy-vs-fitbod-2026) written by competitors, so it is a direction and no proof.
