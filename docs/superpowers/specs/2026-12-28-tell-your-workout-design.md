# Tell it your workout, 28 December 2026

Built on the work branch and switched off. The owner asked for AI in Train that "makes it more significant", saw a mockup of this first, and then asked for it to be done.

## What it is for

Logging sets while training is the best way, and many people do not do it: they train, go home, and the day stays empty. They can now say it afterwards in one sentence, "Bench 40 kg 3 sets of 8, lat pulldown 35 kg 10 10 8, then a 20 min walk", and check what came of it.

## How it goes

1. **Train**, under the next workout: "Already trained? Tell it what you did, in your own words". It is quieter than Start, because logging as you go is better. "Log a walk or sport" stays further down.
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

## To switch it on

In this order, each step only with the owner's yes. **No real AI answer has been read by it yet**: everything so far ran on made-up answers.

1. The owner agrees to the cost: each workout is one AI answer, about as large as a described meal, and a correction is one more. They count into the same 200 a day.
2. The owner agrees to the privacy text. In `docs/privacy-policy.md`, "AI food logging" has to say that a workout described in words goes the same way (then `npm run privacy`), and the answers for Google Play in `docs/STORE_LISTING.md` have to name it. A workout is fitness information, so "Fitness info" is shared with the AI service there.
3. The words of the sheet "AI logging" (`src/views/pro.ts`) speak of meals only.
4. Deploy `ai-food` with its four files (`supabase/README.md`), after comparing the live ones with the repo. Older apps go on as before.
5. Try about 20 real sentences, Hinglish, pounds and "20 a side" among them, and look at the weights first. Put them into `evals/`.
6. `TELL_IS_ON = true`, the test at the end of `tests/tellworkout.test.ts`, the Android check, then main.
