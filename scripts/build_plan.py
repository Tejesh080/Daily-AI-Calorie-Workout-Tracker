#!/usr/bin/env python3
"""Build src/data/plan.json from public/foods.json.

Produces:
- days: legacy Adelaide 7-day starter plan (kept unchanged for AUD saves)
- plans: four Indian plans (veg, egg, nonveg, jain), 28 days each (4 weeks of 7 days, Monday first),
  ~2000 kcal/day base, built from INDB dishes (source "i") and USDA foods. Every day keeps the protein share in PROTEIN_FLOOR.
  The four weeks of every diet come from scripts/solve_plan.py (via scripts/plan_solved.json); the food table is plan_weeks.py.
- prep: each week's Sunday prep list, also from solve_plan.py

Usage: python3 scripts/build_plan.py public/foods.json src/data/plan.json
"""
import json
import re
import sys

OATS, MILK, WHEY, BERRY, CHIA = "Oats, raw", "Milk, low fat (1%)", "Nutritional powder mix, whey based, NFS", "Berries, frozen", "Chia seeds"
CHICK = "Chicken breast, baked, broiled, or roasted, skin not eaten, from raw"
RICE, VEG, OIL = "Rice, white, cooked, no added fat", "Classic mixed vegetables, frozen, cooked, no added fat", "Olive oil"
GREEK, BANANA, ALMOND = "Yogurt, Greek, nonfat milk, plain", "Banana, raw", "Almonds, unsalted"
LENTIL, TUNA = "Lentils, from dried, no added fat", "Fish, tuna, canned"
FLOUR = "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program)"
COS, CARROT, EGG, BREAD, APPLE = "Romaine lettuce, raw", "Carrots, raw", "Egg, whole, boiled or poached", "Bread, whole wheat", "Apple, raw"
TURKEY, WRAP, COTTAGE = "Turkey, ground", "Tortilla, whole wheat", "Cheese, cottage, low fat"
SALMON, POTATO, PB = "Fish, salmon, pink, canned, drained solids", "Potato, baked, peel eaten", "Peanut butter, smooth style, without salt"
TOFU, CHICKPEA = "Tofu, raw, firm, prepared with calcium sulfate", "Chickpeas, from canned, no added fat"
BEEF = "Beef, ground, 95% lean meat / 5% fat, crumbles, cooked, pan-browned"
BASA = "Fish, catfish, channel, wild, cooked, dry heat"  # basa is a pangasius catfish
ORANGE = "Orange, raw"
ML = 1.03  # grams per ml of milk
# Lowest protein share of a day's calories, by diet: 115 g (veg, Jain), 120 g (egg) and 130 g (non-veg) at the 2000 kcal base.
# The plans also have to average 125, 130, 140 and 125 g (AVG_PROTEIN_G below; scripts/solve_plan.py aims for more).
# Whey in a snack on up to 5 days a week, hung curd 200 g on up to 5 days, soya on up to 4, tofu in up to 3 meals and paneer in
# one meal a day on up to 6 days carry the protein; tests/plans.test.ts holds the same numbers.
PROTEIN_FLOOR = {"veg": 23, "egg": 24, "nonveg": 26, "jain": 23}
AVG_PROTEIN_G = {"veg": 125, "egg": 130, "nonveg": 140, "jain": 125}


def slaw(g):
    return [(COS, round(g * 0.6)), (CARROT, round(g * 0.4))]


