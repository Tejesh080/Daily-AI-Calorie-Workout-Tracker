# Meals: Explore, My plan and Saved, 25 December 2026 (Stage 2)

The owner approved Stage 1 (Today B+) and started this stage on 25 December. Nothing of either stage goes live before the owner has seen it: "don't push even the previous version, show me how it looks then we will push one by one".

## What was approved

- Meals has three sections: Explore, My plan, Saved. Someone without a plan they started themselves lands on Explore. Someone who follows one can land on My plan. The section they prefer is remembered.
- Planning is optional. No plan is ever imposed.
- Explore is for finding food, not another dashboard: search by dish or ingredient, high-protein and lighter meals, breakfast, lunch, snacks and dinner, only what this person eats. No stock pictures, no fake recipe photos, no facts the app does not have.
- My plan: start it on purpose, change it, pause it, stop it. A day view with the food first and a week view. Planned, eaten, left and target are told apart. Swapping changes only the plan. Only a tap on Log logs, and what is logged already says so. Groceries stay in reach.
- Lists are in the order they say they are in. A plan that is not exactly on target says so in plain words, without a warning. Targets are never changed quietly.

Later stages: "What fits my day?", foods to leave out and the serving size before logging (Stage 3), the last visual pass (Stage 4). The weekly prep list is deferred.

## Words

A **dish** is one of the app's own meals: 409 of them, each with its foods in grams. In the code a dish of the app is a `MenuDish` (`src/menu.ts`), because `Dish` is already the name of foods that were logged together. The **plan** is what someone means to eat (`S.mealplan`, `src/mealplan.ts`). The **log** is what they ate. Nothing goes from the plan to the log by itself.

## Dishes

- What a person can eat goes by how they eat: veg shows the dishes of the veg and the Jain plan, veg + egg those and the ones with egg, non-veg all, Jain only its own. That is 218, 314, 409 and 112 dishes.
- Each dish is sized as its plan sizes it for this person's calories, and each stands once in its plan. Its calories, protein, carbs and fat are whole numbers from the start. So a dish has the same amounts and the same numbers in Explore, in My plan, in Groceries and once it is logged, and four dishes eaten as planned come to what was planned, to the calorie. 27 dishes have other amounts in another plan; the person's own way of eating comes first, then egg, veg, Jain.
- Its name is what identifies it: no two dishes share one, and one name always means the same foods. It is set in two lines ("Moong dal chilla", then "with low-fat hung curd and papaya"). When a name changes in a later version, the old one goes into `OLD_DISH` (`src/menu.ts`), or plans, logs and saved copies would lose their dish. `tests/dishnames.json` holds every name there has been, and a test fails when one is neither a dish nor on that list.
- **High protein** and **Lighter**: of each meal's dishes the quarter with the most protein, or with the fewest calories. By the meal, because no snack has the protein of a dinner: one line drawn through all dishes left a third of the women who mostly sit without a single high protein lunch, and at 4,000 calories let nearly every dish in.
- Order: always by the whole numbers on screen. Between equals the other number decides (fewer calories, more protein), then the name.

## Explore

- **The plate is the card.** Every dish has a picture, drawn in code from its own foods: four rotis are four rotis, a larger portion is a larger heap. The dishes stand straight on the page, without boxes, so the food is the first thing one sees. Three ideas were built and compared (painted plates, line drawings, a menu of words); two judges, one with the owner's eye and one as an engineer, both put the plates first.
- **One meal at a time.** Breakfast, Lunch, Snacks and Dinner stand as one heading across the page, the meal of this hour chosen. All four have one size and only the colour changes, so nothing moves under the finger.
- **A few to look at.** Eight dishes to swipe through, others every day and the same all day long, each with another main food where there is one, and no name twice. The last plate is empty and opens them all.
- **High protein, Lighter.** Under it the best five of the chosen meal by one or the other number, with a line that is true of the whole list ("Dinners with 42 g protein or more, most first").
- **All of them.** "All 56" opens the whole list on a screen of its own, with the list's name and count in the header, and two choices over it: which meal, and the order. The number a list goes by stands large in a column on the right.
- **Search** by dish or ingredient, by every word typed, in any order, and by what else a food is called (dahi, okra). Dishes called that come first, then "More with paneer". A dish found by a food that is not in its name says so ("Made with whey protein"). What a person does not eat is named as left out, with the way to change it. A word no dish has can be searched among all foods.
- How someone eats is a pill beside the search. It changes dishes, never targets.

