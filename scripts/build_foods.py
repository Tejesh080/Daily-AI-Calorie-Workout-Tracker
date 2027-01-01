#!/usr/bin/env python3
"""Build public/foods.json from USDA FoodData Central CSV downloads.

Usage:
  python3 scripts/build_foods.py <sr_legacy_csv_dir> <fndds_survey_csv_dir> public/foods.json
  python3 scripts/build_foods.py --ours public/foods.json   (only adds new rows of IFCT and RECIPES, without the USDA files)

Sources (public domain, CC0):
  SR Legacy (2018-04):  https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
  FNDDS survey (2024-10-31): https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_csv_2024-10-31.zip

Output (compact JSON):
  {"v": 1, "n": [nutrient keys], "f": [[fdc_id, name, src, [per-100 g values], [[portion, grams], ...]], ...]}
  src is "s" (SR Legacy), "f" (FNDDS), "n" (Indian Food Composition Tables 2017, for plain Indian foods USDA lacks)
  or "r" (home recipe computed from those ingredients). A null value means the source has no figure for that nutrient.
"""
import csv
import json
import math
import re
import sys
from pathlib import Path

# key, FDC nutrient id
NUTRIENTS = [
    ("kcal", 1008), ("protein", 1003), ("carbs", 1005), ("fat", 1004), ("satfat", 1258),
    ("sugar", 2000), ("fibre", 1079), ("sodium", 1093), ("potassium", 1092), ("calcium", 1087),
    ("iron", 1089), ("magnesium", 1090), ("zinc", 1095), ("phosphorus", 1091), ("selenium", 1103),
    ("vitA", 1106), ("vitC", 1162), ("vitD", 1114), ("vitE", 1109), ("vitK", 1185),
    ("thiamin", 1165), ("riboflavin", 1166), ("niacin", 1167), ("vitB6", 1175), ("folate", 1190),
    ("vitB12", 1178), ("cholesterol", 1253), ("epa", 1278), ("dha", 1272),
]
NID = {nid: i for i, (_, nid) in enumerate(NUTRIENTS)}

SR_SKIP_CATEGORIES = {"3", "21", "25", "26", "27"}  # baby, fast food, restaurant, branded, QC
# USDA rows whose values are wrong for the food they name. Each is replaced below.
DROP = {
    # 22.5 g carbs and 23.3 g sugar per 100 g: not paneer. IFCT paneer (below) replaces it.
    "Cheese, paneer",
}
SKIP_WORDS = ("infant formula", "baby food", "milk, human", "babyfood", "toddler formula")
MAX_PORTIONS = 4


def rd(x):
    """Round to 3 significant figures, keep it compact."""
    if x is None:
        return None
    if x == 0:
        return 0
    d = 3 - int(math.floor(math.log10(abs(x)))) - 1
    v = round(x, max(d, 0))
    return int(v) if float(v).is_integer() else v


def read(path):
    with open(path, newline="", encoding="utf-8") as fh:
        yield from csv.DictReader(fh)


def portion_name(label):
    """At most 40 letters, never cut inside a note or a word: its notes in brackets go first, then what follows the last comma."""
    if len(label) <= 40:
        return label
    label = re.sub(r"\s*\([^()]*\)", "", label).strip()
    if len(label) <= 40:
        return label
    head = label[:41]
    return head[: head.rfind(",") if "," in head else head.rfind(" ")].strip()


