# What earns its place, 27 December 2026

The owner: "There are still a lot of mistakes ... useless sections in app which doesn't serve any purpose and still it sits there", with the report of another session that had used every screen like six different people. iOS waits until Android is right. Every point of the report was checked against the code first; all of them were true.

## Taken out

- **My plan.** The same 28 days for everyone, whatever they had eaten, with no leftovers and no way to repeat a day. For five of the six people tried, not one of the 28 days came within 10% of the protein target.
- **Groceries.** Raw amounts guessed from the names of cooked dishes: "Vegetables 2.25 kg" for whatever it did not know, no spices, and without a plan only a list to type by hand.
- **What hung on them:** the currency setting, the Adelaide meal plan and its Sunday lists, the ALDI and Coles prices, "Add to my plan", "Swap". About 3,800 lines.
- **Kept, shown nowhere:** what people saved in both stays in the save, in backups and in the account (`State.shop`, `State.mealplan`, `prefs.currency`). Taking it out of the sync records would make each phone delete it from the account.

Found on top of the report, by looking at every screen with a full log and on day one:

- **Your days of the week** shows only when the weekend is 100 calories or more off the week. Else it was a chart of seven equal bars that said they were equal.
- **Body size** is one line and a button until it is used. It took half a screen, with a drawing of a scale.
- **Reminders on the website** were three switches that could not be switched. Now one line says where reminders work.
- **Explore** said "Fits today, up to 730 kcal" and listed a breakfast of 933 under it. "High protein" and "Lighter" now come from the dishes that fit, as long as some do.

## Put right

- **Protein:** 1.6 g for each kg of the goal weight with workouts, 1.2 g with walking, at most 30% of the calories, never under ICMR-NIN's daily need. It was 2 g for everyone. Sources: reviews of protein in weight loss (1.2 to 1.6 g for each kg, PubMed 25926512) and ICMR-NIN 2020 (0.83 g for everybody). Saved targets stay until the profile is saved.
- **More weight:** 1 kg under 10 kg, 2.5 kg from there, 5 kg from 50 kg with reps to spare. ACSM's advice is 2 to 10% (PubMed 19204579).
- **Heaviest you could lift once:** more than 12 reps count as 12, so the estimate is never too high.
- **The meal with the least protein** is said to be the least of the main meals, because snacks were left out of the sum.
- **Search:** of 170 everyday searches 25 found nothing. Packets (Parle-G, Good Day, Kurkure, Haldiram), makers (Amul, Mother Dairy), roasted chana and seven dishes (pani puri, misal pav, kathi roll, khandvi, bisi bele bath, litti chokha, packet bhujia) are found now. The dishes are worked out from their ingredients, as our other home recipes are.
- **The log sheet:** one picture among five foods no longer pushes the other names aside.
- **"Egg" for someone who eats veg:** a screen reader hears "No dish found", as the screen says.

## Proved for the first time

The Android check now installs the app over itself and compares every count, waits for "Rest over" with the app in the background, and compares the widget's number with Today's.

## Still weak

- The dishes of Explore were made for the old protein target: many come "with roasted soya, low-fat hung curd". They are right in their numbers, but few people cook them. Plain everyday plates (dal, rice and sabzi; curd rice; egg curry and roti) would serve more people.
- Not tried by a machine and to be tried on a real phone: Google's own sign-in dialog, two phones on one account, steps from Health Connect, the look of the widget on a home screen, a barcode through a real camera.