## The pictures

Rules: nothing lies on a plate that "What goes in" does not name. What is counted is drawn in its true number, from 1,200 to 4,000 calories. A food without a drawing gives an empty plate, never half a dish. The plate and the bowls follow light and dark mode, the food keeps its colours. They are hidden from screen readers, and the name stands beside each. The drawings are the largest part of Meals, so they load after the first screen and are kept for use without internet; a screen appears with empty plates, those in sight are filled at once and the rest while the phone is idle.

They are drawings and look like drawings. They are not photos, and nothing says they are.

## Which section opens

The one used last (`prefs.meals`), on this phone only: the settings are one record in the account, and a look at Saved must not send older settings over newer ones. At first that is Explore.

- Starting a plan makes it My plan; pausing or stopping makes it Explore.
- My plan is only remembered when something of theirs is in it, a plan or a grocery list. A look at the offer of a plan is not.
- Someone who logged from the plan of the old Meals tab in the last two weeks finds My plan open, not started, with one sentence: "The plan you logged from is here now. Start it to go on."
- Meals stays as it was left while Groceries or a list of dishes is open. Leaving Meals puts My plan back to today. Android's Back goes one step back inside Meals first: from the week or another day to today, from a search to all dishes.

## A dish, opened

One sheet: its name with what comes with it, the calorie card of Today with the plate where the ring stands there, what goes in with amounts, more nutrients. The foods have amounts and no calories: rounded one by one they do not add up to the dish on 82 of the 218 veg dishes.

- From Explore: the meal it goes to (by the clock, like everything that is logged; from the list of a meal, that meal), then "Log to dinner". Quiet: "Save", and "Add to my plan" while a plan is followed. Without a plan nothing in Explore starts one.
- From My plan, for today and yesterday: "Log to dinner", "Log to yesterday's dinner". Quiet: "Swap", "Save", "Remove from the plan". For a day to come the main button is "Swap", and nothing can be logged to it.
- Once it is in that day's log, the sheet says "Logged to dinner" with "Edit", "Remove from dinner" and "Log again to dinner". Swapping and taking it out of the plan are gone until the food is out of the log: another dish in its place would be logged on top of this one.
- When the meal holds other food, one quiet line says how much ("Dinner has 713 calories already").
- "Save" keeps a copy in Saved as a meal of the person's own, with the numbers of that day. A second tap takes an unchanged copy away again, with Undo. A copy they have changed is a recipe of theirs: the button says "In your meals" and opens it, and never deletes it.
- A saved dish does not get in the way elsewhere: in the food search it stands under the plain food its name begins with, the AI and Calories only never take vitamins from it, and in the log sheet it stands after the meals they have eaten until it was logged once.

## My plan

- **No plan**: what a plan is in three sentences, with the protein it gives beside the target, its first day to look at, "Start the veg plan" and "Start with an empty plan". Groceries stand first for someone with a list.
- **The day**: seven days and a button for the week. The row begins with yesterday once the plan ran then, because its dinner may still have to be logged. Beside the day's name stands what is planned; the day's meals follow with name, calories, protein and Log. Then, for today and yesterday, "From your food log": target, eaten and left, which add up. Then groceries, vitamins and minerals, plan settings.
- **Logged or not**: a food with the dish's name in that day's log. One in the dish's own meal comes first; one in another meal counts only when that meal is not planned with the same dish itself (cooked once, eaten twice). What was eaten stands beside "Logged" when it is not what was planned.
- **Log in one tap** only while that meal is empty. With other food in it the row says how much, and the opened dish asks once more.
- **The target**: one plain sentence when all four meals are planned and the day is more than 5% off the calories or 10% off the protein. Nothing for less: the app's plan meets both numbers exactly on one day in a hundred.
- **The week**: the next seven days with their dishes and totals, up to four weeks ahead, where the app's 28 days begin again. Not back: past days are in the food log, and worked out anew they would show other dishes and amounts than were planned then.
- **Change**: swap a dish for another one of that meal, take it out, put one into an empty meal, or add a dish from Explore to a day. A tap on a dish in the list swaps at once. The plan's own dish leads the list once there is another in its place. Each change has an Undo for that one meal, and touches only that day and that meal.
- **Plan settings**: how they eat, whether the app's dish or nothing fills the meals they leave open, pause, stop. Switching the second loses no choice.
- **Pause** keeps the plan and its changes; it goes on from the day it is resumed. **Stop** takes two taps, because the changes are gone, and leaves the log alone.