# [breakfast, lunch, snack, dinner] for Monday..Sunday: (name, shown text, [(ingredient, grams)])
PLAN = [
    [("Oats and whey bowl", "Oats 65 g dry, light milk 250 ml, whey 25 g, frozen berries 120 g, chia 10 g", [(OATS, 65), (MILK, 250 * ML), (WHEY, 25), (BERRY, 120), (CHIA, 10)]),
     ("Chicken rice bowl", "Chicken 150 g, cooked rice 270 g, frozen mixed veg 250 g, olive oil 8 g", [(CHICK, 150), (RICE, 270), (VEG, 250), (OIL, 8)]),
     ("Yoghurt and fruit", "0% Greek yoghurt 200 g, banana 120 g, almonds 20 g", [(GREEK, 200), (BANANA, 120), (ALMOND, 20)]),
     ("Red lentil dal, roti and tuna", "Cooked red lentil dal 180 g, tuna 90 g drained, 2 rotis (70 g dry flour), cos and carrot slaw 150 g", [(LENTIL, 180), (TUNA, 90), (FLOUR, 70)] + slaw(150))],
    [("Egg and chicken toast", "2 eggs, cooked chicken 75 g, wholemeal toast 100 g, apple 150 g", [(EGG, 100), (CHICK, 75), (BREAD, 100), (APPLE, 150)]),
     ("Turkey wrap", "Turkey mince 130 g, wholemeal wrap 110 g, cottage cheese 80 g, cos and carrot salad 200 g", [(TURKEY, 130), (WRAP, 110), (COTTAGE, 80)] + slaw(200)),
     ("Protein smoothie", "Whey 30 g, light milk 250 ml, banana 130 g, almonds 15 g", [(WHEY, 30), (MILK, 250 * ML), (BANANA, 130), (ALMOND, 15)]),
     ("Pink salmon and potatoes", "Canned pink salmon 165 g drained, baked potato 350 g, frozen mixed veg 300 g, olive oil 10 g", [(SALMON, 165), (POTATO, 350), (VEG, 300), (OIL, 10)])],
    [("Greek yoghurt oats", "0% Greek yoghurt 280 g, oats 65 g dry, frozen berries 100 g, peanut butter 10 g", [(GREEK, 280), (OATS, 65), (BERRY, 100), (PB, 10)]),
     ("Chicken dal and rice", "Chicken 120 g, red lentil dal 200 g, cooked rice 170 g, frozen mixed veg 150 g", [(CHICK, 120), (LENTIL, 200), (RICE, 170), (VEG, 150)]),
     ("Whey and fruit", "Whey 30 g, apple 180 g, almonds 20 g", [(WHEY, 30), (APPLE, 180), (ALMOND, 20)]),
     ("Tofu and chickpea wraps", "Firm tofu 160 g, chickpeas 100 g drained, wholemeal wrap 100 g, cos and carrot salad 200 g, 0% yoghurt 80 g", [(TOFU, 160), (CHICKPEA, 100), (WRAP, 100), (GREEK, 80)] + slaw(200))],
    [("Eggs and protein oats", "2 eggs, oats 70 g dry, whey 15 g, frozen berries 100 g, milk 200 ml", [(EGG, 100), (OATS, 70), (WHEY, 15), (BERRY, 100), (MILK, 200 * ML)]),
     ("Tuna rice salad", "Tuna 140 g drained, cooked rice 200 g, frozen mixed veg 250 g, olive oil 12 g", [(TUNA, 140), (RICE, 200), (VEG, 250), (OIL, 12)]),
     ("Greek yoghurt and banana", "0% Greek yoghurt 250 g, banana 150 g, chia 15 g, almonds 10 g", [(GREEK, 250), (BANANA, 150), (CHIA, 15), (ALMOND, 10)]),
     ("Chicken roti plate", "Chicken 120 g, 2 rotis (60 g dry flour), red lentil dal 140 g, frozen mixed veg 200 g", [(CHICK, 120), (FLOUR, 60), (LENTIL, 140), (VEG, 200)])],
    [("Protein overnight oats", "Oats 70 g dry, 0% Greek yoghurt 200 g, whey 20 g, frozen berries 150 g, chia 10 g", [(OATS, 70), (GREEK, 200), (WHEY, 20), (BERRY, 150), (CHIA, 10)]),
     ("Lean beef rice bowl", "Extra lean beef mince 120 g, cooked rice 200 g, frozen mixed veg 220 g, olive oil 8 g", [(BEEF, 120), (RICE, 200), (VEG, 220), (OIL, 8)]),
     ("Cottage cheese snack", "Low fat cottage cheese 220 g, apple 200 g, almonds 10 g", [(COTTAGE, 220), (APPLE, 200), (ALMOND, 10)]),
     ("Basa, potato and dal", "Basa 160 g cooked, potato 210 g, red lentil dal 190 g, cos and carrot salad 200 g, oil 8 g", [(BASA, 160), (POTATO, 210), (LENTIL, 190), (OIL, 8)] + slaw(200))],
    [("Egg and chicken wrap", "2 eggs, cooked chicken 80 g, wrap 90 g, cos and carrot slaw 120 g, orange 150 g", [(EGG, 100), (CHICK, 80), (WRAP, 90), (ORANGE, 150)] + slaw(120)),
     ("Chicken rice and veg", "Chicken 125 g, cooked rice 210 g, frozen mixed veg 250 g, olive oil 9 g", [(CHICK, 125), (RICE, 210), (VEG, 250), (OIL, 9)]),
     ("Whey yoghurt bowl", "Whey 25 g, 0% Greek yoghurt 180 g, banana 150 g, almonds 12 g", [(WHEY, 25), (GREEK, 180), (BANANA, 150), (ALMOND, 12)]),
     ("Chickpea and tofu roti", "Firm tofu 170 g, chickpeas 115 g drained, 2 rotis (70 g dry flour), cos and carrot salad 180 g", [(TOFU, 170), (CHICKPEA, 115), (FLOUR, 70)] + slaw(180))],
    [("Oats and eggs", "Oats 65 g dry, light milk 250 ml, 2 eggs, frozen berries 120 g, whey 15 g", [(OATS, 65), (MILK, 250 * ML), (EGG, 100), (BERRY, 120), (WHEY, 15)]),
     ("Pink salmon rice bowl", "Canned pink salmon 145 g drained, cooked rice 180 g, frozen mixed veg 250 g, oil 8 g", [(SALMON, 145), (RICE, 180), (VEG, 250), (OIL, 8)]),
     ("Cottage cheese and fruit", "Low fat cottage cheese 230 g, banana 130 g, almonds 15 g", [(COTTAGE, 230), (BANANA, 130), (ALMOND, 15)]),
     ("Chicken lentil roti", "Chicken 115 g, red lentil dal 180 g, 2 small rotis (55 g dry flour), cos and carrot salad 200 g", [(CHICK, 115), (LENTIL, 180), (FLOUR, 55)] + slaw(200))],
]

