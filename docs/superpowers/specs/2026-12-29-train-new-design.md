# Train, made new: how the whole section looks and works

29 December 2026. **A plan. Nothing of it is built, and nothing is until the owner says yes.** The drawings, to tap through: `prototypes/2026-12-29-train-new/`. How it would be built: `docs/superpowers/plans/2026-12-29-train-new.md`.

One part has its yes since the same day: the 3D woman and the pictures of the workouts for both (“yes, start with the 3D woman and the covers for both”). They are made: she stands in `prototypes/2026-12-29-woman/`, the pictures of both in `prototypes/2026-12-29-train-new/img/`, and what draws them in `prototypes/2026-12-29-covers/`. The app has none of it yet.

The owner, after using the version of 29 December on a phone: “its still so shitty with that ai feature not making any sense and our app design and layout and the options are dumb too … We have to. Click on edit, and then open the workout. And then tap on the video. Animation. To get played … Why can't there be a search option on top? To track all the workouts easily, and why can't we just create a bunch of different workouts just like other apps? … It's showing 10 kilocalories. Burnt … this whole section of upper body, lower body looks shit. Search internet of how workout app looks, just copy those designs and we'll create AI generated images for the workout sections … make a super kick-ass plan … how the entire section should look.”

## What is wrong today

Measured in the live version on a phone's screen (448 × 997, light), on a day with three finished workouts:

| What | Today | Why |
|---|---|---|
| Search | begins 1,662 px down, the screen is 997 px high | `dayView()` puts the finished cards first, then the next workout, then the AI, then the search |
| Seeing an exercise move | not possible from a finished card: 0 of 4 rows can be tapped. Edit, open the exercise, its picture: 3 taps | `setRows()` prints rows without a button |
| The day | three cards for one day, 27 things to tap | one card for each session (`dayDone()`) |
| Time and calories | “1 min”, “up to 10 kcal” for six sets | the clock runs from the first tick to the last; sets typed in afterwards take a minute. There is an upper limit, and none below (`burnOf()`) |
| Names | “Upper body A” over a single set of curls | the card carries the name of the plan's workout, however little of it was done |
| Pictures | the same two grey bodies on every card | nothing tells one workout from the next at a glance |
| Ready workouts | 8, each a day of some plan | to do another one you change your plan |
| The AI | a card that says “Type it or say it, and the AI logs it” | it says how, not what for, beside three other ways to do the same |

One reason lies under all of them: Train was built around a plan and its sessions. People come to find something, see it, do it and tick it off.

## What the most used apps do

Looked at on 29 December 2026, on their store pages, help pages and own screens.

| App | We take | We leave |
|---|---|---|
| Nike Training Club, over 10 million downloads on Google Play | the search on top of everything, kinds of workouts as large pictures with the name on them, workouts in lists with a picture, minutes and place | its video classes |
| Hevy, over 5 million | “My workouts” with New beside it, the row for a set (last time, kg, reps, tick, the row turns green), ready workouts to look through, an exercise page that is already moving | its feed, followers and locked parts |
| Fitbod, over 5 million | one page with the movement on top and the sets right under it, so nobody leaves the picture to log; minutes and calories worked out from the sets | a workout made up anew every day |
| Leap Home Workout, over 100 million | a tap on a body part shows what to do for it, one big Start | its advertisements |
| Strong, over 1 million | the same table of sets, and an exercise that shows its own past | its bare first page |

## Three ways to do it

| | What it is | Good | Bad |
|---|---|---|---|
| **A. Nike's front, Fitbod's exercise page, Hevy's notebook** (recommended) | search and pictures to choose, one moving page for each exercise, one simple table to log | a beginner sees what to do, somebody who lifts logs in two taps, and our 3D man gets the place he deserves | the most to build |
| B. Hevy all the way | a list of your own workouts and a table | fast for people who already know what they do | a beginner opens it and sees nothing to do. It looks like what we have |
| C. Leap all the way | body parts, a day list, a timer that runs through it | good at home without equipment | weak for weights and for following progress, and the food side of the app is for people who want numbers |

**A**, because the app is for people in India who start with food and have never followed a programme (they need the pictures and the search), and it must still be right for the owner's own four days in the gym (they need the table).