## Saved

- "Your recipes and meals" and "Dishes you saved": the most used first, ten at a time, in an order that stays while it is on the screen. "Log adds to dinner" says where they go. A dish keeps its plate for as long as it is unchanged; changed in the recipe editor it moves to their own. A tap on one of their own opens it as the log sheet shows any food, with what goes in, the amount, "Edit recipe" and "Delete from your meals". A saved dish opens as in Explore, and "Amount and recipe" leads to that same view of their copy; once the copy differs from what the app would make now (other calories, another amount last time), it opens as the copy at once.
- "New recipe" writes one down and comes back to Saved. From the log sheet it still goes on to log a serving.
- "Your usual meals": the same foods in the same meal on two days or more in the last four weeks, with how often. Log copies them to today's meal, and only what is not in it yet.

## Groceries

The list is for the seven days My plan shows on the day it is made, and its header names them ("For 16 to 22 Dec"). It was for Monday to Sunday, so a list made on a Friday held food for days that were over and none for half of the days on My plan.

- When a dish of those days changes, it says so and offers an update for the same days. Ticks stay, except where more is needed than was bought.
- When its days are over it offers a new list. Prices stay, ticks go.
- When nothing is planned for the days, no update is offered, because it would only empty the list.
- Without a plan, or while it is paused, a list is left alone. Without one, "Remove the plan's items" takes them off in one tap, with Undo.

## Saved data

One optional field, `S.mealplan`: the day it was started, `own` for a plan whose open meals stay empty, `off` for the day it was paused, and `days`, the person's own choice for a date and a meal (a dish by its name, or nothing). Missing means no plan, so old saves and backups load as before, and everyone starts without one. A damaged save never gives anyone a plan.

- A choice that does not suit how the person eats now, or that the app no longer has, is passed over, never shown: no chicken after a change to veg.
- Choices for days more than four weeks ago are dropped when another is made.
- It is made safe like everything else (`cleanMealPlan()`), goes through sync as `profile/mealplan` (no change to the server), and is named in the privacy policy, the sign-in sheet, the page for deleting an account and the data safety answers. It is one record: when two phones change it before either has synced, the last one wins. Two windows of the website keep both changes.
- `S.shop.plan.week` is now the first of the seven days, and `dishes` a short mark of what was planned for them.
- A kept dish carries its name in `recipe.dish` until it is changed in the recipe editor.
- `prefs.plan`, the old switch, is no longer read. It was on for everyone, so it says nothing about who wanted a plan. It stays in saves for older versions, and its name is not used again.
- A logged dish carries its name in `Entry.plan`. Entries from before carry a place in the 28 days ("9-0"), which means another dish for another way of eating, so there the food's name decides.

## What must hold

1. Opening, changing, pausing or stopping a plan never adds, changes or removes a food in the log.
2. Only "Log" logs. A double tap logs once.
3. The numbers of a dish are the same in Explore, in the plan and in the log.
4. Every list is in the order it says.
5. Targets are the same before and after everything on this tab.
6. Old saves, backups and the account keep loading. A damaged plan loses only what cannot be read.
7. It all works without a connection.

## Trade-offs, and what differs from the screens the owner saw

- Nobody has a plan after the update, also who logged from the old one every day: it takes two taps to start it.
- "Add to my plan" shows only while a plan is followed. In the first drawing it was on every dish, and one tap gave a beginner a plan with a single dish.
- The table on My plan has target, eaten and left. What is planned stands with the dishes, because the four numbers in one table read like a sum that did not add up.
- A plan of their own does not come round again after seven days.
- Only the app's dishes can be planned, not the person's own recipes.
- Explore was drawn as six tiles with a number each ("High protein, 62 dishes"). Those are six doors and no food, so the headings took their place and the plates came in.
- The pictures of dishes are the one exception to the rule that the app's pictures are line drawings.

## Not in this stage

"What fits my day?" is not shown before it works. Its place is one line under the search box. Photos of food need the owner's decision first: the options and what each costs come with the hand-over.