# ---------- Indian meal plans (base ~2000 kcal/day, >=25% protein) ----------
# INDB Jain-safe (vj) dishes
ROTI = "Chapati/Roti"
SOYA_ROTI = "Soya roti"
I_RICE = "Boiled rice (Uble chawal)"
DHULI_MOONG = "Washed moong dal (Dhuli moong ki dal)"
DAL_DHOKLI = "Dal dhokli"
POSHTIK_KHICHDI = "Poshtik khichdi/khichri"
PALAK_KHICHDI = "Spinach khichri (Palak khichri/khichdi)"
DALIA_KHICHDI = "Cracked wheat khichri/khichdi (Dalia khichri/khichdi)"
PLAIN_DOSA = "Dosa, plain"  # USDA cooked weight (210 kcal/100 g, 80 g/dosa); INDB row omits batter water (381 kcal/100 g)
JOWAR_DOSA = "Jowar dosa"
IDLI = "Idli"
RAVA_IDLI = "Semolina idli (Suji/Rava idli)"
POHA_CURD = "Poha with curd (Poha aur dahi)"
SPROUTS_UPMA = "Sprouts upma"
KHAMAN = "Khaman (dhokla)"
BESAN_BATHUA = "Besan bathua chilla/cheela"
METHI_THEPLA = "Methi thepla"
KHAKHRA = "Khakhra"
LEMON_RICE = "Lemon rice (Pulihora, Elumichai sadam, Chitranna)"
TAMARIND_RICE = "Tamarind rice (Chintapandu pulihora/Puliyodharai/Puli sadam/Huli anna)"
BHARWA_BHINDI = "Stuffed okra (Bharwa bhindi)"
BROCCOLI_DELIGHT = "Broccoli delight"
CUCUMBER_RAITA = "Cucumber raita (Kheere ka raita)"
PALAK_RAITA = "Spinach raita (Palak ka raita)"
LAUKI_RAITA = "Bottle gourd raita (Ghiya/Lauki ka raita)"
MOONG_RAITA = "Sprouted moong raita"
MINT_RAITA = "Mint raita (Pudinay ka raita)"
PUMPKIN_RAITA = "Pumpkin raita (Kaddu ka raita)"
POMEGRANATE_RAITA = "Pomegranate raita (Anaar ka raita)"
BATHUA_RAITA = "Bathua raita"
CUCUMBER_CURD = "Cucumber and yogurt salad (Kheere aur dahi ka salad)"
SALTED_LASSI = "Lassi (salted)"
POHA_CHANA = "Rice flakes and roasted channa"
OAT_PORRIDGE = "Oatmeal Porridge"

