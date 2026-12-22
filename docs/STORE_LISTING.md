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

You see calories, protein, carbs, fat and fibre, and your vitamins and minerals beside the official Indian recommendations (ICMR-NIN 2020). If you want ideas, there is a meal plan for veg, veg and egg, non-veg or Jain, sized to your calories.

WORKOUTS
Pick a gym plan for 3 or 4 days a week, or a home plan that needs no equipment. Gym exercises come with a photo and a video. Tick off your sets, rest with the timer, and see what to try next time. If you like walking, set a step goal instead.

WEIGHT
Weigh in each morning and follow the average of 7 days, so one salty dinner doesn’t worry you. After about two weeks, the app works out around when you reach your goal.

GROCERIES
Make a shopping list for the week from the meal plan. Type what you pay, and it adds up the week.

YOUR DATA
There is no account. Your food log and weight stay on your phone, and the app works without internet.

Cals and Reps gives general fitness information, not medical advice. If you are pregnant, have a medical condition or have had an eating disorder, talk to your doctor before you diet.

## Category and tags
- Category: Health & Fitness
- Tags: calorie counter, diet plan, weight loss, workout tracker, nutrition

## Screenshots (phone, 9:16, at least 1080 px wide)
First set made on 26 November 2026: 1080 x 1920 PNGs, caption above a framed screen, light mode, a 29-year-old veg user 3.5 kg into a cut. They show no app name or icon, so they stayed valid when the app became Cals and Reps. In order:
1. "Calories and protein at a glance" (Today, calorie card and macro card)
2. "Indian food, full nutrition" (food detail for dal, with vitamins and minerals)
3. "A meal plan that fits your diet" (Meals, veg plan)
4. "A weekly check-in that keeps you on track" (Progress, weekly check-in)
5. "Train with a 4-day plan" (Training, up-next card)
6. "Trends that show real progress" (Progress, weight trend)
7. "Your grocery list, in rupees" (Shop, built from the plan)

Once Pro is live, add "Describe a meal or take a photo" (the AI check screen) as the second screenshot. Retake the set after any visible design change.

Current screens for the store, taken on 10 December 2026 with a sample veg account on Indian food, are in `docs/screenshots/india/` (1080 x 2160, made by `scripts/screenshots.mjs --india`), including editing logged food and the food log. The captioned store set above still needs remaking from them before upload, with these captions: "What you’ve eaten, and what’s left", "Indian food with its vitamins and minerals", "Meal ideas for veg, egg, non-veg and Jain", "A check-in every week", "Plans for the gym or home", "Your weight over months", "A grocery list for the week". The set in `docs/screenshots/` uses everyday foods known everywhere and is for the README.

## Data safety form (current build)
| Question | Answer |
|---|---|
| Does the app collect or share user data? | Yes, collects (crash logs only). Nothing is shared. |
| App info and performance: Crash logs | Collected, not shared, processed ephemerally: no. Optional: yes (asked at set-up, off unless turned on; Settings switch). Purpose: app functionality, analytics. |
| App info and performance: Diagnostics | Collected (browser and WebView version with crash reports), same answers as crash logs. |
| Health and fitness, personal info, location, photos | Not collected. Food logs and weights stay on the device. |
| Encrypted in transit | Yes |
| Users can request deletion | Yes: Settings, Delete all my data (on device). Crash reports expire in Sentry after 90 days. |

Update this table when sign-in and sync ship (account email, health and fitness data stored on Supabase in Mumbai) and when AI logging ships (meal text and photos sent to DeepSeek for processing, not stored).

## Content rating
Answer the IARC questionnaire as a Health & Fitness reference app: no violence, no user-to-user communication, no gambling, no ads. Expected rating: Everyone / 3+. The app is intended for adults 18 and over, which onboarding enforces.
