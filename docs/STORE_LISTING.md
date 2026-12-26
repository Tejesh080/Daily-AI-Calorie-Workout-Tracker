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
Search more than 13,000 foods, with 957 Indian dishes from the Indian Nutrient Databank: dal, sabzi, idli, dosa, poha, biryani and more. Scan the barcode of a packet, or type the numbers from its label. The foods you eat most come first, at the amount you had last time.

You see calories, protein, carbs, fat and fibre, and your vitamins and minerals beside the official Indian recommendations (ICMR-NIN 2020). If you want ideas, look through more than 400 dishes, or start a meal plan: veg, veg and egg, non-veg or Jain, sized to your calories.

WORKOUTS
Pick a gym plan for 3 or 4 days a week, or a home plan that needs no equipment. Every exercise comes with a video, and the gym ones with a photo too. Tick off your sets, rest with the timer, and see what to try next time. If you like walking, set a step goal instead.

WEIGHT
Weigh in each morning and follow the average of 7 days, so one salty dinner doesn’t worry you. After about two weeks, the app works out around when you reach your goal.

GROCERIES
If you follow a meal plan, it makes the shopping list for the next seven days. Type what you pay, and it adds up the week.

YOUR DATA
There is no account. Your food log and weight stay on your phone, and the app works without internet.

Cals and Reps gives general fitness information, not medical advice. If you are pregnant, have a medical condition or have had an eating disorder, talk to your doctor before you diet.

## Category and tags
- Category: Health & Fitness
- Tags: calorie counter, diet plan, weight loss, workout tracker, nutrition

## Screenshots (phone, 9:16, at least 1080 px wide)
The screens are in `docs/screenshots/india/` (1080 x 2160, made by `scripts/screenshots.mjs --india` with a sample veg account on Indian food, retaken on 23 December 2026). They still need framing with a caption before the upload; the set framed on 26 November shows the old look. In order:
1. “What you’ve eaten, and what’s left” (`01-today`)
2. “Indian food with its vitamins and minerals” (`04-food-detail`)
3. “Dishes for veg, egg, non-veg and Jain” (`08-meals`)
4. “A check-in every week” (`11-progress`)
5. “Plans for the gym or home” (`09-train`)
6. “Your weight over months” (`12-weight`)
7. “A grocery list for the week” (`13-shop`)

Once Pro is live, add “Describe a meal or take a photo” (the AI check screen) as the second one. Retake the set after any visible design change. The set in `docs/screenshots/` uses everyday foods known everywhere and is for the README.

## Data safety form (current build)
Error reports are the only thing the app collects, and only from who turned them on. What Google calls collected is what leaves the phone, also when it goes to a company that works for the developer (Sentry), and passing data to such a company is not sharing.

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | Yes. It collects and shares nothing. |
| Is all of the user data collected by your app encrypted in transit? | Yes |
| Can users create an account? | No |
| Do you provide a way for users to request that their data is deleted? | No, but user data is automatically deleted within 90 days. A report does not say whose it is, so one person’s cannot be looked up. What stays on the phone does not count as collected. |
| App info and performance: Crash logs | Collected. Not shared: Sentry works only for the developer, as a service provider. Processed ephemerally: no. Users can choose whether it is collected: off until turned on. Purpose: Analytics. |
| App info and performance: Diagnostics | The same. The versions of the app, the browser part and Android, and whether the phone was online. When the app finds a number that cannot be right, only which kind it is (`src/datacheck.ts`): no number, food or date. |
| App activity: App interactions | The same. The names of the last ten screens in a report. |
| App info and performance: Other app performance data | Not collected |
| Device or other IDs | Not collected. The only number in a report is the report’s own. |
| Location: Approximate location | Not collected. Every report says that it comes from nowhere (`NOWHERE` in `src/crash-clean.ts`), or Sentry would work out a place from the connection. |
| Health and fitness, Personal info, Messages, Files | Not collected. Food logs and weights stay on the phone. |

One form covers every version on Google Play except internal testing, so the first build for the closed test has to be one with these reports (25 December 2026 or later). AI logging by tester code (photos, typed meals, the country) still has to be settled before that test.

## Data safety form (once Google sign-in is on)
Use these answers with the build that has `GOOGLE_WEB_CLIENT_ID` set, never before: the form, the privacy policy and the app must say the same. Play counts everything that leaves the phone as collected. A company that only processes data for the developer (Supabase, Sentry, the AI service) is a service provider, and passing data to it is not sharing. The definitions were read on Google’s help page on 25 December 2026, not on the form itself, so compare each line with the words Play Console shows.

| Question | Answer |
|---|---|
| Does the app collect or share user data? | Yes, collects. Nothing is shared. |
| Personal info: Name, Email address, User IDs | Collected, optional (only with an account), not processed ephemerally. Purpose: account management, app functionality. The link to the Google profile picture comes with them. |
| Health and fitness: Health info | Collected, optional. Weight, body measurements, food log, water, age, height. Purpose: app functionality. |
| Health and fitness: Fitness info | Collected, optional. Workouts and steps, those from Health Connect included. Purpose: app functionality. |
| App activity: Other user-generated content | Collected, optional. Names the person gives to foods, recipes, meals and workouts, and the shopping list. Purpose: app functionality. |
| App info and performance: Crash logs, Diagnostics. App activity: App interactions | As in the table above. |
| Encrypted in transit | Yes |
| Can users create an account? | Yes, with Google (OAuth). The app works without one. |
| Delete account URL | `https://calsandreps.vercel.app/delete-account.html`. In the app: Settings, Delete account. |
| Can users delete some of their data without deleting the account? | Yes, in the app: each entry, or Settings, Your data, Delete all my data. |
| How long is anything kept after deletion? | Backups, 7 days at most. |

When AI logging is opened to everyone, add, each processed ephemerally: **Photos** (the meal or label photo), **Other user-generated content** (the typed meal) and **Approximate location** (the country, worked out from the connection to find a packaged product). Not settled: whether the AI service keeps what it is sent. Ask it, or read its terms, before calling this ephemeral.

For the full description, replace the paragraph YOUR DATA with: "You don’t need an account. Your food log and weight stay on your phone, and the app works without internet. If you want a copy for your next phone, sign in with Google. You can delete the account and everything in it at any time."

## Content rating
Answer the IARC questionnaire as a Health & Fitness reference app: no violence, no user-to-user communication, no gambling, no ads. Expected rating: Everyone / 3+. The app is intended for adults 18 and over, which onboarding enforces.
