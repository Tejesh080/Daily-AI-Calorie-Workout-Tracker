# Cals and Reps: product plan

Written 21 December 2026, after the owner asked to step back and look at the app as an ordinary user: "it feels too
complicated, most features are half done, the shop is nothing, and we barely use AI". This plan says what the app is
for, what each part should become, what to cut, where AI earns its place, and the order to build it in. The three
decisions marked **Owner** at the end need an answer before Phase 2 starts.

## What the app is for

**One line:** the easiest way for someone in India to lose weight by eating their normal home food, with the app doing
the counting and telling them what to do next.

**Who it is for:** an ordinary adult who wants to lose 5 to 20 kg. Eats dal, roti, rice, sabzi, chai. May walk, may do
home workouts, may go to a gym. Not a fitness expert. Checks the app two or three times a day for under a minute each.

**What they want from it, in their words:**
1. "Tell me how much I can still eat today."
2. "Make logging my food quick, I won't search 12 things."
3. "Tell me what to eat next."
4. "Am I actually losing weight?"
5. "Give me a simple workout I can do."

Everything in the app should serve one of these five. Anything that serves none is cut or hidden.

## Honest read of the app today, as that user

| Part | What works | What is half done or too much |
|---|---|---|
| First run | Three short steps, a clear target | Never asks how they like to exercise, so everyone gets a 4-day gym plan |
| Today | Calories left, meals one tap from changing, water and steps | Fibre, sat fat, sodium and vitamins sit on the first screen of someone who only wants "how much is left" |
| Logging food | Good Indian search, portions, label scan, barcode | Search is the main way in; the faster way (type or say the meal, the AI fills it) is locked behind a tester code |
| Meal plan | Indian veg and non-veg meals scaled to the target | Fixed: the same four weeks for everyone, can't be shaped around what you actually eat |
| Shop | Ticks, sharing | A list of items with made-up prices from one store in November. It doesn't help anyone buy or save anything |
| Train | Deep for a gym-goer (sets, rest timer, plate maths, reps left) | Only one plan, a 4-day gym split. Nothing for walkers or home workouts, which is most users |
| Progress | Weight trend, goal date, check-in | Fine; the check-in could explain itself better |
| AI | Text, photo and label logging work well and fast (2 to 3 s since 14 December) | Only logging, only for testers. Nothing that tells the user what to do |

## The shape of the app

Same four tabs and the + in the middle. What changes is what each one is for.

```
 Today          Meals            [ + ]           Train            Progress
 How's my day   What to eat      Log anything    What to do       Is it working
```

**+ (log anything):** opens on **"What did you eat?"**: a text box (with the keyboard's own mic for speaking) and a
camera button. The AI fills in the foods, the person checks and saves. Search, barcode, label, quick add and recipes
stay one tap below it. Water, weight, steps and activity stay in the same menu.

**Today:** the simple view by default.
- The calorie card (left and eaten), protein, the meals, and weight, steps and water.
- The nutrients card shrinks to one line, "2 to watch: sat fat, sodium", which opens the Nutrients sheet as today.
- A new **next meal card**: "Dinner: about 650 kcal and 40 g protein left. Ideas: paneer bhurji and 2 roti, or dal,
  rice and curd." One tap logs an idea. Built from what the person usually eats (rule based, free); the AI version
  writes fresher ideas (Pro).

**Meals:**
- **This week's plan:** built for the person (diet, region, budget, foods they like and dislike, calorie and protein
  target). Free users get the current fixed plan; Pro users can say "make it South Indian and cheaper" or swap one meal
  ("something without paneer").
- **Groceries for this plan** (replaces Shop): see below.
- **My meals and recipes:** saved meals and home recipes, which exist today but are hard to find.

**Train:** first question, asked once: **"How do you like to move?"** Walking, home workouts (no equipment), or gym.
- Walking: a daily step goal that rises slowly, logged from Health Connect.
- Home: three 20 minute no-equipment workouts a week with the existing figures, sets and timer.
- Gym: the current programme, with a 3-day beginner option added. Plate maths, warm-ups and reps left stay here, where
  they belong.

**Progress:** weight trend and goal date as today, plus waist size (a tape measure tells more than the scale early on),
and the weekly check-in with a short written summary.

## Shop becomes "Groceries for this plan"

The current Shop fails because its prices are guesses and it isn't connected to anything the person does.

