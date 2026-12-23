# Reactor theme

Status: asked for by the owner on 14 December 2026, from two reference screenshots of a dark "instrument panel" dashboard, with a dark and a light version. It replaces the Warm Paper theme (`2026-12-09-warm-paper-theme-design.md`) and changes no features. It is rolled out one section at a time, and the owner approves each section before the next starts.

Changed since: the type is Red Hat (`2026-12-23-typography-design.md`), and lime is no fill for buttons any more, the glass is calmer and rows stand in one card (`../plans/2026-12-23-quieter-instrument.md`). `AGENTS.md` describes the look as it is now.

## Taken from the reference

- Dark first: a charcoal page (#0E0F0C), near-black cards (#18191A), and one card in the other colour for the calories: cream (#F1EEE5) in dark mode. Light mode mirrors it: a stone page (#E8E6DE), cream cards (#FBFAF6) and a black calorie card (#141513).
- One accent: lime #D4FF3A. In dark mode it is a fill behind black text; in light mode the accent is black with lime text, because lime on cream has no contrast. Tokens `--acc` and `--acc-ink`.
- Data colours: lime protein and progress (#5E8A00 in light mode for text contrast), orange-red calories eaten and today, orange carbs, periwinkle fat, cyan water, grey for other nutrients, pink-red only past a limit.
- Type: Archivo Variable at width 112 to 125% and weight 800 (`--disp`) for big numbers, meal names and card titles; JetBrains Mono (`--mono`) for small uppercase labels; Inter for everything else. All bundled, so the app works offline.
- Numbered labels: every section label and card label on a screen is numbered by a CSS counter ("01 / Calories"); the number is hidden from screen readers.
- Shapes: the calorie ring is cut into 48 ticks, like a gauge; bar tracks are thicker (10 px) and striped.

## Left out on purpose

- The reference's invented names ("Caloric turbine", "Studio fader desk", "Hydro vessel"): labels stay plain English.
- The pill bar floating over the content: the tab bar stays docked, with the + in the middle.
- Fasting, sleep, habits and "autophagy prep": features the app does not have, and a health claim.
- All-caps body text and a third, italic script face.

## Rollout

1. Tokens, fonts, header, tab bar and Today (done 14 December 2026).
1b. Today and the Nutrients and Macros sheets organised (15 December 2026): one spacing scale, nutrient cells instead of grey rings (lime met, orange at or near a limit, red past it, always with words), the Nutrients sheet in three groups (Keep low, Below target, At target), every amount "26 of 30 g", weight, steps and water as one card of rows, carbs amber.
2. Then, one at a time once the owner approves: the log and edit sheets, Meals, Train and the workout, Progress, Shop, Settings and welcome, the Android widget, and the store screenshots.

The rules of the app stay: motion within 300 ms (one exception since 23 December 2026, the moment a day goes over its calorie target, see Motion in `AGENTS.md`), WCAG AA contrast (`scripts/axe.mjs` 0 rule failures in light and dark), large-text rules, the docked +.
