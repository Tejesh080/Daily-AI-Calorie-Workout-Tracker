#!/usr/bin/env python3
"""Merge Indian recipes from the Indian Nutrient Databank (INDB) into public/foods.json.

Usage:
  bash scripts/fetch_indb.sh                         # downloads INDB into data/indb
  python3 scripts/build_indb.py data/indb public/foods.json

Source: Vijayakumar A, Dubasi HB, Awasthi A, Jaacks LM. Development of an Indian Food Composition Database.
Curr Dev Nutr 2024;8(7):103790. https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-
The article is CC BY 4.0; the data repository has no licence file, so written permission is needed before
public release (tracked in docs/superpowers/specs/2026-11-24-india-launch-design.md).

Rows are appended as [id, name, "i", [per-100 g values], [[portion, grams]], tags]. tags: "n" non-veg, "e" egg,
"v" veg, with "j" added for veg dishes without onion, garlic, root vegetables, mushroom or honey (Jain).
Running it again replaces earlier INDB rows, so it is safe to repeat.

Dishes are left out when their numbers are not plausible: deep-fried dishes where the recipe counts all the
frying oil (fat over 30 g per 100 g), dishes whose energy differs from protein, carbs, fat and fibre by more than
25%, other dishes over 40 g fat per 100 g that are not dressings, butters or nut dishes, two that were weighed with
their cooking water, and one that is a dry mix.

tests/indianfoods.test.ts holds the dishes whose numbers were wrong until January 2027: gravy that counted as fried, oil
of the pan that stayed in every fried food, and water that is poured away.
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

# App nutrient key -> INDB columns to add (with a multiplier). Missing keys stay null (no data).
MAP = {
    "kcal": [("energy_kcal", 1)], "protein": [("protein_g", 1)], "carbs": [("carb_g", 1)], "fat": [("fat_g", 1)],
    "satfat": [("sfa_mg", 0.001)], "fibre": [("fibre_g", 1)], "sodium": [("sodium_mg", 1)],
    "potassium": [("potassium_mg", 1)], "calcium": [("calcium_mg", 1)], "iron": [("iron_mg", 1)],
    "magnesium": [("magnesium_mg", 1)], "zinc": [("zinc_mg", 1)], "phosphorus": [("phosphorus_mg", 1)],
    "selenium": [("selenium_ug", 1)],
    # INDB gives retinol and total carotenoids separately. Not all carotenoids become vitamin A, so this uses
    # a conservative 24:1 conversion for the carotenoid part.
    "vitA": [("vita_ug", 1), ("carotenoids_ug", 1 / 24)],
    # Vitamin D from D3 only. INDB's D2 figures give plant foods vitamin D they don't have (7.5 ug per 100 g of chapati,
    # 12 ug of rajma curry), which would show a day of rotis and dal as meeting the vitamin D target.
    "vitC": [("vitc_mg", 1)], "vitD": [("vitd3_ug", 1)], "vitE": [("vite_mg", 1)],
    "vitK": [("vitk1_ug", 1), ("vitk2_ug", 1)], "thiamin": [("vitb1_mg", 1)], "riboflavin": [("vitb2_mg", 1)],
    "niacin": [("vitb3_mg", 1)], "vitB6": [("vitb6_mg", 1)], "folate": [("folate_ug", 1)],
    "cholesterol": [("cholesterol_mg", 1)],
}

NONVEG = re.compile(r"chicken|mutton|lamb|beef|pork|\bham\b|bacon|salami|sausage|gelatin|mackerel|pomfret|rohu|prawn|shrimp|\bfish|crab|tuna|salmon|sardine|meat", re.I)
EGG = re.compile(r"\begg\b|\beggs\b|mayonnaise", re.I)
NOT_JAIN = re.compile(r"onion|garlic|potato|carrot|radish|beet ?root|ginger, fresh|ginger juice|\byam\b|colocasia|turnip|shallot|mushroom|honey|stock cube|brinjal|baingan|eggplant|vangi", re.I)
LEGIT_FAT = re.compile(r"dressing|mayonnaise|butter|ghee|chikki|peanut|almond|cashew|sesame", re.I)

# INDB adds every drop of the frying oil to a deep-fried dish (480 ml of oil for 80 g of atta in Poori), so poori,
# samosa, pakora, vada and gulab jamun came out at 600 to 800 kcal per 100 g and were left out. For recipes that use a
# deep-frying quantity of oil, count only what the food absorbs: OIL_UPTAKE grams per gram of fried dough or batter,
# a typical figure for deep-fried Indian snacks. Less oil than DEEP_FRY_G is shallow frying, mostly eaten, and kept.
OIL_UPTAKE = 0.15
DEEP_FRY_G = 90
# Grams per unit as INDB itself counts them (INDB.do), by the first letter of the food code: T oils, K water, C spices, L milk
# and cheese, and so on. With weights of our own (oil at 0.92 g per ml) 20 to 40 g of the frying oil stayed in every recipe.
ML = dict.fromkeys("AEGHIKLTVX", 1.0)
TSP = {**dict.fromkeys("GHBUDV", 2), "A": 2.5, "C": 0.5, "I": 4, "T": 4, "M": 5, "L": 5, "K": 5, "E": 5, "X": 6, "W": 6}
TBSP = {**dict.fromkeys("DGHBUA", 7), "C": 5, "V": 8, "I": 12, "T": 13.5, "K": 15, "E": 15, "L": 15, "Z": 15, "X": 20, "W": 20, "F": 40}
# What is fried in a dish that is more than that, by its words in the recipe: only this takes up oil. The gravy, the rice and
# the curd of these dishes counted as fried too, and a bowl of kadhi came to 828 kcal.
VEG_KOFTA = r"peas|spinach|bread|paneer|kamal|banana|cauliflower|cabbage|ghia|potato|besan|cornflour"
FRIED = {
    "Chinese cabbage and meat ball soup": r"minced",
    "Paneer pulao": r"paneer",
    "Spaghetti and cheese balls in tomato sauce": r"paneer|bread|cheese",
    "Besan kadhi with pakodies": r"besan|spinach|onion",
    **dict.fromkeys(("Pea kofta curry (Matar kofta curry)", "Spinach kofta curry (Palak kofta curry)", "Paneer kofta curry",
                     "Lotus stem kofta curry (Kamal kakdi kofta curry)", "Raw banana kofta curry (Kela kofta curry)",
                     "Cauliflower kofta curry (Phoolgobhi kofta curry)", "Cabbage kofta curry (Pattagobhi kofta curry)",
                     "Ghiya/Lauki Kofta Curry", "Spinach paneer kofta curry (Palak paneer kofta curry)",
                     "Vegetarian egg kofta curry"), VEG_KOFTA),
    "Dum aloo": r"potato",
    "Methi chaman": r"potato|methi",
    "Jackfruit sabzi (Kathal ki sabzi)": r"kathal",
    "Jackfruit/Kathal (dry)": r"jackfruit",
    "Yam fried (Zimikand/Suran fried)": r"yam",
    "Paneer makhana korma": r"paneer|makhana",
    "Chilli paneer": r"paneer|cornflour",
    "Tomato fish": r"fish|potatoes",
    "Shahi keema kofta curry": r"minced",
    "Indian lamb and egg curry (Nargisi kofta)": r"minced|egg|gram flour",
    "Vegetarian nargisi kofta curry": r"potato|paneer|bread",
    "Soya chunks sweet and sour (Nutrinugget sweet and sour)": r"nutrinugget|cornflour|egg",
    "Chicken sweet and sour": r"^chicken *$|cornflour|egg",
    "Vegetable yakhni": r"bottle gourd",
    "Potato kofta curry (Aloo kofta curry)": r"potato|egg",
    "Yam kofta curry (Zimikand/Suran kofta curry)": r"yam|egg",
    "Jackfruit kofta curry (Kathal ka kofta curry)": r"jack ?fruit|egg",
    "Creamed spinach and mushroom": r"mushroom",
    "Cabbage manchurian (Pattagobhi manchurian)": r"gobi|flour",
    "Gobi 65": r"gobi|flour|curd",
    "Khakhra chaat": r"gram flour",
    "Bhel puri": r"gram flour|maida",
    "Spicy corn chaat": r"gram flour",
    "Vegetable burger": r"cabbage|peas|carrot|potato|egg|crumbs|bread slice",
    # Fried before the syrup or the curd goes over them, which takes up no oil.
    "Gulab Jamun with khoya": r"^(?!.*(sugar|water))",
    "Gulab jamun with milk powder": r"^(?!.*(sugar|water))",
    "Boondi raita": r"^(?!.*(curd|yogh?urt|dahi|water))",
    "Dahi vadas/Dahi bhalla": r"^(?!.*(curd|yogh?urt|dahi|sugar))",
    "Gunjia": r"^(?!.*curd)",
}
# Weighed together with the water they are boiled in, which is poured away: 45 kcal for 100 g of boiled egg, 42 kcal for
# 100 g of pasta. The US data has both as they are eaten, so these two are left out.
WITH_COOKING_WATER = {"Boiled egg (Ubla anda)", "Classic italian pasta"}
# The other way round: the recipe names no water, so 100 g of the cooked dish had the energy of its dry rice or dal, and a
# plate that was weighed counted up to three times. Added is the water (g) that the same book gives a sister recipe for as
# much rice, rice flakes, semolina or dal: lemon rice, mixed vegetable pulao, vegetable poha, semolina upma, dal makhani.
# A serving keeps its calories and gets its cooked weight.
MISSING_WATER = {
    "Tamarind rice (Chintapandu pulihora/Puliyodharai/Puli sadam/Huli anna)": 160,
    "Navratan pulao": 300,
    "Poha": 60,
    "Sprouts upma": 225,
    "Maa chaane ki dal": 1504,
}
# Water that is poured away or boils under the food (g of the recipe's own), which is not eaten: khaman had 55 kcal in 100 g.
# Of the 540 g that 60 g of chana dal is soaked and ground in, the dal keeps about its own weight; 80 g of lasagne, 100 g.
POURED_AWAY = {
    "Khaman (dhokla)": 480,
    "Rice puttu (Ari puttu)": 600,
    "Lasagne with vegetables": 860,
    "Cabbage manchurian (Pattagobhi manchurian)": 960,
    "Gobi 65": 960,
}
# A dry mix for small children, not the khichdi its name says (383 kcal in 100 g).
NOT_THE_DISH = {"Rice dal porridge (Chawal dal ki khichdi/khichri)"}
# Nutrients whose share in the frying oil INDB doesn't give, so they can't be corrected: left unknown.
OIL_UNKNOWN = {"satfat", "vitE", "vitK"}


def grams(r):
    """An ingredient's amount in grams, as INDB adds it up. What has no food code is not in its sums."""
    amt, unit, kind = float(r["amount"] or 0), r["unit"], str(r["food_code"] or "")[:1]
    if not kind:
        return 0.0
    if unit == "g":
        return amt
    if unit == "C":
        return amt * 240
    per = {"ml": ML, "tsp": TSP, "tbsp": TBSP}.get(unit)
    return amt * (per.get(kind, 0) if per else 2 if unit in ("sprig", "small") else 0)