def load(dirpath, src):
    d = Path(dirpath)
    foods = {}
    for r in read(d / "food.csv"):
        name = r["description"].strip()
        low = name.lower()
        if src == "s" and r["food_category_id"] in SR_SKIP_CATEGORIES:
            continue
        if src == "f":
            try:
                cat = int(r["food_category_id"] or 0)
            except ValueError:
                cat = 0
            if 9000 <= cat < 9800:  # WWEIA baby foods, formula, human milk
                continue
        if any(w in low for w in SKIP_WORDS) or name in DROP:
            continue
        foods[r["fdc_id"]] = {"name": name, "vals": [None] * len(NUTRIENTS), "portions": []}
    # FNDDS food_nutrient.csv stores the legacy nutrient number (e.g. 203) instead of the FDC id (1003).
    nbr_to_id = {}
    for r in read(d / "nutrient.csv"):
        try:
            nbr, nid = int(float(r["nutrient_nbr"])), int(r["id"])
            if nid in NID or nbr not in nbr_to_id:  # several ids can share a number; prefer ours
                nbr_to_id[nbr] = nid
        except (ValueError, KeyError):
            pass
    for r in read(d / "food_nutrient.csv"):
        f = foods.get(r["fdc_id"])
        if not f:
            continue
        raw = int(float(r["nutrient_id"]))
        i = NID.get(nbr_to_id.get(raw, -1)) if src == "f" else NID.get(raw)
        if i is None or r["amount"] == "":
            continue
        f["vals"][i] = float(r["amount"])
    for r in read(d / "food_portion.csv"):
        f = foods.get(r["fdc_id"])
        if not f:
            continue
        try:
            g = float(r["gram_weight"] or 0)
        except ValueError:
            continue
        if g <= 0:
            continue
        if src == "s":
            amt = r["amount"] or "1"
            try:
                amt = f"{float(amt):g}"
            except ValueError:
                pass
            label = f"{amt} {r['modifier']}".strip()
        else:
            label = r["portion_description"].strip()
            if not label or label.lower().startswith(("quantity not specified", "guideline amount")):
                continue
        label = portion_name(label)
        if any(p[0] == label for p in f["portions"]):
            continue
        f["portions"].append([label, rd(g)])
    out = []
    for fid, f in foods.items():
        v = f["vals"]
        if v[0] is None or v[1] is None:  # need kcal and protein at minimum
            continue
        out.append([int(fid), f["name"], src, [rd(x) for x in v], order_portions(f["name"], f["portions"], v[0])[:MAX_PORTIONS]])
    return out


# The first portion is the one the app offers by default, so it has to be one a person would eat.
# USDA lists portions in no useful order: a banana came first as "1 linear inch", milk as "1 individual school
# container" and whole wheat bread lost its regular slice when only four were kept.
ODD_PORTION = re.compile(
    r"linear inch|cubic inch|surface inch|school container|snack-size|in shell|yields|yield after|\(yield|excluding refuse|"
    r"\bpot\b|servings\)|^1 fl oz$|\bNFS\b|NS as to|individual container|container|package|packet|"
    r"^1 (nut|peanut|pea|grape|ball|cube)\b|melon\b|^1 slice$",
    re.I,
)
GOOD_PORTION = re.compile(
    r"medium|regular|^1 (banana|mango|apple|orange|fruit|egg|puri|paratha|naan|pakora|roti|chappatti|item|piece|bar|patty)\b",
    re.I,
)

# Portions people in India use for everyday foods, offered first. Grams are for the amount named.
INDIAN_PORTIONS = {
    "Milk, whole": [["1 glass (250 ml)", 258], ["1 cup (150 ml)", 155]],
    "Milk, low fat (1%)": [["1 glass (250 ml)", 258], ["1 cup (150 ml)", 155]],
    "Milk, reduced fat (2%)": [["1 glass (250 ml)", 258], ["1 cup (150 ml)", 155]],
    "Milk, fat free (skim)": [["1 glass (250 ml)", 258], ["1 cup (150 ml)", 155]],
    "Tea, hot, with milk": [["1 cup (150 ml)", 150]],
    "Tea, hot, leaf, black": [["1 cup (150 ml)", 150]],
    "Coffee, brewed": [["1 cup (150 ml)", 150]],
    "Yogurt, whole milk, plain": [["1 bowl (150 g)", 150]],
    "Yogurt, low fat milk, plain": [["1 bowl (150 g)", 150]],
    "Dal": [["1 bowl (150 g)", 150]],
    "Peanuts, roasted, unsalted": [["1 handful (30 g)", 30]],
    "Almonds, unsalted": [["10 almonds", 12]],
    "Cashews, unsalted": [["10 cashews", 15]],
    "Papaya, raw": [["1 bowl (150 g)", 150]],
    "Guava, raw": [["1 guava", 100]],
    "Oats, raw": [["1 serving (40 g)", 40]],
    "Ghee, clarified butter": [["1 teaspoon", 4.7], ["1 tablespoon", 14]],
}