# INDB Veg (v) dishes
SPROUT_POHA = "Sprouted moong poha"
RAVA_UPMA = "Semolina upma (Suji/Rava upma)"
BESAN_CHILLA = "Gram flour chilla/cheela (Besan chilla/cheela)"
PANEER_CHILLA = "Paneer stuffed cheela/chilla"
MOONG_CHILLA = "Moong dal stuffed cheela/chilla (Moong dal ka cheela/chilla)"
POSHTIK_CHILLA = "Poshtik chilla/cheela"
PESARATTU = "Moong bean dosa (Pesarattu)"
DHOKLA = "Dhokla"
PALAK_PANEER = "Spinach paneer (Palak paneer)"
MATAR_PANEER = "Pea paneer curry (Matar paneer)"
KADHAI_PANEER = "Kadhai Paneer"
VEG_PANEER_STEW = "Veg paneer stew"
PANEER_TIKKA = "Paneer shaslik/tikka"
SOYABEAN_CURRY = "Soyabean curry"
SOYA_MATAR = "Soya chunks and peas (Nutrinugget matar)"
SOYA_KEBAB = "Soya seekh kebab"
RAJMA = "Kidney bean curry (Rajmah curry)"
CHOLE = "Chickpeas curry (Safed channa curry)"
CHANA_DAL = "Split bengal gram dal (Channa dal)"
MASOOR_DAL = "Whole masoor (Masoor ki dal)"
MOONG_DAL = "Whole moong (Moong ki dal)"
ARHAR_PALAK = "Arhar with spinach (Arhar dal aur palak)"
MIXED_DAL = "Mixed dal"
PANCHMEL_DAL = "Panchmel dal"
DALMA = "Dalma"
DHANSAK = "Dhansak (vegetarian)"
SAMBAR = "Sambar"
DAL_MAKHANI = "Dal makhani"
CABBAGE_MATAR = "Cabbage and peas (Pattagobhi aur matar)"
GOBHI_MATAR = "Cauliflower, pea and potato bhujia (Phoolgobhi, matar aur aloo bhujia)"
BAINGAN_BHARTA = "Brinjal bhartha (Baingan ka bhartha)"
BHINDI_SABZI = "Okra/Lady's fingers fry (Bhindi sabzi/sabji/subji)"
SPROUT_SALAD = "Sprouted moong salad"
PEAS_PULAO = "Peas pulao (Matar pulao)"
VEG_KHICHDI = "Vegetable khichdi/khichri"
QUINOA_KHICHDI = "Quinoa khichdi/khichri"
TOMATO_ONION_RAITA = "Tomato onion raita (Tamatar aur pyaaz ka raita)"