def frying(recipe_rows, name):
    """(frying oil, all other ingredients, the fried part of them) in grams, or None if the recipe isn't deep-fried."""
    oil = other = fried = 0.0
    part = re.compile(FRIED[name], re.I) if name in FRIED else None
    for r in recipe_rows:
        g = grams(r)
        note = " ".join(str(r[k] or "") for k in ("amount_org", "unit_org"))
        if "fry" in note.lower() and re.search(r"oil|ghee|fat", str(r["food_name"]), re.I):
            oil += g
            continue
        other += g
        if not part or part.search(str(r["ingredient_name_org"] or "")):
            fried += g
    return (oil, other, fried) if oil >= DEEP_FRY_G and other > 0 else None


def drop_unabsorbed_oil(vals, keys, oil, other, fried):
    """Per 100 g values with only the absorbed oil counted, or None if INDB's numbers don't fit the recipe."""
    total = oil + other  # INDB's per 100 g figures are for the whole pot, oil included
    fat_rest = vals[keys.index("fat")] * total / 100 - oil
    if fat_rest < -0.03 * total or fat_rest > 0.35 * other:
        return None
    absorbed = OIL_UPTAKE * fried
    after = other + absorbed
    out = []
    for k, v in zip(keys, vals):
        if v is None:
            out.append(None)
        elif k == "fat":
            out.append(rd((max(0.0, fat_rest) + absorbed) * 100 / after))
        elif k == "kcal":
            out.append(None)  # worked out from the corrected macros below
        elif k in OIL_UNKNOWN:
            out.append(None)
        else:
            out.append(rd(v * total / after))
    # Energy from the corrected macros (4, 4, 9 and 2 kcal per gram of protein, carbs, fat and fibre).
    g = lambda k: out[keys.index(k)] or 0
    out[keys.index("kcal")] = rd(g("protein") * 4 + g("carbs") * 4 + g("fat") * 9 + g("fibre") * 2)
    return out, after / total