# A whole pie, pizza, cake or loaf, or anything over 500 g, is not one person's serving.
WHOLE_PORTION = re.compile(r"^1 (\w+ )*?(pie|pizza|cake|loaf|lb|bag)\b|^1 whole\b", re.I)
MAX_PORTION_KCAL = 800  # a cup of oil (2,000 kcal) or a whole coconut is not a serving


def order_portions(name, portions, kcal=None):
    """Indian portions first, then sensible ones, then the rest, with odd ones last. Stable otherwise."""
    extra = [list(p) for p in INDIAN_PORTIONS.get(name, [])]
    have = {p[0] for p in extra}
    rest = [p for p in portions if p[0] not in have]

    def rank(p):
        too_much = kcal is not None and kcal * p[1] / 100 > MAX_PORTION_KCAL
        if ODD_PORTION.search(p[0]) or WHOLE_PORTION.search(p[0]) or p[1] > 500 or too_much:
            return 2
        return 0 if GOOD_PORTION.search(p[0]) else 1

    return extra + sorted(rest, key=rank)


# Plain Indian foods USDA lacks or gets wrong, per 100 g, from the Indian Food Composition Tables 2017 (IFCT,
# ICMR-NIN). Nutrients not listed stay null (unknown). Source code "n" in the app.
IFCT = [
    # IFCT 2017 food code L003: 18.86 g protein, 24.78 g fat, 2.41 g carbohydrate (lactose), 1278 kJ.
    # Saturated fat, calcium and sodium come from UK CoFID paneer (15 of 25 g fat saturated, 537 mg calcium and
    # 19 mg sodium at 47% water), scaled to IFCT's 52% water.
    ["n-L003", "Paneer", {"kcal": 305, "protein": 18.9, "carbs": 2.41, "sugar": 2.41, "fat": 24.8, "satfat": 14.9, "fibre": 0, "calcium": 487, "sodium": 17},
     [["1 serving (50 g)", 50], ["1 cube (15 g)", 15]]],
    # IFCT 2017 food codes A005, A003 and A010: the whole grain, which is what the flour of a mill (chakki) is. The
    # table's vitamin D of plants (D2) is left out, as everywhere in the app.
    ["n-A005", "Jowar flour (sorghum)", {"kcal": 334, "protein": 9.97, "carbs": 67.7, "fat": 1.73, "satfat": 0.163, "sugar": 1.27, "fibre": 10.2, "sodium": 5.42, "potassium": 328, "calcium": 27.6, "iron": 3.95, "magnesium": 133, "zinc": 1.96, "phosphorus": 274, "selenium": 26.3, "vitE": 0.04, "vitK": 43.8, "thiamin": 0.35, "riboflavin": 0.14, "niacin": 2.1, "vitB6": 0.28, "folate": 39.4, "vitA": 1, "vitD": 0, "vitC": 0, "vitB12": 0, "cholesterol": 0, "epa": 0, "dha": 0},
     [["1 cup", 120], ["1 tablespoon", 8]]],
    ["n-A003", "Bajra flour (pearl millet)", {"kcal": 348, "protein": 11, "carbs": 61.8, "fat": 5.43, "satfat": 0.875, "sugar": 0.81, "fibre": 11.5, "sodium": 4.11, "potassium": 365, "calcium": 27.4, "iron": 6.42, "magnesium": 124, "zinc": 2.76, "phosphorus": 289, "selenium": 30.4, "vitE": 0.1, "vitK": 2.85, "thiamin": 0.25, "riboflavin": 0.2, "niacin": 0.86, "vitB6": 0.27, "folate": 36.1, "vitA": 2, "vitD": 0, "vitC": 0, "vitB12": 0, "cholesterol": 0, "epa": 0, "dha": 0},
     [["1 cup", 120], ["1 tablespoon", 8]]],
    ["n-A010", "Ragi flour (finger millet)", {"kcal": 321, "protein": 7.16, "carbs": 66.8, "fat": 1.92, "satfat": 0.317, "sugar": 0.34, "fibre": 11.2, "sodium": 4.75, "potassium": 443, "calcium": 364, "iron": 4.62, "magnesium": 146, "zinc": 2.53, "phosphorus": 210, "selenium": 15.3, "vitE": 0.09, "vitK": 3, "thiamin": 0.37, "riboflavin": 0.17, "niacin": 1.34, "vitB6": 0.05, "folate": 34.7, "vitA": 0, "vitD": 0, "vitC": 0, "vitB12": 0, "cholesterol": 0, "epa": 0, "dha": 0},
     [["1 cup", 120], ["1 tablespoon", 8]]],
    # Makhana as it is sold, popped: the row of the older Indian table (Nutritive Value of Indian Foods, NIN 2004), as the
    # reviews of makhana quote it (12.8% water, 9.7% protein, 76.9% carbohydrate, 0.1% fat). Studies of its minerals and
    # fibre differ by several times, so those stay unknown.
    ["n-makhana", "Makhana (fox nuts), plain", {"kcal": 347, "protein": 9.7, "carbs": 76.9, "fat": 0.1, "satfat": 0, "vitB12": 0, "cholesterol": 0, "epa": 0, "dha": 0},
     [["1 bowl", 25], ["1 handful", 10]]],
    # Bhuna chana as it is sold: "Bengal gram, roasted" of the same older table (Nutritive Value of Indian Foods, NIN), as
    # reviews of pulses quote it. Its fibre is crude fibre, which is not what the app counts, so it stays unknown.
    ["n-chana", "Roasted chana (chickpeas)", {"kcal": 369, "protein": 22.5, "carbs": 58.1, "fat": 5.2, "calcium": 58, "iron": 9.5, "phosphorus": 340, "vitB12": 0, "vitD": 0, "cholesterol": 0, "epa": 0, "dha": 0},
     [["1 handful", 30], ["1 bowl", 60]]],
]