- **What it does:** turns the week's meal plan into what to buy, in amounts you can buy ("toor dal 1 kg", "paneer 600 g"),
  grouped the way a kitchen thinks (grains, dal, dairy, vegetables, fruit, other), not by store.
- **Prices:** no made-up prices. A person can type what they paid once ("paneer ₹90 for 200 g"); the app remembers it
  and shows "about ₹1,850 this week" only from their own prices. With none typed, no money is shown.
- **Use:** tick while shopping, send the list on WhatsApp in one tap (the share sheet already works), and "I already
  have this" for staples.
- **AI (Pro):** "cheaper week" swaps (paneer for soya chunks, chicken breast for eggs) that keep protein, shown with the
  protein and cost difference.
- **Not doing:** live prices or ordering from Blinkit, Zepto or BigBasket. They have no public price feeds, and a
  wrong price is worse than none.

## Where AI earns its place

The rule: **the app does the maths, the AI does the words and the guessing.** Targets, the calorie floor (1500 men,
1200 women), the weekly calorie suggestion and the training progression stay rule based and tested. The AI never
changes a target. Nothing personal (name, email, weight) is sent to the AI provider, only foods, amounts and the day's
numbers.

| # | AI feature | Which "want" it answers | Cost per use | Where |
|---|---|---|---|---|
| 1 | Log by typing, speaking or a photo (built) | 2 | One call | + menu, first thing |
| 2 | Next meal ideas that fit what's left, from foods the person eats | 3 | One small call | Today's next meal card |
| 3 | Plan the week: meal plan around preferences and budget, with groceries | 3 | One call a week | Meals |
| 4 | Swap a meal or a grocery item ("no paneer", "cheaper") | 3 | One small call | Meals, Groceries |
| 5 | Weekly check-in in plain words: what went well, one thing to try | 4 | One call a week | Progress |
| 6 | Restaurant menu photo: the best picks for what's left today | 3 | One call | + menu |

All of it fits a ₹30 a month tier with DeepSeek at today's speed and prices, with the daily cap kept. The calls reuse
the Edge Function, its sanitiser and the AI test set; every new AI feature gets test cases before it ships.

## Cut, hide or keep

- **Cut:** store names and template prices in Shop; the "Best protein per dollar" and "Hardcore trim" tables (Australia
  only).
- **Hide by default:** the four nutrient cells on Today (one line instead), plate maths and reps left outside gym plans.
- **Keep as is:** search, barcode, label scan, food log, edit and move, water, steps, weight trend, goal date, widget,
  reminders, imports, backups.

## Order of work

Decided by the owner on 21 December 2026: rebuild Shop as Groceries, launch free and offline first with AI after the
launch (as decided on 25 November), and make the app for everyone losing weight. Each phase ends with the app on
`main` and on the owner's phone.

**Before the free launch (about 6 weeks)**

1. **Finish Today (a few days). Done 21 December 2026.** Push the current Today work. Today's simple view: nutrients as one line, and the
   next meal card with rule-based ideas from the foods the person usually eats.
2. **The + menu and first run (1 week). Done 21 December 2026.** The log sheet opens on recent foods and search as today; testers with a code
   see "What did you eat?" first. First run asks "How do you like to move?".
3. **Groceries for this plan (1 week). Done 21 December 2026.** Replace Shop as described, with the person's own prices and no AI swaps yet.
4. **Training for everyone (1 to 2 weeks). Done 21 December 2026.** Walking and home plans, and a gym beginner 3-day option.
5. **Sign-in and sync (2 weeks, already designed).** Backups people trust, and the base for the paid tier later.
6. **Release (2 weeks).** The release checklist and the 14-day closed test with 12 testers.

**After the launch**

7. **The AI pack and the ₹30 tier.** "What did you eat?" first in the + menu for everyone with the tier, next meal
   ideas written by the AI, the week's plan and its swaps, cheaper grocery swaps, the weekly check-in in words, and menu
   photos, with Google Play Billing and a small free daily taste. Each AI feature gets AI test set cases first.

## Owner decisions (answered 21 December 2026)

1. **Shop:** rebuild as "Groceries for this plan" with the person's own prices.
2. **AI at launch:** launch free and offline first; the AI pack and the ₹30 tier come after the launch.
3. **Who it's for:** everyone losing weight, with walking, home and gym plans.
