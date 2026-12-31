# Pictures of the dishes

The owner makes the pictures. The app shows one wherever its dish stands (Explore, lists, Saved, the opened dish) as soon as the file is in `src/dishes/`. Nothing else has to change, and a dish without a picture simply has none.

All 132 are there (26 December 2026), and 97 everyday foods beside them.

## Adding pictures

1. Name the full-size picture after its dish, from the list below: `paneer-tikka.jpg`. An everyday food (`banana.jpg`) also gets a line in `RULES` in `src/foodpic.ts`, with the names people have for it.
2. Cut the food out: the food with its bowl, plate or glass, and nothing of the table or of what stands behind it, saved as a PNG with a see-through ground (`paneer-tikka.png`). Every picture has been cut out like this since 31 December 2026, with `@imgly/background-removal-node` (its medium model) and by hand where that took a bite out of a white bowl. The edge must have no line of the old ground left on it: look at it on dark blue and on red.
3. `python3 scripts/food_pics.py <folder>` makes the files of the app from it, with the food filling its square and a soft shadow under it: 240 px in `src/foodpics/` for rows and the plates on Today, and a large one in `src/dishes/` for a dish of the app. It refuses a picture that still has a ground.
4. `npm test` finds a slip in a name, a file that is too heavy or has a ground, and a picture that would show for the wrong food.

The full-size pictures are not in this repository. The owner keeps them.

## What a picture has to be

- **One for each main dish**, 132 in all, 89 of them veg. "Paneer tikka" is one picture, whatever comes with it. So show only the main dish: no roti, no rice, no salad beside it, because those change from dish to dish.
- **Square, at least 1024 x 1024 px.** The dish in the middle, whole, filling about two thirds, so that it can be cut out.
- **Easy to tell at 48 px.** One or two small things behind it say what it is: the dry beans beside boiled beans, a milk jug beside curd. A drink with whey has a plain white packet that says only WHEY PROTEIN, and a scoop (the owner, the same day). Soya chunks are torn open so that their pores show, or they look like meatballs.
- **The same look for all** (the owner, 26 December 2026: "a bit brighter and easy to identify"): bright morning light from the left on a cream stone table, a round white bowl or a steel plate, no text, no hands, no logos.

One text for all of them keeps the look the same (made with Nano Banana 3). Change only the first sentence:

> Bright, appetising food photo of [the dish as it truly looks, in what it is served]. The food is the clear hero, large and in the middle, fully in the picture with some space above it, easy to recognise even as a tiny thumbnail. Behind it and to the side, smaller and slightly out of focus: [one or two small things that say what it is]. These things only help to tell what the food is: add no other food, spice, herb, cloth or tool. Seen from above at 45 degrees, bright soft morning daylight from the left, light warm cream stone table, the same clean and airy look in every picture, fresh true-to-life colours, gentle shadow, real home-cooked Indian food as it truly looks, not plastic or glossy. No text, no logos, no people, no hands, square.

## Which first

The first 40 veg names cover about seven of ten veg dishes.

## Veg (89)