# INDB Egg (e) dishes
CORN_OMELETTE = "Corn omelette/omlet"
EGG_CURRY = "Egg curry (Anda curry)"
ANDA_BHUJIA = "Indian style egg bhujia (Anda bhujia (Indian style))"
BAKED_EGGS = "Baked eggs in tomato sauce"
PALAK_EGG_BHURJI = "Spinach mushroom scrambled egg (Palak mushroom bhurji)"

# INDB Non-veg (n) dishes
CHICKEN_CURRY = "Chicken curry"
ROAST_CHICKEN_IN = "Roast chicken"
AFGHANI_CHICKEN = "Afghani chicken"
HANDI_CHICKEN = "Handi chicken"
LEMON_CHICKEN = "Lemon chicken"
TOMATO_CHICKEN = "Tomato chicken"
TANDOORI_FISH = "Tandoori fish"
FISH_COCONUT = "Fish in coconut milk (Nariyal ke doodh ke saath machli)"
HARIYALI_FISH = "Hariyali Fish Tikka"

# USDA staples used across Indian plans
TONED_MILK = "Milk, whole"  # Indian toned milk is ~3% fat
PANEER = "Paneer"  # IFCT 2017 (source "n"); USDA's "Cheese, paneer" had 22.5 g carbs per 100 g
HUNG_CURD = "Yogurt, Greek, plain, whole milk"
SOYA_DRY = "Textured vegetable protein, dry"
BOILED_SOYA = "Soybeans, mature cooked, boiled, without salt"
ROASTED_SOYA = "Soybeans, mature seeds, dry roasted"
LENTIL_NS = "Lentils, mature seeds, cooked, boiled, without salt"
CHICKPEA_NS = "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt"
RAJMA_NS = "Beans, kidney, all types, mature seeds, cooked, boiled, without salt"
EGG_BOILED = "Egg, whole, cooked, hard-boiled"
EGG_WHITE = "Egg, white, cooked, no added fat"
ROAST_CHICK = "Chicken, broilers or fryers, breast, meat only, cooked, roasted"
TILAPIA = "Fish, tilapia, cooked, dry heat"
CUCUMBER = "Cucumber, raw"
TOMATO = "Tomatoes, raw"
SPINACH_CK = "Spinach, cooked, boiled, drained, without salt"
OKRA_CK = "Okra, cooked, boiled, drained, without salt"
GUAVA = "Guava, raw"
PAPAYA = "Papaya, raw"
POMEGRANATE = "Pomegranate, raw"
PEANUTS = "Peanuts, roasted, unsalted"

# Countable serving units: food_name -> (grams_per_unit, singular, plural)
UNITS = {
    ROTI: (36, "roti", "rotis"),
    SOYA_ROTI: (50, "soya roti", "soya rotis"),
    METHI_THEPLA: (36, "methi thepla", "methi theplas"),
    EGG_BOILED: (50, "boiled egg", "boiled eggs"),
    EGG_WHITE: (33, "egg white", "egg whites"),
    IDLI: (40, "idli", "idlis"),
    RAVA_IDLI: (45, "rava idli", "rava idlis"),
    PLAIN_DOSA: (80, "plain dosa", "plain dosas"),
    JOWAR_DOSA: (45, "jowar dosa", "jowar dosas"),
    PESARATTU: (45, "pesarattu", "pesarattus"),
    BESAN_CHILLA: (70, "besan chilla", "besan chillas"),
    BESAN_BATHUA: (60, "besan bathua chilla", "besan bathua chillas"),
    POSHTIK_CHILLA: (72, "poshtik chilla", "poshtik chillas"),
    DHOKLA: (40, "dhokla piece", "dhokla pieces"),
    SOYA_KEBAB: (57, "soya seekh kebab", "soya seekh kebabs"),
    BANANA: (100, "banana", "bananas"),
    APPLE: (140, "apple", "apples"),
    ORANGE: (130, "orange", "oranges"),
    GUAVA: (100, "guava", "guavas"),
}

