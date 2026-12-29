# Tell it your workout, 28 December 2026

On since 29 December 2026, with the owner's yes to its cost and to the privacy text. The owner asked for AI in Train that "makes it more significant", saw a mockup of this first, and then asked for it to be done.

## What it is for

Logging sets while training is the best way, and many people do not do it: they train, go home, and the day stays empty. They can now say it afterwards in one sentence, "Bench 40 kg 3 sets of 8, lat pulldown 35 kg 10 10 8, then a 20 min walk", and check what came of it.

## How it goes

1. **Train**, under the next workout and on every earlier day: "What did you train? Type it or say it, and the AI logs it". It is quieter than Start, because logging as you go is better. "Log a walk or sport" stays further down. The same card stands in the + menu under "What did you eat?", for the day that is open (since 29 December 2026: on Train alone the owner had not found it).
2. **What did you do?** Today, yesterday or another day, a box to type in or say it with the keyboard's mic, and three examples.
3. **Check your workout.** The sets and kilos in all, which workout of the plan it was (guessed from the exercises, one tap to change, or "Not from my plan"), each exercise with its picture and sets, walks and sports with their minutes, and a box to tell the AI what to change.
4. **Save** makes it a finished workout with its summary and personal bests. A walk becomes an activity.

## What was decided

- **It never guesses.** What was not said is asked for in red under the exercise, with last time's weight one tap away. Saving without it is allowed.
- **A misheard weight is caught by the app, not by the AI.** Every weight has to be among the numbers of the words, or the app asks.
- **The plan moves on correctly.** A workout of the plan counts as that one. Anything else leaves the plan where it was.
- **It shares the allowance of the meals**: 10 AI uses a day for a person, 200 for all together. No second limit to explain, and the cost has the ceiling it has today.
- **An exercise the app does not know** is kept under the person's own name for it, never turned into a similar one.
- **Not done:** a photo of a workout, advice, or anything the AI decides about weights.

## Where it is

| Part | File |
|---|---|
| What the AI is asked, and the cleaning of its answer | `supabase/functions/ai-food/workout.ts` |
| The request, with sign-in, limit and refund | `supabase/functions/ai-food/index.ts` (`workout: true`) |
| From the answer to rows, what is missing or odd, saving | `src/tell.ts` |
| The sheets | `src/views/tell.ts` |
| The way in | `tellFirst()` in `src/views/aifirst.ts`, `src/views/train.ts` |
| The switch | `TELL_WORKOUT` in `src/config.ts` |
| Tests | `tests/tellworkout.test.ts`, `tests/aiserver.test.ts` |

Found on the way and fixed for meals too: "Your meal was not added" stood on over the screen after "Open again" was tapped (`runUndo()` in `src/app.ts`).

## What the real AI showed

Forty workouts told the way people tell them (`evals/workoutcases.ts`: typed, spoken, Hinglish, Hindi, pounds, "20 a side", things nobody said, corrections) were read by the real AI on 28 December 2026, with the test key and without the live server. The last round read each of them three times: **120 of 120 exactly as said**. The rounds before it found four faults, all fixed:

- "Bench 135 lbs" came back as 135 kg in one try of two, and nothing on the screen said so. Pounds are now read from the words by the app (`weighed()` in `src/tell.ts`), whatever unit the answer has. Where it could be either, the app asks, with a button for each.
- "And then deadlifts" vanished, because it had no sets. It stays now, and the app asks.
- "Morning walk and 30 min yoga" gave the walk minutes nobody said.
- "Hamstring curls" were not known as the leg curl.

The day it was switched on, three more tries of each gave 117 of 120, and none with a wrong weight that nobody is told about. One answer had a slip in its JSON and could not be read: such a one is asked for again now, within the same one use, as for a meal (`readWorkout()`). "15 kg on each side" came out as 55 kg once (the app asked), and "pull-ups with a band" as a pull-up once: both are said plainly in the instructions now.

They run on every pull request that changes this, and alone from the Actions tab (AI test set, "Only the workouts", with how often each). None may come out with a wrong weight the app does not ask about, and nine of ten have to be exactly as said.

## How it was switched on

On 29 December 2026, with the owner's yes, in this order. The same goes for any later change of what the app asks the server:

1. The owner agreed to the cost (each workout is one AI answer, a correction is one more, all within the same 10 a day for a person and 200 for everybody) and to the new paragraph in "AI food logging" of `docs/privacy-policy.md`.
2. `ai-food` was deployed with its four files and compared with the repo (`supabase/README.md`). Older apps go on as before.
3. `TELL_IS_ON = true` in `src/config.ts` with the test at the end of `tests/tellworkout.test.ts` and `npm run privacy`, then main. Never before step 2: the app would ask a server that does not know workouts.
4. Left for the owner: in the Play Console, "Fitness info" is also sent to the AI service (`docs/STORE_LISTING.md`).

Still to be tried on a real phone: the keyboard's mic, and one workout of the owner's own.
