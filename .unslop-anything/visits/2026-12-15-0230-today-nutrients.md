# Visit 15 December 2026: treat, Today and the Nutrients and Macros sheets (Reactor round 2)

Verdict: the look was there, the order was not. Now each card says one thing, and the Nutrients sheet reads top to bottom.

Score (organised and clear): before 4/10, after 7/10. Tasks: unchanged, nothing logged moved further than one tap.

Done:
- Spacing: section labels 28 px under the card before them and 12 px over their own.
- Week strip: the calendar is the strip's last cell (no row of its own).
- Calorie card: its label and Food log share the top row.
- Nutrients card on Today: four cells (fibre, sat fat, sodium, vitamins) with the number, what it is against in words, and a bar: lime met, orange at or near a limit, red past it.
- Nutrients sheet: opens on three groups (Keep low, Below target with the furthest first, At target), every amount written "26 of 30 g", the notes folded under "About these numbers", the chart chooses the nutrient before the period, food details as plain text after a dot, numbering restarts in each sheet.
- Weight, steps and water: one card of three rows, the line or bar on the right.
- Meals: quieter Add food and more buttons.
- Colour: carbs amber (it was nearly the calorie orange-red in light mode); below-target bars carry the emphasis.

Checked: 1,097 tests, lint, build; axe 0 rule failures in light and dark; 360 and 393 px in light and dark; wiring record kept; detector clean on the changed files.

Not checked: large Android text (needs the device check), a real phone, performance (not profiled).

Already there before this change: axe.mjs reports Tab leaving three sheets (6 focus problems), the same on the old build.

Rewritten: "Vitamins and minerals" heading in the sheet became "Keep low", "Below target" and "At target"; "26 / 30 g" became "26 of 30 g"; nutrient notes "Limit 2,000 mg", "Near the 25 g limit", "At the 25 g limit", "Past the limit", "Target met", "of 30 g"; "About these numbers".

Next: vibration with meaning (the reviewer and the owner both raised it), then the log and edit sheets.