# Unsalted plain dal, rajma, chickpea and chicken entries that show "(salt to taste)".
SALT_TO_TASTE = {LENTIL_NS, CHICKPEA_NS, RAJMA_NS, ROAST_CHICK}

# Balancing roles used after practical-portion rounding to stay within 5% of calorie target.
# Plain rice/pulao and roti are trimmed first; dals stay >= 100 g.
ROLES = {
    I_RICE: "rice",
    PEAS_PULAO: "rice",
    LEMON_RICE: "rice",
    TAMARIND_RICE: "rice",
    LENTIL_NS: "dal",
    DHULI_MOONG: "dal",
    MOONG_DAL: "dal",
    MASOOR_DAL: "dal",
    CHANA_DAL: "dal",
    ARHAR_PALAK: "dal",
    MIXED_DAL: "dal",
    PANCHMEL_DAL: "dal",
    DALMA: "dal",
    DHANSAK: "dal",
    DAL_MAKHANI: "dal",
    DAL_DHOKLI: "dal",
    SAMBAR: "dal",
    ROTI: "roti",
    SOYA_ROTI: "roti",
}

# Minimum 100 g serving floor for dal, khichdi and curry main dishes so low targets never reduce them to spoonfuls.
MAIN_MIN_100 = {
    LENTIL_NS, DHULI_MOONG, MOONG_DAL, MASOOR_DAL, CHANA_DAL, ARHAR_PALAK, MIXED_DAL,
    PANCHMEL_DAL, DALMA, DHANSAK, DAL_MAKHANI, DAL_DHOKLI, SAMBAR,
    POSHTIK_KHICHDI, PALAK_KHICHDI, DALIA_KHICHDI, VEG_KHICHDI, QUINOA_KHICHDI,
    RAJMA, RAJMA_NS, CHOLE, PALAK_PANEER, MATAR_PANEER, KADHAI_PANEER, VEG_PANEER_STEW,
    SOYABEAN_CURRY, SOYA_MATAR, EGG_CURRY, BAKED_EGGS, CHICKEN_CURRY, TOMATO_CHICKEN,
    HANDI_CHICKEN, FISH_COCONUT,
}


def fmt_part(ing, g, label):
    g = round(g)
    if ing in UNITS:
        ug, sing, plur = UNITS[ing]
        cnt = max(1, round(g / ug))
        g = cnt * ug
        piece = f"{cnt} {sing if cnt == 1 else plur} ({g} g)"
    else:
        piece = f"{label} {g} g"
    if ing in SALT_TO_TASTE:
        piece += " (salt to taste)"
    return piece, g


def meal(name, parts):
    """Build an Indian meal spec from (food_name, grams, display_label) tuples.

    The shown text is generated from the same practical grams as items, with counts
    for countable foods and "(salt to taste)" for unsalted plain dal, chickpeas and chicken.
    """
    pieces = []
    norm_parts = []
    for ing, g, label in parts:
        piece, ng = fmt_part(ing, g, label)
        pieces.append(piece)
        norm_parts.append((ing, ng, label))
    if pieces:
        pieces[0] = pieces[0][0].upper() + pieces[0][1:]
    return (name, ", ".join(pieces), norm_parts)


INDIAN_PLANS = {"veg": [], "egg": [], "nonveg": [], "jain": []}  # filled by add_weeks() from plan_weeks.py

NONVEG_RE = re.compile(r"\b(chicken|mutton|lamb|beef|pork|ham|bacon|fish|tuna|salmon|tilapia|catfish|basa|prawn|shrimp|turkey|meat|seafood)\b", re.I)
EGG_RE = re.compile(r"\b(egg|eggs|omelet|omelette|anda|ande|mayonnaise)\b", re.I)
NOT_JAIN_RE = re.compile(r"\b(onion|garlic|potato|potatoes|carrot|carrots|radish|beetroot|ginger|yam|colocasia|turnip|shallot|mushroom|honey|brinjal|baingan|eggplant|vangi)\b", re.I)