def rd(x):
    if x is None:
        return None
    if x == 0:
        return 0
    return float(f"{x:.3g}")


def rows(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    it = wb.worksheets[0].iter_rows(values_only=True)
    head = next(it)
    return [dict(zip(head, r)) for r in it]


def tags_for(ingredients):
    text = " | ".join(ingredients)
    if NONVEG.search(text):
        return "n"
    if EGG.search(text):
        return "e"
    return "v" if NOT_JAIN.search(text) else "vj"


# Some INDB servings are the whole batch ("1 chicken" of tandoori chicken is 1,441 g, "1 piece" of rasgulla 342 g).
# A serving above its unit's limit is dropped, and the app offers 100 g instead.
# Small pieces (a biscuit, an appam, a vada) are well under 120 g; flatbreads, dosas and rolls under 300 g.
SMALL_PIECE = re.compile(r"piece|biscuit|cookie|ladoo|laddoo|burfi|barfi|idli|kebab|kabab|kofta|patty|tart|pastry|egg$|appam|samosa|"
                         r"kachori|poori|vada|pakora|bonda|cutlet|gulab jamun|dhokla|puff|square|finger|candy|cookies|ribbon|straw|shell", re.I)
BIG_PIECE = re.compile(r"dosa|chapati|roti|parantha|paratha|naan|thepla|khakhra|cheela|chilla|pancake|omelette|uttapam|pesarattu|"
                       r"roll|bun|sandwich|triangle|slice", re.I)
WHOLE = re.compile(r"chicken$|fish$|cake$|pie$|flan|box|jar|meringue|souffle dish|casserole|shallow dish|half-pints|puttu|swan|nest|basket", re.I)
LIMITS = [(re.compile(r"plate|dish|portion", re.I), 400), (re.compile(r"bowl", re.I), 460), (re.compile(r"glass|cup|mug", re.I), 400)]
# Typical piece weights where INDB's serving is a fraction of the batch that is clearly too big.
SERVINGS = {
    "Gulab Jamun with khoya": ["1 gulab jamun (with syrup)", 50],
    "Gulab jamun with milk powder": ["1 gulab jamun (with syrup)", 50],
    "Rice puttu (Ari puttu)": ["1 puttu", 120],
}


def serving_ok(unit, g):
    if not 5 <= g <= 1500 or WHOLE.search(unit):
        return False
    if SMALL_PIECE.search(unit):
        return g <= 120
    if BIG_PIECE.search(unit):
        return g <= 300
    for pat, limit in LIMITS:
        if pat.search(unit):
            return g <= limit
    return g <= 500


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(1)
    src, dest = Path(sys.argv[1]), Path(sys.argv[2])
    data = json.loads(dest.read_text(encoding="utf-8"))
    keys = data["n"]

    ingredients, fried, recipe_rows = {}, set(), {}
    for r in rows(src / "recipes.xlsx"):
        code = r["recipe_code"]
        ingredients.setdefault(code, []).append(str(r["food_name"] or ""))
        recipe_rows.setdefault(code, []).append(r)
        note = " ".join(str(r[k] or "") for k in ("ingredient_name_org", "amount_org", "unit_org")).lower()
        if "fry" in note:
            fried.add(code)

    out, dropped, corrected = [], {"fried": 0, "energy": 0, "fat": 0, "water": 0, "portion": 0}, []
    watered, named = set(), set()
    for r in rows(src / "INDB.xlsx"):
        code, name = r["food_code"], re.sub(r"\s+", " ", str(r["food_name"])).strip()
        named.add(name)
        if name in WITH_COOKING_WATER or name in NOT_THE_DISH:
            dropped["water"] += 1
            continue
        e, p, c, f, fb = (r.get(k) or 0 for k in ("energy_kcal", "protein_g", "carb_g", "fat_g", "fibre_g"))
        if e > 20 and abs(p * 4 + c * 4 + f * 9 + fb * 2 - e) / e > 0.25:
            dropped["energy"] += 1
            continue
        vals = []
        for k in keys:
            cols = MAP.get(k)
            if not cols:
                vals.append(None)
                continue
            got = [r.get(col) for col, _ in cols]
            vals.append(None if all(g is None for g in got) else rd(sum((g or 0) * m for g, (_, m) in zip(got, cols))))

        scale = 1.0  # serving weight change once unabsorbed frying oil is taken out
        fry = frying(recipe_rows.get(code, []), name) if code in fried else None
        if fry:
            fixed = drop_unabsorbed_oil(vals, keys, *fry)
            if fixed:
                vals, scale = fixed
                f = vals[keys.index("fat")]
                corrected.append(name)
        if name in MISSING_WATER:
            pot = sum(grams(x) for x in recipe_rows[code])
            scale = (pot + MISSING_WATER[name]) / pot
            vals = [None if v is None else rd(v / scale) for v in vals]
            watered.add(name)
        if name in POURED_AWAY:
            pot = sum(grams(x) for x in recipe_rows[code]) - (fry[0] if fry else 0)
            thinner = (pot - POURED_AWAY[name]) / pot
            scale *= thinner
            vals = [None if v is None else rd(v / thinner) for v in vals]
            f = vals[keys.index("fat")]
            watered.add(name)
        if code in fried and f > 30:
            dropped["fried"] += 1
            continue
        if f > 40 and not LEGIT_FAT.search(name):
            dropped["fat"] += 1
            continue

        portions = []
        unit, per = (r.get("servings_unit") or "").strip(), r.get("unit_serving_energy_kcal")
        if name in SERVINGS:
            portions.append(SERVINGS[name])
        elif unit and per and e:
            g = round(per / e * 100 * scale)
            kcal = vals[keys.index("kcal")] or 0
            if serving_ok(unit, g) and kcal * g / 100 <= 900:
                portions.append([f"1 {unit}", g])
            else:
                dropped["portion"] += 1
        out.append([f"i-{code}", name, "i", vals, portions, tags_for(ingredients.get(code, []))])

    assert watered == set(MISSING_WATER) | set(POURED_AWAY), (set(MISSING_WATER) | set(POURED_AWAY)) - watered
    assert not set(FRIED) - named, set(FRIED) - named
    data["f"] = [f for f in data["f"] if f[2] != "i"] + out
    dest.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"INDB: added {len(out)} Indian dishes ({len(corrected)} deep-fried ones counted with absorbed oil only), "
          f"left out {sum(dropped[k] for k in ('fried', 'energy', 'fat', 'water'))} and {dropped['portion']} implausible servings ({dropped}). "
          f"{len(data['f'])} foods -> {dest}")


if __name__ == "__main__":
    main()
