# Warm Paper theme

Status: asked for by the owner on 9 December 2026 ("make the app look more appealing and sleek ... keep doing whatever you can to upgrade the looks of the app overall"). Replaces the Porcelain Glass theme (`2026-11-26-porcelain-glass-theme-design.md`), keeping everything the app does.

## Where it comes from

One design of the Today screen from Juice, a design model, briefed with the screen's real content (sample day: 810 kcal left, 94 of 156 g protein, the four meals, weight, steps and water). Juice's page is the design direction; every screen is built from its system. The owner chose not to buy more Juice credits, so further screens are built from this one page.

## The system

- **Page and surfaces:** a warm off-white page (#F7F6F1), flat white cards with 28 px corners, no shadows, no glass blur, no colour blooms. Inner boxes are soft off-white (#FAF9F5) with 14 px corners. Hairline borders (#E2E1DA) only on pills, buttons and the tab bar.
- **Ink:** warm near-black (#29281E) for text and the main buttons; a warm grey (#6B6A62) for secondary text. Juice's lighter greys failed WCAG AA for small text, so secondary text is darker than on the Juice page (owner's accessibility rule).
- **Colour is for data:** sage (#568876) for protein and anything progressing; amber (#E0A575) for calories eaten; terracotta (#C17E58) for today and warnings; tan (#D49C6C) and soft gold (#E5B878) for carbs and fat; grey (#9C9B95) for the other nutrients; a deep red (#B44A35) only for over a limit. Dark mode has its own lighter steps of the same hues on #141412 with #1E1E1B cards.
- **Type:** Inter (bundled with `@fontsource/inter`, so it works offline), 400 to 700. Numbers are bold and tightly tracked (-0.035em) instead of light. Screen titles 21 px bold; section headings are small uppercase labels (12 px, 0.06em tracking, grey).
- **Shell:** the header sits on the page colour; the days-logged pill and settings button are white with a hairline border. The tab bar is solid white along the bottom with a hairline top border, active tab in ink and bold; the round ink + button is docked in the middle of the bar, between Meals and Train, raised above it (D9; the pill skips it).
- **Icons:** quiet, ink on a soft tile, not coloured chips.
- **Motion and accessibility:** the app's own rules stay: every animation within 300 ms (Juice's page used up to 800 ms; since 23 December 2026 there is one exception, the moment a day goes over its calorie target, see Motion in `AGENTS.md`), reduced motion turns it off, WCAG AA contrast (`scripts/axe.mjs` reports 0 failures in light and dark).
- **Pictures:** Juice's page used food photographs of the sample dishes. The app keeps its own drawn plate icons and figures (`src/illustrations.ts`), because a photo of one dish cannot stand for whatever the person logged.

## Today

Built in the Juice page's layout, top to bottom:

- **Week strip:** each day is its calorie ring with the date inside and the weekday under it. The day on screen sits on a white card with a hairline border; today's date is terracotta.
- **Calorie card** (opens the food log): "Today's budget", what is left in large bold numbers, what was eaten under it. The ring beside it is the day split in two: an amber arc for what was eaten and a sage arc for what is left, with a small gap where they meet (`calArcs()` in `src/views/todaybits.ts`); over the target the amber arc closes the circle in red. Juice repeated the number left in the ring's centre; the app shows the share of the target eaten instead, so the card says two things, not one twice. A protein strip under a hairline: a short sage bar, "Protein 94 / 156 g", and "Food log" on the right.
- **Macros and nutrients card:** protein, carbs and fat in three columns with a bar each (opens the Macros sheet), then fibre, saturated fat and sodium as rows with a grey bar and the amount (red when over a limit), and a soft "Vitamins and minerals, 6 of 20 at target" row (all of it opens the Nutrients sheet). The four coloured icon chips of the old tiles are gone.
- **Meals:** one card, the meals divided by hairlines. Each has its name and the time it was logged, the calories on the right, then its plate picture on a small square beside its foods, each food its own 44 px button with the amount logged under its name (one tap from being changed; with several foods each shows its calories), and the protein in sage. Under it the "Add food" pill and, for several foods, the quieter "Time and day" and "Save as meal". An empty meal has a filled "Log dinner" pill on its header, since your own logging leads, and the plan meal as a soft suggestion ("From your meal plan", with a quieter Log it, Swap, Hide).
- **Body and habits:** weight and steps side by side, water across. Small grey labels, a bold number, a sage line for good news ("On pace for ...", "Goal reached"), sage bars. Weight has its 14-day sparkline in sage next to the log button. The steps tile no longer repeats the week as dots; the steps sheet has the week.

## Other screens

Every other screen uses the same parts as Today, so nothing looks like it came from an older version:

- **Lists and cards:** the food search results, the AI check list, the plan meals on Meals, the quick add form and the loading shimmers are flat white cards with the 28 px corner, no border and no shadow, like every other card. Ghost buttons have no shadow either.
- **Meal pictures:** Meals shows each plan meal's plate on the same small square as Today (`thumb()` in `src/views/today.ts`), and a plan suggestion on Today uses the full-colour plate, not a faded one.
- **Data colours:** the calories chart on Progress is amber (eaten), steps and the weight line are sage, the steps week bars are sage (faint on days below the goal), the sets per muscle bars on Train are sage when a muscle has enough sets and a paler sage before that, and the strength sparklines are sage. The nutrient rings in the Nutrients sheet follow Today: grey for fibre, saturated fat and sodium, sage for vitamins, red only past a limit.

## Android

The window background, navigation bar (now white like the tab bar), status bar colour and the home screen widget (white card, warm ink, amber calorie bar) follow the same palette.

## Order of work

1. The system across the app (tokens, font, cards, shell, data colours).
2. Today rebuilt in the Juice page's layout: the calorie card with the protein strip, one macros and nutrients card, meals in one card, and the body and habits grid.
3. Every other screen checked against the system and polished.