def add_weeks():
    """Fill every Indian plan with its four weeks from plan_weeks.py, and register their serving rules."""
    import plan_weeks as W

    for k, (nm, _label) in W.K.items():
        if k in W.NEW_UNITS:
            UNITS.setdefault(nm, W.NEW_UNITS[k])
        if k in W.NEW_ROLES:
            ROLES.setdefault(nm, W.NEW_ROLES[k])
        if k in W.NEW_MAIN_MIN:
            MAIN_MIN_100.add(nm)
        if k in W.NEW_SALT:
            SALT_TO_TASTE.add(nm)
    weeks = {"veg": W.VEG_WEEKS, "egg": W.EGG_WEEKS, "nonveg": W.NONVEG_WEEKS, "jain": W.JAIN_WEEKS}
    for diet, wks in weeks.items():
        if len(wks) != 4:
            raise SystemExit(f"{diet}: expected 4 weeks, got {len(wks)}")
        for wk in wks:
            if len(wk) != 7:
                raise SystemExit(f"{diet}: every week needs 7 days")
            for day in wk:
                if len(day) != 4:
                    raise SystemExit(f"{diet}: every day needs 4 meals")
                built = []
                for name, spec in day:
                    parts = []
                    for item in spec.split(","):
                        key, grams = item.split()
                        if key not in W.K:
                            raise SystemExit(f"{diet} {name}: unknown food key {key}")
                        food, label = W.K[key]
                        parts.append((food, float(grams), label))
                    built.append(meal(name, parts))
                INDIAN_PLANS[diet].append(built)
        names = [m[0] for day in INDIAN_PLANS[diet] for m in day]
        dup = sorted({n for n in names if names.count(n) > 1})
        if dup:
            raise SystemExit(f"{diet}: repeated meal names {dup}")
        if len(INDIAN_PLANS[diet]) != 28:
            raise SystemExit(f"{diet}: expected 28 days, got {len(INDIAN_PLANS[diet])}")


def sig(x):
    return float(f"{x:.4g}")


def build_days(plan, lookup, n, diet=None, food_meta=None):
    out = []
    day_protein = []
    for di, day in enumerate(plan):
        meals = []
        for name, text, parts in day:
            tot = [0.0] * n
            items = []
            for part in parts:
                ing, g = part[0], part[1]
                label = part[2] if len(part) > 2 else None
                f = lookup.get(ing)
                if not f:
                    raise SystemExit(f"Not in foods.json: {ing}")
                if diet is not None:
                    src = f[2]
                    tag = f[5] if len(f) > 5 else ""
                    if src not in ("i", "n", "s", "f"):
                        raise SystemExit(f"Disallowed source {src!r} for {ing} in {diet}")
                    if diet in ("veg", "jain"):
                        if src == "i" and tag[:1] in ("n", "e"):
                            raise SystemExit(f"Non-veg/egg INDB dish {ing} ({tag}) in {diet}")
                        if NONVEG_RE.search(f[1]) or EGG_RE.search(f[1]):
                            raise SystemExit(f"Non-veg/egg food {f[1]} in {diet}")
                    if diet == "egg":
                        if src == "i" and tag[:1] == "n":
                            raise SystemExit(f"Non-veg INDB dish {ing} ({tag}) in egg")
                        if NONVEG_RE.search(f[1]):
                            raise SystemExit(f"Non-veg food {f[1]} in egg")
                    if diet == "jain":
                        if src == "i" and "j" not in tag:
                            raise SystemExit(f"Non-Jain INDB dish {ing} ({tag}) in jain")
                        if NOT_JAIN_RE.search(f[1]):
                            raise SystemExit(f"Non-Jain ingredient {f[1]} in jain")
                    if food_meta is not None:
                        fid = str(f[0])
                        if fid not in food_meta:
                            entry = {"l": label or f[1], "v": [None if v is None else sig(v) for v in f[3]]}
                            if ing in UNITS:
                                entry["u"] = list(UNITS[ing])
                            if ing in SALT_TO_TASTE:
                                entry["s"] = 1
                            if ing in ROLES:
                                entry["r"] = ROLES[ing]
                            if ing in MAIN_MIN_100:
                                entry["m"] = 100
                            food_meta[fid] = entry
                items.append([f[0], round(g)])
                for j, v in enumerate(f[3]):
                    tot[j] += (v or 0) * g / 100
            meals.append({"name": name, "text": text, "items": items, "v": [sig(t) for t in tot]})
        out.append(meals)
        if diet is not None:
            kcal = sum(m["v"][0] for m in meals)
            prot = sum(m["v"][1] for m in meals)
            na = sum(m["v"][7] for m in meals)
            ppct = prot * 4 / kcal * 100 if kcal else 0
            if not (1800 <= kcal <= 2200):
                raise SystemExit(f"{diet} Day {di + 1}: kcal={kcal:.0f} outside 1800..2200")
            if ppct < PROTEIN_FLOOR[diet]:
                raise SystemExit(f"{diet} Day {di + 1}: protein={ppct:.1f}% < {PROTEIN_FLOOR[diet]}%")
            if na > 2000:
                raise SystemExit(f"{diet} Day {di + 1}: sodium={na:.0f} mg > 2000")
            day_protein.append(prot * 2000 / kcal)
    if diet is not None and day_protein:
        avg = sum(day_protein) / len(day_protein)
        if avg < AVG_PROTEIN_G[diet]:
            raise SystemExit(f"{diet}: protein averages {avg:.1f} g at 2000 kcal, under {AVG_PROTEIN_G[diet]} g")
    return out


