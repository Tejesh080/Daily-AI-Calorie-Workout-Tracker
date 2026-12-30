# Google Play store listing (draft)

Draft copy for the Indian Play Store listing. The app is called Cals and Reps, with the tagline "Daily AI calories and workouts tracker" (the name is part of the listing, not the permanent app id). Limits are Google Play's: title 30 characters, short description 80, full description 4,000. Keep claims plain: no medical claims, no promised results, no "best" or "number one".

## Title (30)
Cals and Reps: Diet & Gym

## Short description (80)
Calories in the food you cook, a workout plan, and your weight over time.

## Full description

See the calories in your dal, roti and chai.

Cals and Reps is a free app for losing fat while eating the food you already eat. Log your meals, your workouts and your weight, and see how your week is going.

FOOD
Search more than 13,000 foods, with 956 Indian dishes from the Indian Nutrient Databank: dal, sabzi, idli, dosa, poha, biryani and more. Scan the barcode of a packet, or type the numbers from its label. The foods you eat most come first, at the amount you had last time.

You see calories, protein, carbs, fat and fibre, and your vitamins and minerals beside the official Indian recommendations (ICMR-NIN 2020). If you want ideas, look through more than 400 dishes: veg, veg and egg, non-veg or Jain, sized to your calories.

WORKOUTS
Pick a gym plan for 3 or 4 days a week, or a home plan that needs no equipment. Every exercise shows you how it is done, also without internet. Tick off your sets, rest with the timer, and see what to try next time. If you like walking, set a step goal instead.

WEIGHT
Weigh in each morning and follow the average of 7 days, so one salty dinner doesn’t worry you. After about two weeks, the app works out around when you reach your goal.

YOUR DATA
Sign in with Google to start. Your log is on your phone, so the app works without internet, and your account keeps a copy for your next phone. No ads, and nothing is sold. You can delete the account and everything in it at any time.

Cals and Reps gives general fitness information, not medical advice. If you are pregnant, have a medical condition or have had an eating disorder, talk to your doctor before you diet.

## Category and tags
- Category: Health & Fitness
- Tags: calorie counter, diet plan, weight loss, workout tracker, nutrition

## Screenshots (phone, 9:16, at least 1080 px wide)
Ready to upload in `docs/store/`: the feature graphic (`feature-graphic.jpg`, 1024 x 500) and seven pictures with a caption (1080 x 1920). `scripts/screenshots.mjs --india` takes the screens with a sample veg account on Indian food, `scripts/store-art.mjs` frames them. Both were run on 27 December 2026; run them again after any visible design change. In order:
1. “What you’ve eaten, and what’s left” (`1-today`)
2. “13,000 foods, dal and dosa included” (`2-search`)
3. “Dishes that fit the rest of your day” (`3-dishes`)
4. “Your week, and what to change” (`4-week`)
5. “Workout plans for the gym or home” (`5-train`)
6. “Your weight as a calm line” (`6-weight`)
7. “Dark when your phone is dark” (`7-dark`)

A picture of AI logging (the check screen) can go second. The set in `docs/screenshots/` uses everyday foods known everywhere and is for the README.

## Data safety form
For every build since 26 December 2026, when Google sign-in was switched on. The form, the privacy policy and the app must say the same, and one form covers every version on Google Play except internal testing, so no older build goes into the closed test. Play counts everything that leaves the phone as collected. A company that only processes data for the developer (Supabase, Sentry, the AI service) is a service provider, and passing data to it is not sharing. The definitions were read on Google’s help page on 25 December 2026, not on the form itself, so compare each line with the words Play Console shows.

| Question | Answer |
|---|---|
| Does the app collect or share user data? | Yes, collects. Nothing is shared. |
| Personal info: Name, Email address, User IDs | Collected, required (the account is the way in since 28 December 2026), not processed ephemerally. Purpose: account management, app functionality. The link to the Google profile picture comes with them. |
| Health and fitness: Health info | Collected, required. Weight (also from Health Connect), body measurements, food log, water, age, height. Purpose: app functionality. |
| Health and fitness: Fitness info | Collected, required. Workouts and steps, with distance and calories burned where they come from Health Connect. Purpose: app functionality. |
| App activity: Other user-generated content | Collected, required. Names the person gives to foods, recipes, meals and workouts. Purpose: app functionality. |
| App info and performance: Crash logs | Collected, optional: off until turned on. Not shared: Sentry works only for the developer, as a service provider. Processed ephemerally: no, deleted within 90 days. Purpose: Analytics. |
| App info and performance: Diagnostics | The same. The versions of the app, the browser part and Android, and whether the phone was online. When the app finds a number that cannot be right, only which kind it is (`src/datacheck.ts`): no number, food or date. |
| App activity: App interactions | Collected, optional. Counts of the steps reached and of what failed (`src/tally.ts`), on until turned off in Settings and tied to no one; and the names of the last ten screens in a report, off until turned on. Purpose: Analytics. |
| App activity: In-app search history | Collected, optional: only the words of a search that found nothing, and only when the person taps Tell us about this food. Tied to no one. Purpose: app functionality. |
| App info and performance: Other app performance data | Not collected |
| Device or other IDs | Not collected. The only number in a report is the report’s own. |
| Location: Approximate location | Not collected. Every report says that it comes from nowhere (`NOWHERE` in `src/crash-clean.ts`), or Sentry would work out a place from the connection. |
| Messages, Photos and videos, Files | Not collected. The photos of meals stay on the phone. |
| Encrypted in transit | Yes |
| Can users create an account? | Yes, with Google (OAuth), and it is the only way in. |
| Delete account URL | `https://calsandreps.vercel.app/delete-account.html`. In the app: Settings, Back up and sync, Delete account. |
| Can users delete some of their data without deleting the account? | Yes, in the app: each entry, or Settings, Your data, Delete all my data. |
| How long is anything kept after deletion? | Backups, 7 days at most. |

AI logging is open to everyone who is signed in since 27 December 2026, so add, each processed ephemerally: **Photos** (the meal or label photo), **Other user-generated content** (the typed meal) and **Approximate location** (the country, worked out from the connection to find a packaged product). Not settled: whether the AI service keeps what it is sent. Ask it, or read its terms, before calling this ephemeral.

## Content rating
Answer the IARC questionnaire as a Health & Fitness reference app: no violence, no user-to-user communication, no gambling, no ads. Expected rating: Everyone / 3+. The app is intended for adults 18 and over, which onboarding enforces.