## The new Train

Five rules that decide everything below:

1. Find first. The search never leaves the top, whatever was done today.
2. One page for each exercise, the same from everywhere, and it is already moving when it opens.
3. Pictures are for choosing a workout, the 3D coach is for showing an exercise. Each has one job, and both show whoever was chosen, the woman or the man.
4. One day, one card.
5. A number is shown when it makes sense, or not at all.

### The way through it

```
Train
├── Workouts (the first page)
│   ├── Search ── an exercise ── its page
│   │          ── a workout ── its page
│   │          ── “bench 40 3x8” ── logged
│   ├── Go on (a workout is running)
│   ├── Done today ── the day
│   ├── Next in your plan ── its page ── Start
│   ├── My workouts, New ── its page ── Start
│   └── Upper body, Lower body, Full body, High intensity cardio, Core, At home ── list ── its page ── Start
│       Walk or sport ── minutes ── logged
└── History ── month ── a day ── an exercise ── its page
```

### 1. The first page

From top to bottom: the title with “2 of 4 workouts in the last 7 days”; the switch Workouts, History (two words in place of three, and the second “Progress” is gone); the search box; then what there is of these: a workout that is running (“Chest and back, 12 min” and Go on), what was done today (one slim row: “Legs and core, 7 sets, about 20 min, about 90 kcal”), the next workout as one large picture with its name on it and Start; My workouts, a row to swipe, with New beside the heading; Choose a workout, six tiles two by two and Walk or sport as a wide one.

- The search is a box that is never pushed down. “Search, or type what you did”.
- The large card says “Next in your plan”, the name, “7 exercises, about 50 min”, Start. A tap anywhere else on it opens the workout. Somebody without a plan gets “A good one for today”: what had least this week, the same one all day.
- On a phone of 360 × 640 the search and the large card with its Start are on the first screen, on a day with something done too.

### 2. The search, and the one box

A tap on the box opens it over the whole screen with the keyboard up. Empty, it shows the muscles as chips, what was done lately, then all exercises with their picture and last time's sets.

What is typed decides what stands first:

| Typed or said | First row |
|---|---|
| bench | the exercises, then the workouts with one of them in |
| legs | the workouts for the lower body, then its exercises |
| bench 40 3x8 | **Barbell bench press, 40 kg × 8, 8, 8** and Log |
| squat 60 8 8 6 | **Barbell back squat, 60 kg × 8, 8, 6** and Log |
| walk 30 | **Walk, 30 min** and Log |
| bench 40 3x8 then squats 60 5x5 and 20 min cycling | **Fill in all of it**: the AI reads the words, the rows are looked at before they are saved |
| zumba | “Zumba” as a sport of your own, or as an exercise of your own |

The phone reads the short ones by itself: no internet, no account, no wait. Only a whole workout in one go is sent to the AI, with the consent and the check screen there are today. That is the AI's only job, and it has no card of its own any more. Logged by mistake: Undo stands there for five seconds.

### 3. A kind, for example Lower body

Its picture on top with the name. Two rows of chips: how long (any, up to 15, up to 30, longer) and where (home, gym). Then the workouts, each a row with its picture, name, minutes, place. Under them the exercises for the lower body, so that somebody who looks for one finds it in the same place. An answer that leaves nothing says which chip to take off.

### 4. A workout

Its picture on top, and the coach does one rep in it when the page opens. The name, then “45 min, gym, about 190 kcal”. The exercises, each with its picture and “4 sets of 5–8”; a tap opens the exercise, already moving. Start stays at the bottom. Save puts it into My workouts, where everything can be changed.

### 5. An exercise, the one page

The same page from the search, from a workout, from a kind and from a day in the past.