def ifct_rows():
    keys = [k for k, _ in NUTRIENTS]
    return [[fid, name, "n", [vals.get(k) for k in keys], portions] for fid, name, vals, portions in IFCT]


# Home-style dishes USDA doesn't list, computed from USDA ingredients (grams per batch).
# Each: (name, [(ingredient name, grams)], [(portion label, grams)], yield factor)
WATER = "__water__"
RECIPES = [
    ("Rajma (kidney bean curry), home style", [("Kidney beans, from canned, no added fat", 400), ("Onions, raw", 100), ("Tomatoes, raw", 150), ("Canola oil", 15), ("Garlic, raw", 8), ("Ginger root, raw", 8), ("Spices, chili powder", 2), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 2), (WATER, 100)], [("1 bowl", 250), ("1 cup", 240)], 1.0),
    ("Chole (chickpea curry), home style", [("Chickpeas, from canned, no added fat", 400), ("Onions, raw", 100), ("Tomatoes, raw", 150), ("Canola oil", 15), ("Garlic, raw", 8), ("Ginger root, raw", 8), ("Spices, chili powder", 2), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 2), (WATER, 100)], [("1 bowl", 250), ("1 cup", 240)], 1.0),
    ("Poha, home style", [("Rice, white, long-grain, regular, raw, enriched", 60), ("Potato, boiled, NFS", 60), ("Onions, raw", 40), ("Peanuts, roasted, unsalted", 15), ("Green peas, frozen, cooked, no added fat", 30), ("Canola oil", 8), ("Spices, turmeric, ground", 1), (WATER, 80)], [("1 plate", 200)], 1.0),
    ("Khichdi (rice and lentil), home style", [("Rice, white, cooked, no added fat", 200), ("Lentils, from dried, no added fat", 200), ("Ghee, clarified butter", 10), ("Onions, raw", 20), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 1)], [("1 bowl", 250)], 1.0),
    ("Tandoori chicken, home style", [("Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw", 400), ("Yogurt, whole milk, plain", 60), ("Canola oil", 10), ("Garlic, raw", 5), ("Ginger root, raw", 5), ("Spices, chili powder", 3), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 1)], [("1 serve", 150), ("1 leg piece", 120)], 0.9),
    ("Butter chicken, home style", [("Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw", 400), ("Tomatoes, raw", 200), ("Butter, NFS", 30), ("Cream, heavy", 60), ("Onions, raw", 60), ("Garlic, raw", 8), ("Ginger root, raw", 8), ("Sugar, white, granulated or lump", 5), ("Spices, chili powder", 2), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 1)], [("1 bowl", 250), ("1 cup", 240)], 1.0),
    ("Egg bhurji, home style", [("Egg, whole, raw", 200), ("Onions, raw", 50), ("Tomatoes, raw", 60), ("Canola oil", 10), ("Spices, turmeric, ground", 1)], [("1 plate (2 eggs)", 160)], 0.9),
    ("Aloo sabzi (potato curry), home style", [("Potato, boiled, NFS", 300), ("Onions, raw", 50), ("Tomatoes, raw", 80), ("Canola oil", 15), ("Spices, turmeric, ground", 1), ("Spices, cumin seed", 2)], [("1 bowl", 200)], 1.0),
    ("Raita (cucumber yoghurt)", [("Yogurt, whole milk, plain", 200), ("Cucumber, raw", 80), ("Spices, cumin seed", 1)], [("1 bowl", 140)], 1.0),
    ("Chai (tea with milk and sugar)", [("Tea, hot, leaf, black", 150), ("Milk, whole", 100), ("Sugar, white, granulated or lump", 8)], [("1 cup (150 ml)", 150), ("1 large mug (250 ml)", 250)], 1.0),
    ("Lassi, sweet", [("Yogurt, whole milk, plain", 200), ("Milk, whole", 50), ("Sugar, white, granulated or lump", 20)], [("1 glass", 270)], 1.0),
    ("Mango lassi", [("Yogurt, whole milk, plain", 150), ("Mango, raw", 100), ("Milk, whole", 50), ("Sugar, white, granulated or lump", 10)], [("1 glass", 300)], 1.0),
    # Added in the November 2026 audit: everyday foods people searched for and didn't find.
    ("Dal tadka (toor dal), home style", [("Pigeon peas (red gram), mature seeds, cooked, boiled, without salt", 300), (WATER, 150), ("Ghee, clarified butter", 10), ("Onions, raw", 30), ("Tomatoes, raw", 40), ("Garlic, raw", 5), ("Spices, cumin seed", 2), ("Spices, turmeric, ground", 1), ("Spices, chili powder", 1)], [("1 bowl (150 g)", 150)], 1.0),
    ("Moong dal (yellow), home style", [("Mung beans, mature seeds, cooked, boiled, without salt", 300), (WATER, 150), ("Ghee, clarified butter", 8), ("Tomatoes, raw", 30), ("Spices, cumin seed", 2), ("Spices, turmeric, ground", 1)], [("1 bowl (150 g)", 150)], 1.0),
    ("Jeera rice, home style", [("Rice, white, cooked, no added fat", 300), ("Ghee, clarified butter", 10), ("Spices, cumin seed", 3)], [("1 bowl (150 g)", 150), ("1 plate (250 g)", 250)], 1.0),
    ("Pongal (ven pongal), home style", [("Rice, white, cooked, no added fat", 200), ("Mung beans, mature seeds, cooked, boiled, without salt", 100), (WATER, 60), ("Ghee, clarified butter", 15), ("Cashews, unsalted", 10), ("Spices, pepper, black", 2), ("Spices, cumin seed", 2)], [("1 bowl (200 g)", 200)], 1.0),
    ("Chicken tikka, home style", [("Chicken breast, baked, broiled, or roasted, skin not eaten, from raw", 400), ("Yogurt, whole milk, plain", 60), ("Canola oil", 10), ("Lemon juice, 100%, freshly squeezed", 10), ("Garlic, raw", 5), ("Ginger root, raw", 5), ("Spices, chili powder", 3), ("Spices, cumin seed", 1)], [("1 plate (6 pieces)", 180), ("1 piece", 30)], 0.95),
    ("Paneer bhurji, home style", [("Paneer", 200), ("Onions, raw", 60), ("Tomatoes, raw", 80), ("Canola oil", 10), ("Spices, turmeric, ground", 1), ("Spices, chili powder", 1)], [("1 plate", 150)], 0.95),
    ("Salad, kachumber (cucumber, tomato, onion)", [("Cucumber, raw", 100), ("Tomatoes, raw", 100), ("Onions, raw", 50), ("Lemon juice, 100%, freshly squeezed", 10)], [("1 bowl", 130)], 1.0),
    # Fried in oil: counts the 25 g the batter absorbs, not the pan of oil. Frying and syrup lose about a quarter of the water.
    ("Jalebi, home style", [("Wheat flour, white, all-purpose, enriched, bleached", 100), ("Yogurt, whole milk, plain", 30), (WATER, 80), ("Canola oil", 25), ("Sugar, white, granulated or lump", 150), (WATER, 75)], [("1 piece", 25), ("1 plate (4 pieces)", 100)], 0.75),
    ("Instant noodles (Maggi style), cooked", [("Soup, ramen noodle, any flavor, dry", 70), (WATER, 160)], [("1 pack, cooked", 230)], 1.0),
    # The potato vada counts the 12 g of oil it absorbs; the pav is a soft white roll.
    ("Vada pav, home style", [("Potato, boiled, NFS", 70), ("Chickpea flour (besan)", 15), (WATER, 12), ("Canola oil", 12), ("Roll, white, soft", 40), ("Spices, turmeric, ground", 1)], [("1 vada pav", 145)], 0.97),
    # Millet rotis (26 December 2026): flour and the water that is left in them. ICRISAT's table of a cooked jowar roti
    # (Murty and Subramanian 1982, oar.icrisat.org/4091: 292 kcal, 8 g protein, 1.2 g fat in 100 g) leaves 24% water,
    # which is 100 g of flour in 120 g of roti; this recipe comes to 278 kcal and 8.3 g. Its standard roti of 17 cm takes
    # 30 g of flour, a thick one at home about 50 g. No such table was found for bajra and ragi, so they get the same
    # water: what one roti gives comes from its flour alone. No ghee and no salt in them.
    ("Jowar roti (sorghum)", [("Jowar flour (sorghum)", 100), (WATER, 20)], [("1 roti", 36), ("1 thick bhakri", 60)], 1.0),
    ("Bajra roti (pearl millet)", [("Bajra flour (pearl millet)", 100), (WATER, 20)], [("1 roti", 36), ("1 thick bhakri", 60)], 1.0),
    ("Ragi roti (finger millet)", [("Ragi flour (finger millet)", 100), (WATER, 20)], [("1 roti", 36), ("1 thick bhakri", 60)], 1.0),
    # The amounts of the oat porridge in the Indian recipe tables (INDB ASC050), with ragi in place of the oats.
    ("Ragi porridge with milk and sugar (ragi malt)", [("Ragi flour (finger millet)", 20), ("Milk, whole", 258), ("Sugar, white, granulated or lump", 8.4), (WATER, 120)], [("1 bowl", 250)], 1.0),
    ("Ragi porridge with water (ragi java)", [("Ragi flour (finger millet)", 40), (WATER, 360), ("Salt, table", 1)], [("1 bowl", 250)], 1.0),
    # Added on 26 December 2026 as well: everyday foods with a picture that a search did not find.
    ("Lauki sabzi (bottle gourd curry), home style", [("Gourd, white-flowered (calabash), raw", 500), ("Onions, raw", 50), ("Tomatoes, raw", 80), ("Canola oil", 15), ("Spices, cumin seed", 2), ("Spices, turmeric, ground", 1), ("Peppers, hot chili, green, raw", 5), ("Salt, table", 4)], [("1 bowl", 200)], 0.85),
    ("Jeera aloo (cumin potatoes), home style", [("Potatoes, boiled, cooked without skin, flesh, without salt", 400), ("Canola oil", 20), ("Spices, cumin seed", 5), ("Spices, turmeric, ground", 1), ("Peppers, hot chili, green, raw", 5), ("Coriander (cilantro) leaves, raw", 5), ("Salt, table", 4)], [("1 bowl", 150)], 0.95),
    ("Makhana roasted in ghee (fox nuts)", [("Makhana (fox nuts), plain", 25), ("Ghee, clarified butter", 5), ("Salt, table", 0.3)], [("1 bowl", 30), ("1 handful", 12)], 1.0),
    # Added on 27 December 2026: what people in India eat every day and a search found nothing for. Fried parts count the
    # oil they take up, as above.
    # The packet kind is fried dry: gram flour and about a third of its weight in oil, as the labels of bhujia say (540 to 580 kcal).
    ("Bhujia sev (packet namkeen)", [("Chickpea flour (besan)", 100), ("Canola oil", 52), ("Salt, table", 2.5), ("Spices, chili powder", 2)], [("1 handful", 30), ("1 tablespoon", 8)], 1.0),
    ("Pani puri (golgappa), home style", [("Semolina, enriched", 18), ("Wheat flour, white, all-purpose, enriched, bleached", 6), ("Canola oil", 8), ("Potato, boiled, NFS", 45), ("Chickpeas, from dried, no added fat", 20), ("Tamarinds, raw", 3), ("Sugar, white, granulated or lump", 4), (WATER, 110), ("Salt, table", 1), ("Spices, cumin seed", 1)], [("1 plate (6 pieces)", 216), ("1 piece", 36)], 1.0),
    ("Misal pav, home style", [("Mothbeans, mature seeds, cooked, boiled, without salt", 120), ("Onions, raw", 30), ("Tomatoes, raw", 40), ("Canola oil", 12), (WATER, 120), ("Spices, chili powder", 2), ("Spices, turmeric, ground", 1), ("Salt, table", 1.5), ("Bhujia sev (packet namkeen)", 25), ("Roll, white, soft", 80)], [("1 plate (2 pav)", 430)], 1.0),
    ("Chicken kathi roll, home style", [("Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw", 80), ("Wheat flour, white, all-purpose, enriched, bleached", 50), (WATER, 25), ("Canola oil", 12), ("Onions, raw", 25), ("Yogurt, whole milk, plain", 10), ("Lemon juice, 100%, freshly squeezed", 5), ("Salt, table", 1)], [("1 roll", 200)], 0.96),
    ("Khandvi, home style", [("Chickpea flour (besan)", 100), ("Yogurt, whole milk, plain", 200), (WATER, 250), ("Canola oil", 12), ("Coconut, fresh", 10), ("Spices, turmeric, ground", 1), ("Salt, table", 3)], [("1 plate (6 pieces)", 100)], 0.85),
    ("Bisi bele bath, home style", [("Rice, white, cooked, no added fat", 150), ("Pigeon peas (red gram), mature seeds, cooked, boiled, without salt", 90), ("Carrots, raw", 20), ("Beans, snap, green, raw", 20), ("Green peas, frozen, cooked, no added fat", 15), ("Tamarinds, raw", 3), ("Ghee, clarified butter", 8), ("Cashews, unsalted", 5), (WATER, 60), ("Salt, table", 2), ("Spices, chili powder", 1)], [("1 bowl", 250)], 1.0),
    # The filling of a litti is sattu, which is roasted chana ground to flour.
    ("Litti chokha, home style", [("Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)", 90), ("Roasted chana (chickpeas)", 45), (WATER, 55), ("Ghee, clarified butter", 12), ("Onions, raw", 20), ("Eggplant, cooked, boiled, drained, without salt", 100), ("Potato, boiled, NFS", 50), ("Tomatoes, raw", 40), ("Oil, mustard", 5), ("Salt, table", 3)], [("1 plate (3 litti)", 400)], 0.96),
    # Added on 1 January 2027: the only chicken biryani was the one of the US survey, 104 kcal in 100 g, half of the vegetable
    # biryani beside it. A family's pot: 200 g of raw basmati, 350 g of chicken on the bone, onions fried brown, oil and ghee.
    ("Chicken biryani, home style", [("Rice, white, cooked, no added fat", 580), ("Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw", 230), ("Yogurt, whole milk, plain", 100), ("Onions, raw", 150), ("Tomatoes, raw", 60), ("Canola oil", 30), ("Ghee, clarified butter", 15), ("Milk, whole", 30), ("Garlic, raw", 10), ("Ginger root, raw", 10), ("Spices, chili powder", 3), ("Spices, turmeric, ground", 1), ("Salt, table", 7)], [("1 plate", 300), ("1 bowl", 200)], 0.9),
]