def main():
    src, dest = sys.argv[1:3]
    db = json.load(open(src, encoding="utf-8"))
    by_name = {}
    for f in db["f"]:
        by_name.setdefault(f[1], f)
    # For Indian plans, prefer INDB ("i") and IFCT ("n") over USDA ("f"/"s") when names overlap (e.g. Idli, Chicken curry).
    by_name_in = {}
    for f in db["f"]:
        if f[2] in ("i", "n"):
            by_name_in.setdefault(f[1], f)
    for f in db["f"]:
        if f[2] in ("f", "s"):
            by_name_in.setdefault(f[1], f)

    n = len(db["n"])
    add_weeks()
    legacy = build_days(PLAN, by_name, n)
    food_meta = {}
    plans = {diet: build_days(p, by_name_in, n, diet=diet, food_meta=food_meta) for diet, p in INDIAN_PLANS.items()}
    import plan_weeks as W

    # "days" (the Adelaide week) and "prep" (Sunday lists) are left out since 27 December 2026: no screen shows them.
    json.dump({"n": db["n"], "plans": plans, "foods": food_meta}, open(dest, "w", encoding="utf-8"), separators=(",", ":"))

    print("=== Legacy AUD plan ===")
    for i, day in enumerate(legacy):
        print(f"  Day {i + 1}: {round(sum(m['v'][0] for m in day)):4d} kcal, {round(sum(m['v'][1] for m in day)):3d} g P")
    for diet, days in plans.items():
        print(f"=== Indian {diet} plan ===")
        for i, day in enumerate(days):
            k = sum(m["v"][0] for m in day)
            p = sum(m["v"][1] for m in day)
            c = sum(m["v"][2] for m in day)
            fat = sum(m["v"][3] for m in day)
            fib = sum(m["v"][6] for m in day)
            na = sum(m["v"][7] for m in day)
            print(f"  Day {i + 1}: {round(k):4d} kcal | {round(p):3d}g P ({p*4/k*100:4.1f}%) | {round(c):3d}g C | {round(fat):2d}g F | {round(fib):2d}g Fb | {round(na):4d}mg Na")
    print(f"Embedded {len(food_meta)} Indian plan food entries in {dest}")


if __name__ == "__main__":
    main()

