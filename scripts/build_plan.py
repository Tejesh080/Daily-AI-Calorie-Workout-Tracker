#!/usr/bin/env python3
"""Build src/data/plan.json from public/foods.json.

Produces:
- days: legacy Adelaide 7-day starter plan (kept unchanged for AUD saves)
- plans: four Indian plans (veg, egg, nonveg, jain), 28 days each (4 weeks of 7 days, Monday first),
  ~2000 kcal/day base, >= 25% of calories from protein, built from INDB dishes (source "i") and USDA foods.
  Week 1 is written below; weeks 2 to 4 are in plan_weeks.py.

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


INDIAN_PLANS = {
    "veg": [
        # Mon (~2000 kcal, no whey)
        [
            meal("Besan chilla and hung curd", [(BESAN_CHILLA, 140, "besan chilla"), (HUNG_CURD, 180, "hung curd"), (APPLE, 140, "apple"), (ALMOND, 10, "almonds")]),
            meal("Palak paneer, dal and roti", [(PALAK_PANEER, 160, "palak paneer"), (PANEER, 40, "paneer"), (LENTIL_NS, 150, "plain dal"), (ROTI, 72, "roti"), (CUCUMBER, 100, "cucumber")]),
            meal("Spiced soya chaat and fruit", [(SOYA_DRY, 50, "dry soya chunks"), (CUCUMBER_CURD, 130, "cucumber curd salad"), (GUAVA, 100, "guava")]),
            meal("Rajma, rice and tofu bhurji", [(RAJMA, 130, "rajma"), (I_RICE, 120, "boiled rice"), (TOFU, 170, "firm tofu"), (CUCUMBER_RAITA, 100, "cucumber raita")]),
        ],
        # Tue (~2000 kcal, whey #1)
        [
            meal("Paneer chilla and toned milk", [(PANEER_CHILLA, 100, "paneer chilla"), (HUNG_CURD, 140, "hung curd"), (TONED_MILK, 200, "toned milk"), (BANANA, 100, "banana")]),
            meal("Chole, roti and hung curd", [(CHOLE, 110, "chole"), (ROTI, 72, "roti"), (HUNG_CURD, 160, "hung curd"), (TOFU, 120, "firm tofu"), (CABBAGE_MATAR, 100, "cabbage matar")]),
            meal("Whey lassi and papaya", [(WHEY, 30, "whey protein"), (TONED_MILK, 200, "toned milk"), (PAPAYA, 140, "papaya")]),
            meal("Soya matar, masoor dal and rice", [(SOYA_MATAR, 110, "soya matar"), (SOYA_DRY, 50, "dry soya chunks"), (MASOOR_DAL, 150, "masoor dal"), (I_RICE, 100, "boiled rice")]),
        ],
        # Wed (~2000 kcal, no whey)
        [
            meal("Sprouted moong poha and hung curd", [(SPROUT_POHA, 90, "sprouted moong poha"), (HUNG_CURD, 180, "hung curd"), (BOILED_SOYA, 90, "boiled soybeans"), (POMEGRANATE, 80, "pomegranate")]),
            meal("Matar paneer, arhar dal and roti", [(MATAR_PANEER, 120, "matar paneer"), (PANEER, 40, "paneer"), (ARHAR_PALAK, 150, "arhar dal with palak"), (LENTIL_NS, 100, "plain dal"), (ROTI, 72, "roti"), (TOMATO, 100, "tomato")]),
            meal("Roasted soya and salted lassi", [(ROASTED_SOYA, 40, "roasted soya"), (APPLE, 140, "apple"), (SALTED_LASSI, 250, "salted lassi")]),
            meal("Veg khichdi, soya bhurji and raita", [(VEG_KHICHDI, 140, "vegetable khichdi"), (SOYA_DRY, 60, "dry soya chunks"), (PANEER_TIKKA, 90, "paneer tikka"), (PALAK_RAITA, 100, "palak raita")]),
        ],
        # Thu (~2000 kcal, no whey)
        [
            meal("Pesarattu and hung curd", [(PESARATTU, 90, "pesarattu"), (HUNG_CURD, 170, "hung curd"), (BOILED_SOYA, 80, "boiled soybeans"), (BANANA, 100, "banana")]),
            meal("Soyabean curry, rice and bhindi", [(SOYABEAN_CURRY, 100, "soyabean curry"), (SOYA_DRY, 50, "dry soya chunks"), (I_RICE, 100, "boiled rice"), (BHINDI_SABZI, 70, "bhindi sabzi"), (CUCUMBER_RAITA, 90, "cucumber raita")]),
            meal("Dhokla, boiled soya and orange", [(DHOKLA, 40, "dhokla piece"), (BOILED_SOYA, 90, "boiled soybeans"), (ORANGE, 130, "orange")]),
            meal("Chana dal, tofu sabzi and roti", [(CHANA_DAL, 120, "chana dal"), (TOFU, 160, "firm tofu"), (ROTI, 72, "roti"), (TOMATO_ONION_RAITA, 90, "tomato onion raita")]),
        ],
        # Fri (~2000 kcal, whey #2; boosted protein so >=25% at all targets)
        [
            meal("Moong dal chilla and hung curd", [(MOONG_CHILLA, 100, "moong dal chilla"), (HUNG_CURD, 180, "hung curd"), (GUAVA, 100, "guava")]),
            meal("Kadhai paneer, mixed dal and roti", [(KADHAI_PANEER, 110, "kadhai paneer"), (PANEER, 40, "paneer"), (MIXED_DAL, 140, "mixed dal"), (LENTIL_NS, 110, "plain dal"), (ROTI, 72, "roti"), (CUCUMBER, 100, "cucumber")]),
            meal("Whey milk shake and banana", [(WHEY, 30, "whey protein"), (TONED_MILK, 200, "toned milk"), (BANANA, 100, "banana")]),
            meal("Soya seekh kebab, sambar and rice", [(SOYA_KEBAB, 114, "soya seekh kebab"), (SOYA_DRY, 60, "dry soya chunks"), (SAMBAR, 140, "sambar"), (I_RICE, 100, "boiled rice")]),
        ],
        # Sat (~2000 kcal, no whey)
        [
            meal("Idli, sambar and hung curd", [(IDLI, 120, "idli"), (SAMBAR, 140, "sambar"), (HUNG_CURD, 190, "hung curd"), (BOILED_SOYA, 90, "boiled soybeans")]),
            meal("Panchmel dal, tofu and roti", [(PANCHMEL_DAL, 130, "panchmel dal"), (TOFU, 170, "firm tofu"), (BAINGAN_BHARTA, 110, "baingan bharta"), (ROTI, 72, "roti")]),
            meal("Sprouted moong salad and roasted soya", [(SPROUT_SALAD, 130, "sprouted moong salad"), (ROASTED_SOYA, 40, "roasted soya"), (PAPAYA, 120, "papaya")]),
            meal("Peas pulao, soya bhurji and paneer", [(PEAS_PULAO, 140, "matar pulao"), (SOYA_DRY, 50, "dry soya chunks"), (PANEER, 40, "paneer"), (LAUKI_RAITA, 100, "lauki raita")]),
        ],
        # Sun (~2000 kcal, no whey; lower sodium & higher protein so >=25% at 1200 kcal)
        [
            meal("Rava upma, hung curd and milk", [(RAVA_UPMA, 90, "rava upma"), (HUNG_CURD, 180, "hung curd"), (TONED_MILK, 180, "toned milk"), (APPLE, 140, "apple")]),
            meal("Dal makhani, soya roti and tofu", [(DAL_MAKHANI, 160, "dal makhani"), (SOYA_ROTI, 50, "soya roti"), (TOFU, 180, "firm tofu"), (GOBHI_MATAR, 100, "gobhi matar bhujia")]),
            meal("Roasted soya, banana and salted lassi", [(ROASTED_SOYA, 40, "roasted soya"), (BANANA, 100, "banana"), (SALTED_LASSI, 250, "salted lassi")]),
            meal("Palak paneer, soya chunks and rice", [(PALAK_PANEER, 140, "palak paneer"), (PANEER, 40, "paneer"), (SOYA_DRY, 60, "dry soya chunks"), (I_RICE, 110, "boiled rice"), (CUCUMBER, 100, "cucumber")]),
        ],
    ],
    "egg": [
        # Mon (~2000 kcal, no whey; low sodium & >=28% protein)
        [
            meal("Boiled eggs, egg whites and roti", [(EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 132, "egg white"), (ROTI, 72, "roti"), (BANANA, 100, "banana")]),
            meal("Veg paneer stew, tofu and rice", [(VEG_PANEER_STEW, 140, "veg paneer stew"), (TOFU, 140, "firm tofu"), (I_RICE, 140, "boiled rice"), (CUCUMBER, 100, "cucumber")]),
            meal("Boiled eggs, roasted soya and apple", [(EGG_BOILED, 100, "boiled egg"), (ROASTED_SOYA, 30, "roasted soya"), (APPLE, 140, "apple")]),
            meal("Soya bhurji, chana dal and roti", [(SOYA_DRY, 60, "dry soya chunks"), (CHANA_DAL, 150, "chana dal"), (ROTI, 72, "roti"), (HUNG_CURD, 140, "hung curd"), (TOMATO, 100, "tomato")]),
        ],
        # Tue (~2000 kcal, no whey)
        [
            meal("Corn omelette, oats and milk", [(CORN_OMELETTE, 100, "corn omelette"), (EGG_WHITE, 99, "egg white"), (OATS, 40, "dry oats"), (TONED_MILK, 180, "toned milk")]),
            meal("Rajma chawal and boiled eggs", [(RAJMA_NS, 140, "plain rajma"), (LENTIL_NS, 120, "plain dal"), (I_RICE, 130, "boiled rice"), (EGG_BOILED, 100, "boiled egg"), (CUCUMBER, 100, "cucumber")]),
            meal("Hung curd and roasted soya", [(HUNG_CURD, 170, "hung curd"), (ROASTED_SOYA, 50, "roasted soya"), (GUAVA, 100, "guava")]),
            meal("Egg curry, roti and tofu", [(EGG_CURRY, 150, "egg curry"), (TOFU, 170, "firm tofu"), (ROTI, 72, "roti"), (SPINACH_CK, 100, "cooked spinach")]),
        ],
        # Wed (~2000 kcal, whey #1)
        [
            meal("Besan chilla, eggs and hung curd", [(BESAN_CHILLA, 140, "besan chilla"), (EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 99, "egg white"), (HUNG_CURD, 150, "hung curd")]),
            meal("Boiled chickpeas, soya chunks and roti", [(CHICKPEA_NS, 130, "boiled chickpeas"), (SOYA_DRY, 50, "dry soya chunks"), (ROTI, 72, "roti"), (PALAK_RAITA, 100, "palak raita"), (CUCUMBER, 100, "cucumber")]),
            meal("Whey milk shake and banana", [(WHEY, 30, "whey protein"), (TONED_MILK, 200, "toned milk"), (BANANA, 100, "banana"), (ALMOND, 10, "almonds")]),
            meal("Quinoa khichdi, paneer tikka and boiled eggs", [(QUINOA_KHICHDI, 170, "quinoa khichdi"), (PANEER_TIKKA, 120, "paneer tikka"), (EGG_BOILED, 100, "boiled egg"), (TOFU, 110, "firm tofu"), (TOMATO, 100, "tomato")]),
        ],
        # Thu (~2000 kcal, no whey)
        [
            meal("Anda bhujia, idli and dalma", [(ANDA_BHUJIA, 100, "anda bhujia"), (EGG_WHITE, 99, "egg white"), (IDLI, 120, "idli"), (DALMA, 130, "dalma")]),
            meal("Arhar dal, rice and boiled eggs", [(ARHAR_PALAK, 150, "arhar dal with palak"), (LENTIL_NS, 120, "plain dal"), (I_RICE, 120, "boiled rice"), (EGG_BOILED, 100, "boiled egg"), (PANEER, 40, "paneer"), (CUCUMBER, 100, "cucumber")]),
            meal("Hung curd, roasted soya and orange", [(HUNG_CURD, 160, "hung curd"), (ROASTED_SOYA, 40, "roasted soya"), (ORANGE, 130, "orange")]),
            meal("Egg curry, soya roti and tofu", [(EGG_CURRY, 150, "egg curry"), (TOFU, 170, "firm tofu"), (SOYA_ROTI, 50, "soya roti"), (BHINDI_SABZI, 80, "bhindi sabzi")]),
        ],
        # Fri (~2000 kcal, no whey)
        [
            meal("Baked eggs, roti and papaya", [(BAKED_EGGS, 140, "baked eggs in tomato sauce"), (EGG_WHITE, 99, "egg white"), (ROTI, 72, "roti"), (PAPAYA, 140, "papaya")]),
            meal("Matar paneer, dhansak and rice", [(MATAR_PANEER, 120, "matar paneer"), (PANEER, 40, "paneer"), (DHANSAK, 150, "veg dhansak dal"), (LENTIL_NS, 110, "plain dal"), (I_RICE, 120, "boiled rice"), (CUCUMBER, 100, "cucumber")]),
            meal("Boiled eggs and sprouted moong salad", [(EGG_BOILED, 100, "boiled egg"), (SPROUT_SALAD, 130, "sprouted moong salad"), (ROASTED_SOYA, 40, "roasted soya")]),
            meal("Tofu bhurji, chana dal and roti", [(TOFU, 170, "firm tofu"), (CHANA_DAL, 150, "chana dal"), (ROTI, 72, "roti"), (HUNG_CURD, 140, "hung curd")]),
        ],
        # Sat (~2000 kcal, whey #2)
        [
            meal("Palak egg bhurji, rava upma and milk", [(PALAK_EGG_BHURJI, 100, "palak mushroom egg bhurji"), (EGG_WHITE, 99, "egg white"), (RAVA_UPMA, 80, "rava upma"), (TONED_MILK, 180, "toned milk")]),
            meal("Egg curry, matar pulao and tofu", [(EGG_CURRY, 140, "egg curry"), (PEAS_PULAO, 140, "matar pulao"), (TOFU, 160, "firm tofu"), (HUNG_CURD, 110, "hung curd")]),
            meal("Hung curd whey bowl", [(HUNG_CURD, 150, "hung curd"), (WHEY, 20, "whey protein"), (BANANA, 100, "banana"), (ALMOND, 10, "almonds")]),
            meal("Soya matar, dalma and plain dosa", [(SOYA_MATAR, 130, "soya matar"), (SOYA_DRY, 50, "dry soya chunks"), (DALMA, 150, "dalma"), (PLAIN_DOSA, 80, "plain dosa")]),
        ],
        # Sun (~2000 kcal, no whey)
        [
            meal("Boiled eggs and poshtik chilla", [(EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 132, "egg white"), (POSHTIK_CHILLA, 72, "poshtik chilla"), (APPLE, 140, "apple")]),
            meal("Dal makhani, roti and boiled eggs", [(DAL_MAKHANI, 150, "dal makhani"), (ROTI, 72, "roti"), (EGG_BOILED, 100, "boiled egg"), (BAINGAN_BHARTA, 100, "baingan bharta"), (HUNG_CURD, 150, "hung curd")]),
            meal("Toned milk, roasted soya and guava", [(TONED_MILK, 160, "toned milk"), (ROASTED_SOYA, 40, "roasted soya"), (GUAVA, 100, "guava")]),
            meal("Veg paneer stew, soya chunks and rice", [(VEG_PANEER_STEW, 120, "veg paneer stew"), (SOYA_DRY, 60, "dry soya chunks"), (I_RICE, 110, "boiled rice"), (EGG_BOILED, 100, "boiled egg"), (CUCUMBER, 100, "cucumber")]),
        ],
    ],
    "nonveg": [
        # Mon (~2000 kcal, no whey; every day <=1500 mg base Na so <=2000 mg even at 2600 kcal)
        [
            meal("Boiled eggs, rava upma and banana", [(EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 99, "egg white"), (RAVA_UPMA, 90, "rava upma"), (BANANA, 100, "banana")]),
            meal("Chicken curry and rice", [(CHICKEN_CURRY, 180, "chicken curry"), (ROAST_CHICK, 100, "roasted chicken breast"), (I_RICE, 160, "boiled rice"), (HUNG_CURD, 120, "hung curd"), (CUCUMBER, 100, "cucumber")]),
            meal("Hung curd, apple and almonds", [(HUNG_CURD, 180, "hung curd"), (APPLE, 140, "apple"), (ALMOND, 10, "almonds")]),
            meal("Roast chicken, chana dal and roti", [(ROAST_CHICKEN_IN, 150, "roast chicken"), (CHANA_DAL, 160, "chana dal"), (ROTI, 72, "roti"), (GOBHI_MATAR, 110, "gobhi matar bhujia")]),
        ],
        # Tue (~2000 kcal, no whey)
        [
            meal("Besan chilla, boiled eggs and milk", [(BESAN_CHILLA, 140, "besan chilla"), (EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 99, "egg white"), (TONED_MILK, 200, "toned milk")]),
            meal("Coconut fish curry, grilled fish and rice", [(FISH_COCONUT, 180, "fish in coconut milk"), (TILAPIA, 110, "grilled fish"), (I_RICE, 170, "boiled rice"), (HUNG_CURD, 120, "hung curd")]),
            meal("Boiled eggs, cucumber and guava", [(EGG_BOILED, 100, "boiled egg"), (CUCUMBER, 120, "cucumber"), (GUAVA, 100, "guava"), (ALMOND, 10, "almonds")]),
            meal("Tomato chicken, dal makhani and roti", [(TOMATO_CHICKEN, 180, "tomato chicken"), (ROAST_CHICK, 90, "roasted chicken breast"), (DAL_MAKHANI, 170, "dal makhani"), (ROTI, 72, "roti"), (CUCUMBER, 100, "cucumber")]),
        ],
        # Wed (~2000 kcal, no whey)
        [
            meal("Corn omelette, idli and dalma", [(CORN_OMELETTE, 100, "corn omelette"), (EGG_WHITE, 99, "egg white"), (IDLI, 120, "idli"), (DALMA, 150, "dalma")]),
            meal("Afghani chicken, arhar dal and rice", [(AFGHANI_CHICKEN, 160, "afghani chicken"), (ARHAR_PALAK, 160, "arhar dal with palak"), (I_RICE, 160, "boiled rice"), (HUNG_CURD, 110, "hung curd"), (CUCUMBER, 100, "cucumber")]),
            meal("Hung curd, banana and peanuts", [(HUNG_CURD, 180, "hung curd"), (BANANA, 100, "banana"), (PEANUTS, 10, "roasted peanuts")]),
            meal("Grilled fish, panchmel dal and roti", [(TILAPIA, 170, "grilled fish"), (PANCHMEL_DAL, 160, "panchmel dal"), (ROTI, 72, "roti"), (BHINDI_SABZI, 90, "bhindi sabzi")]),
        ],
        # Thu (~2000 kcal, no whey)
        [
            meal("Boiled eggs, rava upma and toned milk", [(EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 99, "egg white"), (RAVA_UPMA, 100, "rava upma"), (TONED_MILK, 200, "toned milk")]),
            meal("Lemon chicken, rice and veg paneer stew", [(LEMON_CHICKEN, 160, "lemon chicken"), (I_RICE, 150, "boiled rice"), (VEG_PANEER_STEW, 130, "veg paneer stew"), (CUCUMBER, 100, "cucumber")]),
            meal("Boiled eggs, roasted soya and orange", [(EGG_BOILED, 100, "boiled egg"), (ROASTED_SOYA, 30, "roasted soya"), (ORANGE, 130, "orange")]),
            meal("Chicken curry, chana dal and roti", [(CHICKEN_CURRY, 170, "chicken curry"), (ROAST_CHICK, 70, "roasted chicken breast"), (CHANA_DAL, 150, "chana dal"), (ROTI, 72, "roti"), (BATHUA_RAITA, 100, "bathua raita")]),
        ],
        # Fri (~2000 kcal, no whey)
        [
            meal("Boiled eggs, poshtik chilla and papaya", [(EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 99, "egg white"), (POSHTIK_CHILLA, 72, "poshtik chilla"), (PAPAYA, 140, "papaya")]),
            meal("Tandoori fish, rajma and rice", [(TANDOORI_FISH, 190, "tandoori fish"), (RAJMA_NS, 130, "plain rajma"), (LENTIL_NS, 120, "plain dal"), (I_RICE, 140, "boiled rice"), (CUCUMBER, 100, "cucumber")]),
            meal("Hung curd, pomegranate and almonds", [(HUNG_CURD, 170, "hung curd"), (POMEGRANATE, 90, "pomegranate"), (ALMOND, 10, "almonds")]),
            meal("Roasted chicken, dhansak dal and dosa", [(ROAST_CHICK, 160, "roasted chicken breast"), (DHANSAK, 160, "veg dhansak dal"), (PLAIN_DOSA, 160, "plain dosa"), (TOMATO, 100, "tomato")]),
        ],
        # Sat (~2000 kcal, whey #1)
        [
            meal("Boiled eggs, pesarattu and apple", [(EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 99, "egg white"), (PESARATTU, 90, "pesarattu"), (APPLE, 140, "apple")]),
            meal("Tomato chicken and matar pulao", [(TOMATO_CHICKEN, 180, "tomato chicken"), (ROAST_CHICK, 90, "roasted chicken breast"), (PEAS_PULAO, 150, "matar pulao"), (HUNG_CURD, 110, "hung curd")]),
            meal("Toned milk, banana and whey", [(TONED_MILK, 180, "toned milk"), (WHEY, 20, "whey protein"), (BANANA, 100, "banana")]),
            meal("Hariyali fish tikka, dalma and roti", [(HARIYALI_FISH, 160, "hariyali fish tikka"), (DALMA, 150, "dalma"), (BAINGAN_BHARTA, 110, "baingan bharta"), (ROTI, 72, "roti")]),
        ],
        # Sun (~2000 kcal, no whey)
        [
            meal("Boiled eggs, oats and toned milk", [(EGG_BOILED, 100, "boiled egg"), (EGG_WHITE, 99, "egg white"), (OATS, 50, "dry oats"), (TONED_MILK, 200, "toned milk"), (BANANA, 100, "banana")]),
            meal("Chicken curry, roasted chicken and rice", [(CHICKEN_CURRY, 180, "chicken curry"), (ROAST_CHICK, 90, "roasted chicken breast"), (I_RICE, 150, "boiled rice"), (PALAK_RAITA, 110, "palak raita")]),
            meal("Boiled eggs, guava and salted lassi", [(EGG_BOILED, 100, "boiled egg"), (GUAVA, 100, "guava"), (ALMOND, 10, "almonds"), (SALTED_LASSI, 250, "salted lassi")]),
            meal("Handi chicken, dal makhani and roti", [(HANDI_CHICKEN, 170, "handi chicken"), (DAL_MAKHANI, 160, "dal makhani"), (ROTI, 72, "roti"), (CUCUMBER, 100, "cucumber")]),
        ],
    ],
    "jain": [
        # Mon (~2000 kcal, whey #1; all INDB dishes tagged vj; zero brinjal/onion/garlic/roots)
        [
            meal("Poha with curd and boiled soya", [(POHA_CURD, 120, "poha with curd"), (BOILED_SOYA, 110, "boiled soybeans"), (BANANA, 100, "banana")]),
            meal("Moong dal, bharwa bhindi, roti and paneer", [(DHULI_MOONG, 170, "dhuli moong dal"), (LENTIL_NS, 140, "plain dal"), (BHARWA_BHINDI, 80, "bharwa bhindi"), (ROTI, 72, "roti"), (PANEER, 40, "paneer"), (CUCUMBER_RAITA, 100, "cucumber raita")]),
            meal("Protein hung curd and apple", [(HUNG_CURD, 150, "hung curd"), (WHEY, 30, "whey protein"), (APPLE, 140, "apple"), (ALMOND, 10, "almonds")]),
            meal("Poshtik khichdi and soya bhurji", [(POSHTIK_KHICHDI, 190, "poshtik khichdi"), (SOYA_DRY, 50, "dry soya chunks"), (PALAK_RAITA, 120, "palak raita"), (CUCUMBER, 100, "cucumber")]),
        ],
        # Tue (~2000 kcal, no whey)
        [
            meal("Plain dosa, hung curd and milk", [(PLAIN_DOSA, 160, "plain dosa"), (HUNG_CURD, 150, "hung curd"), (TONED_MILK, 160, "toned milk"), (GUAVA, 100, "guava")]),
            meal("Soya roti, moong dal and tofu", [(SOYA_ROTI, 50, "soya roti"), (DHULI_MOONG, 160, "dhuli moong dal"), (TOFU, 170, "firm tofu"), (LAUKI_RAITA, 100, "lauki raita"), (TOMATO, 100, "tomato")]),
            meal("Khakhra, roasted soya and lassi", [(KHAKHRA, 30, "khakhra"), (ROASTED_SOYA, 40, "roasted soya"), (SALTED_LASSI, 250, "salted lassi"), (PAPAYA, 100, "papaya")]),
            meal("Dal chawal, soya chunks and paneer", [(I_RICE, 100, "boiled rice"), (LENTIL_NS, 130, "plain dal"), (SOYA_DRY, 50, "dry soya chunks"), (PANEER, 40, "paneer"), (CUCUMBER_CURD, 100, "cucumber curd salad")]),
        ],
        # Wed (~2000 kcal, no whey)
        [
            meal("Idli, sprouted moong raita and boiled soya", [(IDLI, 120, "idli"), (MOONG_RAITA, 130, "sprouted moong raita"), (BOILED_SOYA, 110, "boiled soybeans"), (TONED_MILK, 180, "toned milk")]),
            meal("Dal dhokli, soya chunks and cucumber raita", [(DAL_DHOKLI, 200, "dal dhokli"), (SOYA_DRY, 50, "dry soya chunks"), (PANEER, 40, "paneer"), (CUCUMBER_RAITA, 110, "cucumber raita")]),
            meal("Poha chana and hung curd", [(POHA_CHANA, 30, "poha and roasted chana"), (HUNG_CURD, 160, "hung curd"), (ORANGE, 130, "orange")]),
            meal("Roti, bharwa bhindi, chana and tofu", [(ROTI, 72, "roti"), (BHARWA_BHINDI, 80, "bharwa bhindi"), (CHICKPEA_NS, 90, "boiled chickpeas"), (TOFU, 170, "firm tofu"), (MINT_RAITA, 100, "mint raita")]),
        ],
        # Thu (~2000 kcal, whey #2)
        [
            meal("Besan bathua chilla and hung curd", [(BESAN_BATHUA, 120, "besan bathua chilla"), (HUNG_CURD, 170, "hung curd"), (APPLE, 140, "apple")]),
            meal("Palak khichdi, soya chunks and raita", [(PALAK_KHICHDI, 150, "palak khichdi"), (SOYA_DRY, 60, "dry soya chunks"), (PANEER, 40, "paneer"), (BATHUA_RAITA, 120, "bathua raita")]),
            meal("Whey banana milk and roasted soya", [(WHEY, 20, "whey protein"), (TONED_MILK, 170, "toned milk"), (BANANA, 100, "banana"), (ROASTED_SOYA, 30, "roasted soya")]),
            meal("Soya roti, moong dal, broccoli and tofu", [(SOYA_ROTI, 50, "soya roti"), (DHULI_MOONG, 150, "dhuli moong dal"), (BROCCOLI_DELIGHT, 110, "broccoli sabzi"), (TOFU, 150, "firm tofu")]),
        ],
        # Fri (~2000 kcal, no whey)
        [
            meal("Rava idli, hung curd and boiled soya", [(RAVA_IDLI, 90, "rava idli"), (HUNG_CURD, 180, "hung curd"), (BOILED_SOYA, 100, "boiled soybeans"), (POMEGRANATE, 80, "pomegranate")]),
            meal("Lemon rice, soya dal and cucumber raita", [(LEMON_RICE, 110, "lemon rice"), (SOYA_DRY, 50, "dry soya chunks"), (LENTIL_NS, 130, "plain dal"), (CUCUMBER_RAITA, 110, "cucumber raita")]),
            meal("Khaman dhokla, roasted soya and guava", [(KHAMAN, 110, "khaman dhokla"), (ROASTED_SOYA, 40, "roasted soya"), (GUAVA, 100, "guava")]),
            meal("Dalia khichdi, tofu and pumpkin raita", [(DALIA_KHICHDI, 120, "dalia khichdi"), (TOFU, 160, "firm tofu"), (PUMPKIN_RAITA, 110, "pumpkin raita"), (SPINACH_CK, 100, "cooked spinach")]),
        ],
        # Sat (~2000 kcal, no whey; boosted protein so >=25% at every target)
        [
            meal("Jowar dosa, hung curd and milk", [(JOWAR_DOSA, 90, "jowar dosa"), (HUNG_CURD, 160, "hung curd"), (TONED_MILK, 150, "toned milk"), (BANANA, 100, "banana")]),
            meal("Tamarind rice, moong dal, tofu and raita", [(TAMARIND_RICE, 40, "tamarind rice"), (DHULI_MOONG, 160, "dhuli moong dal"), (TOFU, 180, "firm tofu"), (MOONG_RAITA, 120, "sprouted moong raita")]),
            meal("Sprouts upma and roasted soya", [(SPROUTS_UPMA, 40, "sprouts upma"), (ROASTED_SOYA, 40, "roasted soya"), (PAPAYA, 100, "papaya")]),
            meal("Roti, soya chunks, chana and palak raita", [(ROTI, 72, "roti"), (SOYA_DRY, 60, "dry soya chunks"), (CHICKPEA_NS, 90, "boiled chickpeas"), (PALAK_RAITA, 110, "palak raita"), (OKRA_CK, 100, "cooked bhindi")]),
        ],
        # Sun (~2000 kcal, no whey)
        [
            meal("Methi thepla, hung curd and boiled soya", [(METHI_THEPLA, 72, "methi thepla"), (HUNG_CURD, 140, "hung curd"), (BOILED_SOYA, 70, "boiled soybeans"), (APPLE, 140, "apple")]),
            meal("Dal chawal, bharwa bhindi and tofu", [(I_RICE, 100, "boiled rice"), (LENTIL_NS, 130, "plain dal"), (BHARWA_BHINDI, 70, "bharwa bhindi"), (TOFU, 150, "firm tofu"), (POMEGRANATE_RAITA, 100, "pomegranate raita")]),
            meal("Oatmeal porridge, roasted soya and milk", [(OAT_PORRIDGE, 80, "oatmeal porridge"), (ROASTED_SOYA, 30, "roasted soya"), (TONED_MILK, 150, "toned milk")]),
            meal("Soya roti, moong dal, soya chunks and paneer", [(SOYA_ROTI, 50, "soya roti"), (DHULI_MOONG, 160, "dhuli moong dal"), (SOYA_DRY, 50, "dry soya chunks"), (PANEER, 40, "paneer"), (CUCUMBER_CURD, 110, "cucumber curd salad")]),
        ],
    ],
}

NONVEG_RE = re.compile(r"\b(chicken|mutton|lamb|beef|pork|ham|bacon|fish|tuna|salmon|tilapia|catfish|basa|prawn|shrimp|turkey|meat|seafood)\b", re.I)
EGG_RE = re.compile(r"\b(egg|eggs|omelet|omelette|anda|ande|mayonnaise)\b", re.I)
NOT_JAIN_RE = re.compile(r"\b(onion|garlic|potato|potatoes|carrot|carrots|radish|beetroot|ginger|yam|colocasia|turnip|shallot|mushroom|honey|brinjal|baingan|eggplant|vangi)\b", re.I)


def add_weeks():
    """Append weeks 2 to 4 from plan_weeks.py to every Indian plan, and register their serving rules."""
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
        if len(INDIAN_PLANS[diet]) != 7:
            raise SystemExit(f"{diet}: week 1 should be 7 days")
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
    whey_uses = 0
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
                    if ing == WHEY:
                        whey_uses += 1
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
            if ppct < 25:
                raise SystemExit(f"{diet} Day {di + 1}: protein={ppct:.1f}% < 25%")
            if na > 2000:
                raise SystemExit(f"{diet} Day {di + 1}: sodium={na:.0f} mg > 2000")
    if diet is not None and whey_uses > 2:
        raise SystemExit(f"{diet}: whey used {whey_uses} times (> 2)")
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
    json.dump({"n": db["n"], "days": legacy, "plans": plans, "foods": food_meta}, open(dest, "w", encoding="utf-8"), separators=(",", ":"))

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

