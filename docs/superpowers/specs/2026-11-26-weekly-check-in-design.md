# Weekly check-in, design (short)

Built 26 November 2026 under Shivam's standing instruction to keep building; flagged to him in chat.

## Intent

Most people stall on a cut and don't know whether to eat less, log better or wait. A weekly look at the last 7 full days, with at most one small, safe suggestion, keeps the target honest without the user doing the maths.

## What it shows

A card at the top of Progress once there is at least a week of history (a food log or weigh-in on or before the first day of the week checked):

- days logged out of 7, average kcal on logged days against the target, days at 90% or more of the protein target, workouts against planned gym days (a tick on tiles that met the bar)
- the 7-day weight average and its change on the week before
- one piece of advice, first match wins:
  1. fewer than 4 days logged: log more first
  2. average under the calorie floor (1500 men, 1200 women) and more than 20% under target: that is very little; eat closer to the target, or log the rest
  3. average more than 10% over target: hit the target before changing it. Skipped for a week after the target changed, since that week was eaten to the old one
  4. the target changed less than 14 days ago, by the check-in or by hand: wait
  5. no weigh-in in the week checked: keep the target and weigh in. Old weigh-ins never change it
  6. losing faster than 1.2 kg a week: offer to raise the target by 150 kcal
  7. at the goal weight: say so, never offer less
  8. 7-day average not at least 0.2 kg lower than 3 weeks ago: offer to lower the target by 150 kcal, never under the floor; at the floor, suggest more walking and weighing portions instead. A gain is called a gain, not "no real change". It takes as many weigh-ins as rule 6 does (four over three weeks, or five over ten days); with fewer, say that there are too few and that once a week is enough
  9. otherwise: on track

  Rules 2, 5 and 7 and the exceptions in 3, 4 and 8 were added on 22 December 2026, after the first version cut targets again and again on old weigh-ins and told people at their goal to eat less. The number of weigh-ins in rule 8 was added on 23 December 2026: two of them, three weeks apart, had been enough to be told to eat less.
- "Not now" on Today puts the card away for 7 days

## Constraints

- No medical claims; the copy suggests, the user taps to apply.
- Applying sets custom targets: protein and fibre kept, fat 25% of energy, carbs the rest. Settings can recalculate at any time.
- `prefs.adjusted` (optional ISO date) records a change of 50 kcal or more, wherever it was made (`setTargets()`), for the 14-day wait. Old saves load without it.
- The weigh-in card gives no advice of its own, so it isn't given twice.

## Approaches considered

- Automatic target changes (MacroFactor style): rejected for version 1; a silent change to calories is a bigger trust ask than a suggestion.
- Advice only, no button: rejected; the one-tap change is the useful part.
- One card with one suggestion (chosen).