| Dish | File name | Shows on so many dishes |
|---|---|---|
| Protein shake in water | `protein-shake-in-water` | 17 |
| Protein shake in toned milk | `protein-shake-in-toned-milk` | 16 |
| Paneer chilla | `paneer-chilla` | 10 |
| Boiled soybeans | `boiled-soybeans` | 9 |
| Tofu tikka | `tofu-tikka` | 8 |
| Besan chilla | `besan-chilla` | 7 |
| Paneer masala dosa | `paneer-masala-dosa` | 7 |
| Rava idli | `rava-idli` | 7 |
| Tofu bhurji | `tofu-bhurji` | 7 |
| Tofu masala | `tofu-masala` | 7 |
| Boiled butter beans | `boiled-butter-beans` | 6 |
| Boiled lobia | `boiled-lobia` | 6 |
| Khaman dhokla | `khaman-dhokla` | 6 |
| Boiled val | `boiled-val` | 5 |
| Boiled white beans | `boiled-white-beans` | 5 |
| Paneer masala | `paneer-masala` | 5 |
| Paneer tikka | `paneer-tikka` | 5 |
| Plain dal | `plain-dal` | 5 |
| Soya keema | `soya-keema` | 5 |
| Stir-fried sprouted lentils | `stir-fried-sprouted-lentils` | 5 |
| Tofu curry | `tofu-curry` | 5 |
| Banana protein smoothie | `banana-protein-smoothie` | 4 |
| Besan suji dhokla | `besan-suji-dhokla` | 4 |
| Boiled chickpeas | `boiled-chickpeas` | 4 |
| Boiled matki | `boiled-matki` | 4 |
| Meetha daliya | `meetha-daliya` | 4 |
| Oatmeal porridge | `oatmeal-porridge` | 4 |
| Plain rajma | `plain-rajma` | 4 |
| Soya chunk bhurji | `soya-chunk-bhurji` | 4 |
| Soya chunk curry | `soya-chunk-curry` | 4 |
| Soya chunk masala | `soya-chunk-masala` | 4 |
| Sprouted dry peas | `sprouted-dry-peas` | 4 |
| Tofu palak | `tofu-palak` | 4 |
| Boiled urad | `boiled-urad` | 3 |
| Boiled whole moong | `boiled-whole-moong` | 3 |
| Dalia moong dal | `dalia-moong-dal` | 3 |
| Low-fat hung curd | `low-fat-hung-curd` | 3 |
| Matar paneer | `matar-paneer` | 3 |
| Moong dal chilla | `moong-dal-chilla` | 3 |
| Paneer bhurji | `paneer-bhurji` | 3 |
| Paneer sabzi | `paneer-sabzi` | 3 |
| Papaya protein smoothie | `papaya-protein-smoothie` | 3 |
| Soyabean curry | `soyabean-curry` | 3 |
| Sprouted moong poha | `sprouted-moong-poha` | 3 |
| Sweet dalia | `sweet-dalia` | 3 |
| Tawa paneer | `tawa-paneer` | 3 |
| Yellow split pea dal | `yellow-split-pea-dal` | 3 |
| Apple protein lassi | `apple-protein-lassi` | 2 |
| Apple protein smoothie | `apple-protein-smoothie` | 2 |
| Dal makhani | `dal-makhani` | 2 |
| Idli | `idli` | 2 |
| Kadhai paneer | `kadhai-paneer` | 2 |
| Mango protein smoothie | `mango-protein-smoothie` | 2 |
| Methi thepla | `methi-thepla` | 2 |
| Palak paneer | `palak-paneer` | 2 |
| Paneer kebab | `paneer-kebab` | 2 |
| Papaya protein lassi | `papaya-protein-lassi` | 2 |
| Pineapple protein lassi | `pineapple-protein-lassi` | 2 |
| Pineapple protein smoothie | `pineapple-protein-smoothie` | 2 |
| Plain toor dal | `plain-toor-dal` | 2 |
| Poha and roasted chana | `poha-and-roasted-chana` | 2 |
| Rava daliya | `rava-daliya` | 2 |
| Sprouts upma | `sprouts-upma` | 2 |
| Stir-fried moong sprouts | `stir-fried-moong-sprouts` | 2 |
| Veg dhansak dal | `veg-dhansak-dal` | 2 |
| Veg paneer stew | `veg-paneer-stew` | 2 |
| Vegetable upma | `vegetable-upma` | 2 |
| Banana protein lassi | `banana-protein-lassi` | 1 |
| Chana dal | `chana-dal` | 1 |
| Chana dal pulao | `chana-dal-pulao` | 1 |
| Channa murmura | `channa-murmura` | 1 |
| Dal dhokli | `dal-dhokli` | 1 |
| Dal suji daliya | `dal-suji-daliya` | 1 |
| Dalia khichdi | `dalia-khichdi` | 1 |
| Dhuli moong dal | `dhuli-moong-dal` | 1 |
| Khakhra | `khakhra` | 1 |
| Khatti dal | `khatti-dal` | 1 |
| Methi malai paneer | `methi-malai-paneer` | 1 |
| Moong dal | `moong-dal` | 1 |
| Moti mahal dal | `moti-mahal-dal` | 1 |
| Paneer curry | `paneer-curry` | 1 |
| Paneer lababdar | `paneer-lababdar` | 1 |
| Poha | `poha` | 1 |
| Poshtik khichdi | `poshtik-khichdi` | 1 |
| Quinoa khichdi | `quinoa-khichdi` | 1 |
| Seviyan porridge | `seviyan-porridge` | 1 |
| Soya chunk tikka | `soya-chunk-tikka` | 1 |
| Sprouted moong salad | `sprouted-moong-salad` | 1 |
| Uttapam | `uttapam` | 1 |

## With egg, chicken, fish or meat (43)

| Dish | File name | Shows on so many dishes |
|---|---|---|
| Palak mushroom egg bhurji | `palak-mushroom-egg-bhurji` | 9 |
| Egg bhurji | `egg-bhurji` | 8 |
| Roasted chicken breast | `roasted-chicken-breast` | 7 |
| Corn omelette | `corn-omelette` | 5 |
| Afghani chicken | `afghani-chicken` | 3 |
| Anda bhujia | `anda-bhujia` | 3 |
| Basa fish | `basa-fish` | 3 |
| Boiled eggs | `boiled-eggs` | 3 |
| Chicken yakhni | `chicken-yakhni` | 3 |
| Creamy chicken | `creamy-chicken` | 3 |
| Grilled fish | `grilled-fish` | 3 |
| Lemon chicken | `lemon-chicken` | 3 |
| Roast chicken | `roast-chicken` | 3 |
| Tandoori chicken | `tandoori-chicken` | 3 |
| Tandoori fish | `tandoori-fish` | 3 |
| Tuna | `tuna` | 3 |
| Butter chicken | `butter-chicken` | 2 |
| Chicken curry | `chicken-curry` | 2 |
| Egg curry | `egg-curry` | 2 |
| Egg white | `egg-white` | 2 |
| Fish curry | `fish-curry` | 2 |
| Fish in coconut milk | `fish-in-coconut-milk` | 2 |
| Guava protein smoothie | `guava-protein-smoothie` | 2 |
| Hariyali fish tikka | `hariyali-fish-tikka` | 2 |
| Keema matar | `keema-matar` | 2 |
| Mutton yakhni | `mutton-yakhni` | 2 |
| Sprouted moong daliya | `sprouted-moong-daliya` | 2 |
| Tomato chicken | `tomato-chicken` | 2 |
| Arhar dal | `arhar-dal` | 1 |
| Bengal fish curry | `bengal-fish-curry` | 1 |
| Boiled egg | `boiled-egg` | 1 |
| Guava protein lassi | `guava-protein-lassi` | 1 |
| Handi chicken | `handi-chicken` | 1 |
| Handvo | `handvo` | 1 |
| Jowar dosa | `jowar-dosa` | 1 |
| Mango protein lassi | `mango-protein-lassi` | 1 |
| Namkeen daliya | `namkeen-daliya` | 1 |
| Palak mutton | `palak-mutton` | 1 |
| Plain omelette | `plain-omelette` | 1 |
| Rava dosa | `rava-dosa` | 1 |
| Rava upma | `rava-upma` | 1 |
| Shahi chicken masala | `shahi-chicken-masala` | 1 |
| Soya chunks korma | `soya-chunks-korma` | 1 |