def recipes(foods):
    by_name = {}
    for f in foods:  # FNDDS first, so it wins on duplicate names
        by_name.setdefault(f[1], f)
    out = []
    for i, (name, parts, portions, yf) in enumerate(RECIPES):
        tot = [0.0] * len(NUTRIENTS)
        weight = 0.0
        unknown = set()  # not known of the food most of it is made of, and nothing from the rest: not known of the dish, never 0
        for ing, g in parts:
            weight += g
            if ing == WATER:
                continue
            f = by_name.get(ing)
            if not f:
                raise SystemExit(f"Recipe '{name}': ingredient not found: {ing}")
            if g > sum(x for i, x in parts if i != WATER) / 2:
                unknown = {j for j, v in enumerate(f[3]) if v is None}
            for j, v in enumerate(f[3]):
                tot[j] += (v or 0) * g / 100
        cooked = weight * yf
        row = [9000000 + i, name, "r", [None if j in unknown and not t else rd(t * 100 / cooked) for j, t in enumerate(tot)], [[l, g] for l, g in portions]]
        by_name.setdefault(name, row)  # a dish can be made with one above it: the sev on a misal
        out.append(row)
    return out


def add_ours(dest):
    """Put the app's own rows (IFCT, RECIPES) that are missing into a finished foods.json; no other row is touched."""
    data = json.loads(Path(dest).read_text(encoding="utf-8"))
    usda, indb = [f for f in data["f"] if f[2] != "i"], [f for f in data["f"] if f[2] == "i"]
    had = {f[0] for f in data["f"]}
    usda += [f for f in ifct_rows() if f[0] not in had]
    new = [f for f in recipes(usda) if f[0] not in had]
    data["f"] = sorted(usda + new, key=lambda r: (r[2] != "f", r[1].lower())) + indb
    Path(dest).write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"{len(data['f']) - len(had)} foods added, {len(data['f'])} -> {dest}")


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--ours":
        return add_ours(sys.argv[2])
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    sr, fndds, dest = sys.argv[1:]
    foods = load(fndds, "f") + load(sr, "s") + ifct_rows()
    foods += recipes(foods)
    foods.sort(key=lambda r: (r[2] != "f", r[1].lower()))
    data = {"v": 1, "n": [k for k, _ in NUTRIENTS], "f": foods}
    Path(dest).write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"{len(foods)} foods -> {dest} ({Path(dest).stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    main()
