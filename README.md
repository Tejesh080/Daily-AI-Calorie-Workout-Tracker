<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/hero-dark.jpg">
  <img src="docs/readme/hero-light.jpg" width="100%" alt="Cals and Reps on two phones: today’s calories and protein, and a bench press workout">
</picture>

**Cals and Reps: daily AI calories and workouts tracker.**<br>
A free app for losing fat while eating the food you already eat.<br>
Log your food with its vitamins and minerals, follow a workout plan you can change,<br>
and see your weight over time. Your log stays on your phone, and the app works without internet.

[![CI](https://github.com/Tejesh080/Daily-AI-Calorie-Workout-Tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Tejesh080/Daily-AI-Calorie-Workout-Tracker/actions/workflows/ci.yml)
[![Android build](https://github.com/Tejesh080/Daily-AI-Calorie-Workout-Tracker/actions/workflows/android.yml/badge.svg?branch=main)](https://github.com/Tejesh080/Daily-AI-Calorie-Workout-Tracker/actions/workflows/android.yml)
![Android 8 and up](https://img.shields.io/badge/Android-8%2B-29281E?logo=android&logoColor=white)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-29281E?logo=typescript&logoColor=white)
![Capacitor 8](https://img.shields.io/badge/Capacitor-8-29281E?logo=capacitor&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-29281E?logo=vite&logoColor=white)
![Foods](https://img.shields.io/badge/foods-13%2C000%2B-29281E)
![Nutrients](https://img.shields.io/badge/nutrients-29-29281E)
[![MIT licence](https://img.shields.io/badge/licence-MIT-29281E)](LICENSE)
![Works offline](https://img.shields.io/badge/works-offline-29281E)

[**Open the web app**](https://calsandreps.vercel.app) · [Screens](#screens) · [Features](#features) · [Foods](#some-foods-and-what-they-give) · [Get started](#get-started) · [Roadmap](#roadmap)

</div>

---

## What it does

You log what you eat, follow a workout plan and weigh in each morning.

- **Food.** Over 13,000 foods, from oats and salmon to dal and dosa. What you eat most comes first, at the amount you had last time, and one tap logs it.
- **Nutrients.** Calories, protein, carbs and fat, and up to 25 more: vitamins, minerals, fibre, sugars, saturated fat, cholesterol and omega-3.
- **Workouts.** A gym plan for 3 or 4 days a week, or a plan for home that needs no equipment. Every exercise comes with a video, and the gym ones with a photo too.
- **Weight.** The average of the last 7 days, so one salty dinner doesn’t worry you, and around when you reach your goal.
- **Your data.** No account and no ads. Your log stays on your phone, and the app works without internet.

## Screens

<p align="center">
<img src="docs/screenshots/01-today.jpg" width="160" alt="Today: 750 of 2,240 calories left, 112 of 156 g protein, then nutrients and ideas for dinner">
<img src="docs/screenshots/03-log-food.jpg" width="160" alt="Logging dinner: a search for salmon, with baked salmon first at 140 g as last time">
<img src="docs/screenshots/04-food-detail.jpg" width="160" alt="Baked salmon, 140 g: 384 kcal, 36 g protein, and its vitamins and minerals">
<img src="docs/screenshots/06-nutrients.jpg" width="160" alt="The day’s vitamins and minerals, each beside its daily target">
<br>
<img src="docs/screenshots/10-workout.jpg" width="160" alt="In a workout: barbell bench press with last time’s sets, the plates for each side and the rest timer">
<img src="docs/screenshots/12-weight.jpg" width="160" alt="Weight: weigh-ins as dots, the 7-day average as a line, and around when the goal is reached">
<img src="docs/screenshots/08-meals.jpg" width="160" alt="Explore on the Meals tab: dishes for this meal of the day, with their calories and protein">
<img src="docs/screenshots/14-today-dark.jpg" width="160" alt="Today in dark mode">
</p>

<p align="center"><sub>All 17 screens are in <a href="docs/screenshots/README.md">docs/screenshots</a>, and the same screens with Indian food in <a href="docs/screenshots/india/README.md">docs/screenshots/india</a>.</sub></p>

## Features

### Today

- The calories you have left, with protein, carbs and fat under them and one line about the nutrients, then the meals of the day.
- Every number opens the food behind it, one tap from changing it.
- Look at any day from the week strip and log straight into it.
- Weight, steps and water on the same screen, each with a goal you choose.
- No streaks that reset. The header counts the days with food logged in the last 7, so one missed day costs one day.

### Food

- **Search over 13,000 foods** by their everyday names: chapati, dahi, capsicum, fries, donut, flat white.
- Amounts are what people have in a kitchen (a bowl, a glass, 2 chapatis, a tablespoon) or exact grams.
- **One tap** on the + logs your usual amount. “Add and pick another” keeps the sheet open for the next food.
- **Copy** yesterday’s breakfast, or all of yesterday.
- **Scan a barcode** (product data from Open Food Facts), **type the numbers from a food label**, or log **only the calories**.
- **Recipes** from raw ingredients, and **save a meal** you eat often as one food.
- **Change anything** you logged: name, amount, nutrition, meal, day and time. Move a whole meal in one go.
- A **food log** of every day, and a spreadsheet of it.

### Nutrients and targets

- Up to 29 nutrients per food: energy, protein, carbs, fat, saturated fat, sugars, fibre, 8 minerals (sodium, potassium, calcium, iron, magnesium, zinc, phosphorus, selenium), 11 vitamins (A, C, D, E, K, B1, B2, B3, B6, folate, B12), cholesterol and omega-3 (EPA and DHA).
- The day’s vitamins and minerals against 20 daily targets, with limits for sodium and saturated fat.
- Targets follow ICMR-NIN 2020 for adults of your age and sex, with general adult values where it gives none.
- Calories from the Mifflin-St Jeor equation, your activity and a weekly pace you pick. Targets never go below 1,500 kcal for men or 1,200 kcal for women, custom targets included.
- A food logged with only its calories, or from a label, has no vitamins and minerals of its own. They are estimated from the closest database food and marked “about”.

### Workouts

- **Three plans:** a gym plan for 4 days a week (upper body one day, legs the next), one for 3 days, and one for home with no equipment. If you like walking, set a step goal instead.
- 22 gym exercises and 7 for home, each with a YouTube technique video and short tips. The gym ones have a photo too, the home ones a drawing.
- **Change the plan:** rename workouts, swap, add, remove or move exercises, change sets, reps and rest, or do two exercises with no rest between them.
- **Change a workout on the day** (when a machine is busy, or with an exercise of your own) without touching the plan, or keep the change for next time.
- **Plates for each side** of a 20 kg bar and **warm-up sets** under every barbell lift.
- After a set you can say how many more you could have done. The app then says what to try next time: more weight, or one more rep.
- A **rest timer** that, in the Android app, still tells you when rest is over with the phone locked.
- **Sets per muscle** this week, personal bests, and the heaviest you could lift once, worked out for the main lifts.
- Log a walk, a run or a sport too. Import past workouts from **Strong** or **Hevy**, and food from **MyFitnessPal**.

### Progress

- Weight with a 7-day average and, after about 2 weeks of weigh-ins, around when you reach your goal at the pace of the last 4 weeks.
- Charts of weight, calories, protein, steps and water from a week up to a year. Days with nothing logged are gaps, never zero.
- What your log says about how you eat: your days of the week, your meals, and one thing worth changing next, with dishes for it.
- Body measurements in centimetres or inches: waist, hips, chest, arm and thigh.
- A check-in every week that suggests at most one change to your calories, and never less than the lowest target.
- Past workouts to look back on, fix or delete.

### Meals and groceries

- 409 dishes to look through, for veg, veg and egg, non-veg or Jain, each sized to your calories. Explore shows those that fit what is left of today, one tap logs a dish, and foods you don’t like can be left out. Search by dish or ingredient, or start with those high in protein or lighter.
- A meal plan if you want one: start it, swap any dish, pause it or stop it. Nothing counts as eaten until you log it.
- Your own recipes, the dishes you saved and the meals you often have, each one tap from the log.
- A grocery list for the next seven days of the plan, in amounts you can buy, grouped like a kitchen. Only the prices you type yourself are added up.

### On Android

- A **home screen widget** with calories left, protein and water.
- **Steps from Health Connect.** The app asks to read steps only, and never writes anything.
- Optional **reminders** to weigh in, log food and train.
- Follows the phone’s **dark mode** and **text size**, and gives a short buzz when something is logged.
- **Backups** and the food log spreadsheet saved through the share sheet, and **delete all my data** in Settings.

### Privacy

Your food, weight, workouts and profile stay on your phone. The app talks to other services only in these cases:

| Service | When | What it gets |
|---|---|---|
| Open Food Facts | You scan or type a barcode | The barcode number |
| Open Food Facts, asked by the app’s server | You describe a packaged product to the AI (testers only today) | The product’s name and brand |
| YouTube (privacy-enhanced mode) | You play a technique video | The video request |
| Sentry | Something in the app fails, and you turned error reports on (they are off unless you do) | What broke, on which screens, and the versions of the app, the browser and Android or iOS. Never food, weight, a name or anything typed |
| AI meal logging (testers only today) | You describe or photograph a meal | The text or photo, through the app’s server (Supabase) to an outside AI service. For a packaged product also the country, to find it as it is sold there |
| Vercel Web Analytics | You use the website (not the Android app) | Page views: the screen name, page address, referring site, and the browser, operating system, device type and country worked out from the request, with no cookies |

The website is hosted on Vercel, which, like any web host, sees standard request details. In the Android app a technique video plays through a small page on that website, so Vercel also sees which video was asked for. The full privacy policy is in [docs/PRIVACY.md](docs/PRIVACY.md), and [SECURITY.md](SECURITY.md) explains how to report a security problem.

## Some foods and what they give

The food database has 13,285 foods from USDA FoodData Central, the Indian Nutrient Databank and IFCT 2017, each with up to 29 nutrients per 100 g. Here is what some of them come to, worked out from `public/foods.json` exactly as the app does it.

**Everyday staples**

| Food | kcal | Protein |
|:---|--:|--:|
| Rolled oats<br><sub>1 serving, 40 g</sub> | 152 | 5 g |
| Boiled egg<br><sub>1 egg, 50 g</sub> | 72 | 6 g |
| Banana<br><sub>1 banana, 126 g</sub> | 122 | 1 g |
| Apple<br><sub>1 medium, 200 g</sub> | 122 | <1 g |
| Greek yogurt, nonfat<br><sub>1 pot, 170 g</sub> | 100 | 18 g |
| Wholemeal toast<br><sub>1 slice, 33 g</sub> | 92 | 4 g |
| Avocado<br><sub>1 fruit, 150 g</sub> | 240 | 3 g |
| Peanut butter<br><sub>2 tbsp, 32 g</sub> | 191 | 7 g |
| Chicken breast, grilled<br><sub>1 breast, 120 g</sub> | 211 | 36 g |
| Salmon, baked<br><sub>1 fillet, 140 g</sub> | 384 | 36 g |
| White rice, cooked<br><sub>1 cup, 158 g</sub> | 204 | 4 g |
| Pasta, cooked<br><sub>1 cup, 140 g</sub> | 220 | 8 g |
| Broccoli, cooked<br><sub>1 cup, 155 g</sub> | 64 | 4 g |
| Baked potato<br><sub>1 medium, 285 g</sub> | 265 | 7 g |
| Latte<br><sub>1 cup, 240 g</sub> | 103 | 7 g |

**From around the world**

| Food | kcal | Protein |
|:---|--:|--:|
| Cheese pizza<br><sub>1 large slice, 119 g</sub> | 317 | 14 g |
| Hamburger<br><sub>1 burger, 145 g</sub> | 418 | 25 g |
| French fries<br><sub>1 medium serve, 145 g</sub> | 452 | 5 g |
| Croissant<br><sub>1 medium, 57 g</sub> | 231 | 5 g |
| Bagel<br><sub>1 regular, 105 g</sub> | 277 | 11 g |
| Pancakes<br><sub>2 medium, 100 g</sub> | 282 | 7 g |
| California roll<br><sub>6 pieces, 180 g</sub> | 169 | 5 g |
| Chicken ramen<br><sub>1 cup, 245 g</sub> | 309 | 17 g |
| Pho<br><sub>1 cup, 245 g</sub> | 189 | 14 g |
| Pad Thai with chicken<br><sub>1 cup, 200 g</sub> | 308 | 16 g |
| Seafood paella<br><sub>1 cup, 240 g</sub> | 343 | 19 g |
| Falafel<br><sub>3 patties, 51 g</sub> | 262 | 4 g |
| Hummus<br><sub>2 tbsp, 30 g</sub> | 73 | 2 g |
| Kimchi<br><sub>1 cup, 150 g</sub> | 23 | 2 g |
| Mac and cheese<br><sub>1 cup, 230 g</sub> | 513 | 20 g |
| Doughnut<br><sub>1 doughnut, 60 g</sub> | 260 | 3 g |
| Vanilla ice cream<br><sub>1 small cup, 120 g</sub> | 248 | 4 g |
| Tiramisu<br><sub>1 piece, 175 g</sub> | 618 | 10 g |

**From India.** The database has over 950 Indian dishes, marked veg, egg or non-veg the way Indian food labels are, with Jain-friendly dishes noted.

| Food | kcal | Protein |
|:---|--:|--:|
| Roti or chapati<br><sub>1 chapati, 36 g (INDB)</sub> | 73 | 2 g |
| Dal tadka<br><sub>1 bowl, 150 g (home recipe)</sub> | 137 | 6 g |
| Paneer<br><sub>50 g (IFCT 2017)</sub> | 153 | 9 g |
| Idli<br><sub>2 idlis, 50 g (INDB)</sub> | 69 | 2 g |
| Masala dosa<br><sub>1 dosa, 210 g (INDB)</sub> | 347 | 7 g |
| Chicken biryani<br><sub>1 cup, 196 g (USDA)</sub> | 204 | 14 g |
| Samosa<br><sub>1 samosa, 74 g (INDB)</sub> | 214 | 2 g |
| Butter chicken<br><sub>200 g (INDB)</sub> | 274 | 22 g |
| Naan<br><sub>1 naan, 53 g (INDB)</sub> | 152 | 4 g |
| Chai with milk and sugar<br><sub>1 cup, 150 g (home recipe)</sub> | 55 | 2 g |

<sub>The staples and world dishes all come from USDA FoodData Central. INDB dishes are estimates of standard recipes; deep-fried ones count only the oil they absorb. Home recipes are worked out from USDA ingredients (IFCT 2017 for paneer) for a typical home version. Numbers are rounded the way the app rounds them.</sub>

<details>
<summary><b>Where the 13,285 foods come from</b></summary>

| Source | Foods | What it adds |
|---|--:|---|
| USDA FoodData Central, SR Legacy | 7,026 | Raw and basic foods with detailed nutrients |
| USDA FoodData Central, FNDDS 2021 to 2023 | 5,279 | Foods and dishes as people eat them, with household portions |
| Indian Nutrient Databank (INDB) | 957 | Indian dishes as standard recipes, tagged veg, egg, non-veg and Jain |
| Home recipes | 22 | Everyday Indian dishes built from USDA ingredients (IFCT 2017 for paneer), such as dal tadka, poha and rajma |
| IFCT 2017 (ICMR-NIN) | 1 | Paneer, where the USDA figure was wrong |

Barcodes add any packaged food from Open Food Facts, and your own foods and recipes sit alongside. The database is built by scripts in [scripts/](scripts/) and never edited by hand.

</details>

<details>
<summary><b>AI meal logging (built, in testing)</b></summary>

Describe a meal in words, or take a photo of the plate or of a nutrition label, and check every item before anything is saved: rename it, set exact grams or change any number. Numbers read off a label are used as printed. It runs through a server function so no key is ever in the app, and it is tested against a set of real meals with known answers (`npm run eval`).

It works today for testers only. It will come with an optional ₹30 a month tier after launch; food search, meal plans, workouts, progress and the shopping list stay free.

</details>

## How it is built

- **Vanilla TypeScript** (strict) with **Vite 8**. No UI framework: each screen is a function that returns HTML, with one delegated click handler.
- **Capacitor 8** wraps the same build as the Android app (target API 36, Android 8 and up).
- **IndexedDB** on the device, with old saves always migrated forward.
- **Google Sans Flex**, with its rounded ends, for every word, and the figures of **Red Hat Display** for big numbers. Size does the work, not weight, and colour is only for data.
- **Vitest**, with about 2,000 tests, including guards for the wording, design tokens, animation length, accessibility, start-up speed, the content security policy and loading old backups.
- **CI** on every pull request: lint, tests, type check, build, dependency audit and an Android build.
- An **Android device check** drives every screen on Android 15 and 16 emulators in light, dark and large text.
- An **axe-core** accessibility audit script for every tab and the main sheets, in light and dark mode.

```mermaid
flowchart LR
  subgraph phone["On your phone"]
    views["Screens<br/>src/views"] --> state["State and routes<br/>src/app.ts"]
    state --> idb[("IndexedDB<br/>your log")]
    views --> search["Food search<br/>src/foods.ts"]
    search --> foods[("foods.json<br/>13,285 foods")]
  end
  search -. "barcode number" .-> off["Open Food Facts"]
  views -. "technique videos" .-> yt["YouTube, privacy-enhanced"]
  views -. "videos in the Android app" .-> relay["Video page on the website<br/>(Vercel)"]
  relay -.-> yt
  state -. "error reports, if you turn them on" .-> sentry["Sentry"]
```

## Get started

You need **Node 22**. Python 3 with `openpyxl` is only needed to rebuild the food database.

```bash
npm ci
npm run dev
```

Open the address Vite prints. Everything you log is stored in that browser, so try anything.

- `npm run dev`: local dev server
- `npm run lint`: ESLint
- `npm test`: all Vitest tests (they must pass before any commit)
- `npm run build`: type check, then a production build into `dist/`
- `npm run preview`: serve `dist/`, used by the screenshot and accessibility scripts
- `npm run android`: build, then copy into `android/` to open in Android Studio
- `npm run data`: rebuild `public/foods.json` and the meal plans (fetch the source data first)

**Food data:** before `npm run data`, download the source data with `scripts/fetch_usda.sh` and `scripts/fetch_indb.sh`.

**Android:** install Android Studio, run `npm run android`, open the `android/` folder, turn on USB debugging on your phone and press Run. Signing and release steps are in [docs/ANDROID.md](docs/ANDROID.md) and [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

**Screenshots:** the scripts use Playwright, which is not one of the app's dependencies. Install it once with `npm i -g playwright && playwright install chromium`, and run the scripts with `NODE_PATH=$(npm root -g)` so Node can find it. Run `npm run build`, then, with `npm run preview` running, `node scripts/screenshots.mjs` retakes the set in `docs/screenshots/` (add `--india` for the Indian set) and `node scripts/readme-art.mjs` redraws the banner at the top of this page from those screenshots.

<details>
<summary><b>Project structure</b></summary>

```
src/
  main.ts            start-up and the delegated click, submit and keydown handlers
  app.ts             shared state, hash routes, render(), sheets, toasts, save()
  views/             one file per screen or sheet (today, food, train, progress and more)
  foods.ts           food database loading, search and barcode lookup
  portions.ts        amounts as people say them (a glass, 2 chapatis)
  names.ts           food names as people say them
  nutrients.ts       energy and macro targets, vitamin and mineral targets, the calorie floor
  logic.ts           daily log, totals, copying meals, activities, programme editing
  menu.ts            the app's dishes: lists, search, logging and saving one
  fits.ts            which dishes fit what is left of today
  leaveout.ts        the foods someone leaves out of the dishes
  mealplan.ts        the meal plan someone started
  dishes/            a picture for each main dish, named after it
  session.ts         workouts: swaps, paired exercises, next-time advice, rest alerts
  trend.ts           weight trend, goal date and the trend charts
  state.ts           the saved State, migrate() for old saves, IndexedDB
  data/              built-in workout plans, meal plans and grocery data
  styles.css         the theme tokens and all styles
public/
  foods.json         the generated food database
  demos/             a photo for each gym exercise
scripts/             data builders, screenshots, accessibility audit, Android device check
tests/               Vitest tests
android/             the Capacitor Android project, with the home screen widget
supabase/            database migrations and the AI server function
evals/               the AI test set
docs/                plans, specs, the privacy policy, store listing and release checklist
```

</details>

## Roadmap

Before the first launch, a free app on Google Play in India:

- [ ] Google sign-in and cloud sync, with account deletion in the app and on the web (the database and sync engine are built and tested)
- [ ] Google Play release: final icon and feature graphic, then a 14-day closed test with at least 12 testers

After the launch:

- [ ] An optional ₹30 a month tier through Google Play Billing, which switches on AI meal logging
- [ ] Australia

Recently added: dishes to look through and a meal plan of your own, a calmer Today, foods and amounts in everyday words, three workout plans, trends for every number, steps from Health Connect, a home screen widget, reminders, and imports from Strong, Hevy and MyFitnessPal.

Where the build stands in detail: [docs/NEXT.md](docs/NEXT.md).

## Contributing

Ideas and bug reports are welcome as issues. Before a pull request, read [CONTRIBUTING.md](CONTRIBUTING.md); the full rules for people and coding agents are in [AGENTS.md](AGENTS.md). Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Credits

- **Food data:** [USDA FoodData Central](https://fdc.nal.usda.gov/) (SR Legacy and FNDDS 2021 to 2023, public domain).
- **Indian dishes:** [Indian Nutrient Databank](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-) (Vijayakumar, Dubasi, Awasthi and Jaacks, 2024).
- **Paneer:** Indian Food Composition Tables 2017 (ICMR-NIN).
- **Barcode data:** [Open Food Facts](https://world.openfoodfacts.org/) (Open Database Licence).
- **Barcode reader**, in browsers without one of their own: [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT) with [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp) (Apache 2.0), licences in [public/licences.html](public/licences.html).
- **Nutrient targets:** ICMR-NIN Nutrient Requirements for Indians, 2020.
- **Exercise photos:** [Free Exercise DB](https://github.com/yuhonas/free-exercise-db). Technique videos play from YouTube and belong to their creators.
- **Type:** [Google Sans Flex](https://github.com/googlefonts/googlesans-flex), the figures of [Red Hat Display](https://github.com/RedHatOfficial/RedHatFont) and the rupee sign of [Figtree](https://github.com/erikdkennedy/figtree) (SIL Open Font Licence, in [public/licences.html](public/licences.html)).
- Exercise figures, empty-state drawings and the icons in this README are original drawings.

## Licence

The code is open source under the [MIT licence](LICENSE): use it, change it and share it, keeping the copyright notice. The food data, exercise photos, font and barcode reader listed under Credits keep their own terms.

---

<sub>Cals and Reps provides general fitness and wellness information. It is not a medical device and does not provide medical advice, diagnosis or treatment. It is meant for adults 18 and over.</sub>
