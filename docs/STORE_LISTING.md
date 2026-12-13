# Google Play store listing (draft)

Draft copy for the Indian Play Store listing. The app is called Cals and Reps, with the tagline "Daily AI calories and workouts tracker" (the name is part of the listing, not the permanent app id). Limits are Google Play's: title 30 characters, short description 80, full description 4,000. Keep claims plain: no medical claims, no promised results, no "best" or "number one".

## Title (30)
Cals and Reps: Diet & Gym

## Short description (80)
Log Indian food with full nutrition, train with a plan, watch your weight fall.

## Full description

Cals and Reps is a free, private fat-loss tracker built for Indian food and Indian kitchens.

LOG WHAT YOU REALLY EAT
• Search 13,000+ foods, including 959 Indian dishes from the Indian Nutrient Databank: dal, sabzi, roti, idli, dosa, poha, biryani and more.
• Scan packaged foods by barcode.
• Tick off a ready-made high-protein meal plan for veg, veg + egg, non-veg or Jain diets, scaled to your calories.
• See protein, carbs, fat, fibre, vitamins and minerals against ICMR-NIN 2020 targets for Indian adults.

TRAIN WITH A PLAN
• A simple 4-day strength program (upper and lower body) with technique videos and photos.
• Log sets and reps, get a rest timer, and see your estimated strength go up.

SEE YOUR PROGRESS
• Daily weigh-ins with a 7-day average, so one salty dinner doesn't ruin your week.
• Trends for weight, calories and protein over 7, 30 or 90 days.
• A projected goal date based on your real rate of loss.

SHOP ON A BUDGET
• Build this week's grocery list from your meal plan, in rupees, and tick things off at the kirana or DMart.

PRIVATE BY DESIGN
• No account needed. Your food log and weight stay on your phone.
• Works offline.

Cals and Reps is a general fitness and nutrition tool, not medical advice. If you are pregnant, have a medical condition or a history of disordered eating, talk to your doctor before dieting.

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

Once Pro is live, add "Snap or describe a meal" (the AI check screen) as the second screenshot. Retake the set after any visible design change.

Current screens for the store, taken on 10 December 2026 with a sample veg account on Indian food, are in `docs/screenshots/india/` (1080 x 2160, made by `scripts/screenshots.mjs --india`), including editing logged food and the food log. The captioned store set above still needs remaking from them before upload. The set in `docs/screenshots/` uses everyday foods known everywhere and is for the README.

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