- On top the 3D coach, who moves at once: three reps, then “Show it again”. No tap is needed to see it.
- Under that the name and what is asked for (“4 sets of 5–8, rest 2.5 min”).
- Then the sets: number, last time, kg, reps, tick. A tick on an empty row takes last time's numbers, and says so with Undo. The done row fills with lime.
- No kg box where no weight is needed (leg raises, planks, push-ups, bands): only reps or seconds. Where people do hang on a weight (pull-ups, dips, squats at home), “Add a weight” brings the box. Today every one of them has a box “kg, if any” (the owner: “home exercises like this have kg tracking when these workouts don't need any weights”).
- Then “How to do it”, the line of its best sets, everything done before, and three others for the same muscles.
- During a workout: a strip of all its exercises on top (done ones have a tick), and at the bottom “Next: Barbell row”, which turns into the rest after a tick. The long page of closed cards is gone.
- Outside a workout no Start is needed: the first tick begins today's training, and “Done” ends it.
- On a day in the past: that day's sets, changed in place. There is no Edit and no “Save changes”.

### 6. The end of a workout

The picture of the workout, sets, time, calories, what went up since last time, the muscles that worked. “Save to my workouts”, where it is not one of them.

### 7. History

The month with a lime mark for a workout and a cyan one for a walk or a sport. A tap on a day shows its one card. Under it the last eight weeks as columns, the muscles of this week, and the exercises that got stronger, each leading to its page.

A day's card is called after what was done: the name of the workout where at least half of it was done; the exercise where it was only one; else its one or two largest muscle groups (“Legs and core”; two or more of thighs, hamstrings, hips and calves are “Legs”, biceps with triceps are “Arms”); “Full body” from four groups on. Everything of that day is in it, and every exercise can be tapped. “Do it again” and “Save to my workouts” stand under it; moving it to another day and deleting it are behind “More”.

### 8. A workout of your own

New asks for a name and shows the search with ticks to choose several exercises at once. Each gets its sets and reps from the app's own rule and can be changed. The picture comes from the kind it belongs to. The four workouts of the plan stand in the same list, with “Next” on the one that is. They lose the letters: “Chest and back, heavier”, “Squats and legs”, “Chest and back, lighter”, “Deadlifts and legs”.

## Time and calories that make sense

- **Time.** What a watch or a person said counts first. Then the clock, where it is believable: between 0.6 and 1.5 times what the done sets need (40 seconds a set and its rest). Otherwise the sets themselves, as “about 20 min”, never under 5.
- **Calories.** One number in place of a range, to the nearest 10: “about 90 kcal”. (MET − 1) × kg × hours, as today, with the time above. A watch's number stands as it is.
- A tap on it says where it is from: “Worked out from your weight, your 7 sets and about 20 minutes. Your calorie target counts training already, so this is not added to your food”.
- An example: three sets of squats, two on the leg press, a plank and one set of hammer curls, ticked in a row, were two cards with “1 min” and “up to 10 kcal” each. They become one card with 7 sets, about 20 min and about 90 kcal.

## The ready workouts

28 to begin with, beside the four of the plan. Lengths and calories come from the app's own rule and facts, for 78 kg. A trainer or a physio looks at them together with the 74 movements before the Play Store.

| Kind | Workouts (minutes, about kcal) |
|---|---|
| Upper body | Chest, shoulders and triceps (45, 140), Back and biceps (45, 140), Arms and shoulders (30, 90), Upper body with dumbbells (30, 90), Push-ups and dips (15, 50) |
| Lower body | Squats and leg machines (40, 170), Hips and hamstrings (30, 120), Legs with dumbbells (30, 140), Legs with a chair (20, 90), Legs at home (15, 50) |
| Full body | One barbell (45, 190), Dumbbells, whole body (30, 130), Machines only (30, 110), Whole body at home (30, 100), One band (20, 70), Dand and baithak (15, 50) |
| High intensity cardio | Out of breath in 20 minutes (20, 140), Swings and squats (20, 170), Cardio without jumping (15, 100), Ten fast minutes (10, 100) |
| Core | Core in the gym (20, 50), Strong middle (15, 40), Planks (10, 30), Core on the floor (10, 30) |
| At home | A gentle start (20, 50), All you need is a chair (20, 90), 10 minutes, no equipment (10, 30), Wake up your body (10, 50), and everything above that needs no gym |

There is no stretching or yoga kind, because the 74 exercises hold none. It is worth making later.

## Female or Male: one coach through the whole app

The owner, 29 December 2026: “few animations are women and few are men, and the rest are in 3d mascular man one's”, then “How about female cover pics when someone selects female in the app on boarding and same for men and we'll create an animated female doing workouts too in 3D”.

- Who chose Female when starting sees the woman on every picture and the 3D woman doing every exercise. Who chose Male sees the man. No page ever shows both.
- Settings has **Coach**, with two pictures to choose from: Woman, Man. It changes who is shown and nothing else. The calories and the vitamin and mineral targets go on with what was chosen when starting. Until somebody changes it, the coach follows that choice.
- This holds for every place that shows a person: the pictures of the workouts and of their kinds, the short film of one rep, the small picture beside an exercise, its two poses, the figure that moves, “Muscles this week”, and the pictures of single muscles.

**The 3D woman.** She is the woman the owner made in Tripo, with the muscles of the app's own man fitted onto her, so the same muscles light up for the same exercise. She has her own head, tied hair, a sports top and shorts. Muscles under the cloth shine through it. She does the same 74 movements by the same rules as the man (`tests/moveform.test.ts` passes for both), with her own reach, stance and bench height where her body needs it. A trainer or a physio looks at her movements together with his before the Play Store.

**What it costs.** No credits: everything was made here from the two models. The app gets about 4 MB larger to download: her body and its bones 1.2 MB, her small pictures and poses 1.3 MB, the pictures of the workouts for both, with the short film of one rep, 1.3 MB. The body of the other coach is not loaded, so nothing gets slower.

## The pictures

The owner's own two coaches, the man and the woman made in Tripo, lit like in a photo studio, one ground colour for each kind. They stand in poses taken from our own movements. They are drawn here and cost nothing, a new workout gets its two pictures the same day, and one coach can do a rep as a short film. AI photos of people were the other way (about ₹2 for each try, and hands, bars and form that come out wrong now and then); they fell away when the owner chose the coaches.

- Every picture is there twice, once with the woman and once with the man, in the same pose, from the same side and on the same ground: 41 pictures each.
- One ground colour for each kind, all of the same depth: blue upper body, plum lower body, ochre full body, burnt orange cardio, violet core, green at home, teal walk or sport. It stands only inside the pictures. On the pages lime stays a workout and cyan a walk.
- White names on them reach 4.5 to 1, measured in the drawn picture, not in the colour.
- Upright (4:5) for a tile, wide (16:10) for the rest. 6 to 26 KB each as WebP, about 1 MB for both coaches together, in the app, so they are there without internet.
- They stand still in lists. On the page of a workout the coach does one rep, once, and not with less motion or data saver.

## What goes and what stays

Goes: the AI card, the part “Progress” inside Train, the part “Exercises” (it is the search now), the two grey bodies on cards, Edit with “Save changes”, a card for every session, “Upper body A”.

Stays: the 74 exercises, the 3D man and his checked movements, zoom and turning, the plans and changing them, the rest timer and its notification, plates and warm-up sets, “How many more could you do?”, the advice for next time, the question about a number that looks like a slip, logging for a day before, watches, the body with the muscles of the week, and everything anybody has logged. Old saves need no change to be shown this way: a day is put together from its sessions when it is drawn.

## Not part of this

Followers or a feed, prices or locked things, a coach that writes plans, stretching, sound, a watch app, more videos.

## What holds for every screen

320 px, 200% text (the tiles become one column of wide ones), dark and light, Chrome 80 and Safari 15, a tap of 48 px, less motion. The picture of a workout grows into the top of its page, a tick fills its row, the rest runs as a ring: each within 300 ms, each once. Nothing waits for the internet but the AI.

## For the owner to decide

1. Way A, or another one.
2. The 3D woman: does she look right.

Everything else above is decided by this plan unless the owner says otherwise. The calls most worth a look: one calorie number in place of a range, a tick that takes last time's numbers, and no Edit for days in the past.

## In which order

Each step can go live alone, and the first already answers half of what was said.

1. **The repairs**: the search on top, every exercise can be tapped and moves, one card for each day, time and calories that make sense.
2. **The exercise page** and a workout that goes from one to the next.
3. **The 3D woman**, and Coach in Settings.
4. **The ready workouts**, the kinds and the page of a workout, with the pictures of both coaches.
5. **My workouts** and New.
6. **The one box** that logs what is typed, with the AI behind it.
7. **History.**
