#!/usr/bin/env python3
"""Choose the four 28-day Indian meal plans and write scripts/plan_solved.json.

The plans are not written by hand. For every diet (veg, egg, nonveg, jain) this builds many one-plate lunches and dinners
(one main, one carb, at most one vegetable side and a salad), breakfasts and snacks from the food table K in plan_weeks.py,
then picks 28 days one after another by random search with a fixed seed, so a run always gives the same plan.

Protein comes first. Every week gets a booster schedule (BOOST_CAPS): which days have a scoop of whey in the snack, hung curd,
soya, tofu or paneer. A day is built around its boosters, so no day is left without them, and the day is kept only when it has
the protein for its diet at 2000 kcal (MIN_G, and AVG_G on average, as the owner set them).

A day is accepted only when it keeps every rule of the plan:
- about 2000 kcal, the diet's protein (MIN_G a day, AVG_G on average) and at most 2000 mg sodium
- whey: one scoop (30 g) as a snack on up to 5 days a week, every week; hung curd (Greek-style) 200 g at most, once a day, on
  up to 5 days; soya (one item a day, 50 g dry chunks at most) on up to 4 days; tofu in up to 3 meals a week, as the main dish;
  paneer in one meal a day on up to 6 days, 80 to 120 g when plain; eggs in up to 2 meals a day; chicken or fish mains 150 g or more
- no side vegetable or vegetable dish in more than 8 of the 56 lunches and dinners, no base vegetable (peas, cauliflower, spinach
  and so on, read from the food names, BASES) in more than 10, and none at both meals of a day
- plain dal at most once a day, 10 times in 28 days and 250 g a meal; toned milk once a day; curd once a day; one main protein
  group per meal
- no main dish more than 3 times in 28 days, no meal name twice
- Jain: no onion, garlic, potato or other roots, no cauliflower or cabbage (the table K only holds Jain-safe dishes for it)
- no dish from outside India (au gratin, deviled eggs and the like)

It also writes each week's Sunday prep list, worked out from the week's meals. Standard library only.

Usage: python3 scripts/solve_plan.py public/foods.json scripts/plan_solved.json [veg egg nonveg jain]
"""
import json
import random
import re
import sys
from collections import Counter, defaultdict

import build_plan as B
import plan_weeks as W

K = W.K
TARGET = 2000
# Grams of protein a day must have at the 2000 kcal base: MIN_G on every day, AVG_G on average, and AIM_G is what the
# amounts are nudged towards. tests/plans.test.ts holds the same MIN_G and AVG_G.
VERBOSE = "--verbose" in sys.argv
MIN_G = {"veg": 115.0, "egg": 120.0, "nonveg": 130.0, "jain": 115.0}
AVG_G = {"veg": 125.0, "egg": 130.0, "nonveg": 140.0, "jain": 125.0}
AIM_G = {"veg": 138.0, "egg": 142.0, "nonveg": 152.0, "jain": 138.0}
MARGIN = 1.0  # grams over MIN_G a day must have, so rounding cannot take it under
# Boosters a week can have, by diet: days with whey in the snack, hung curd, soya, meals with tofu, days with paneer.
BOOST_CAPS = {
    "veg": dict(whey=5, hung=5, soya=4, tofu=3, paneer=6),
    "jain": dict(whey=5, hung=5, soya=4, tofu=3, paneer=6),
    "egg": dict(whey=5, hung=5, soya=3, tofu=2, paneer=4),
    "nonveg": dict(whey=5, hung=4, soya=0, tofu=0, paneer=2),
}
CURD_RE = re.compile(r"yogurt|raita|curd|dahi|lassi|buttermilk", re.I)
PANEER_RE = re.compile(r"paneer", re.I)
SOYA_RE = re.compile(r"soy|textured vegetable|nutrinugget", re.I)
TOFU_RE = re.compile(r"^tofu", re.I)
WHEY_RE = re.compile(r"whey", re.I)
CHICKEN_RE = re.compile(r"chicken|mutton|keema", re.I)
FISH_RE = re.compile(r"\bfish\b|tilapia|catfish|prawn|tuna", re.I)
EGG_RE = B.EGG_RE
HUNG_PREFIX = "Yogurt, Greek"
MILK = "Milk, whole"
PLAIN_DAL_RE = re.compile(r"^(Lentils, mature seeds, cooked|Pigeon peas.*mature seeds, cooked|Peas, split, mature seeds, cooked|Mung beans, mature seeds, cooked|Mungo beans, mature seeds, cooked)", re.I)
GROUPS = [PANEER_RE, EGG_RE, CHICKEN_RE, FISH_RE, TOFU_RE, SOYA_RE]
# The vegetable a dish is built on, read from the food's name (the test in tests/plans.test.ts reads them the same way).
BASES = [
    ("spinach", re.compile(r"spinach|palak", re.I)),
    ("peas", re.compile(r"\b(?:green )?peas?\b|matar", re.I)),
    ("cauliflower", re.compile(r"cauliflower|phoolgobhi|aloo gobhi", re.I)),
    ("cabbage", re.compile(r"cabbage|pattagobhi", re.I)),
    ("bhindi", re.compile(r"okra|bhindi|lady", re.I)),
    ("broccoli", re.compile(r"broccoli", re.I)),
    ("capsicum", re.compile(r"sweet.*pepper|peppers, sweet|capsicum|shimla", re.I)),
    ("brinjal", re.compile(r"brinjal|bhartha|baingan|eggplant", re.I)),
    ("tomato", re.compile(r"tomato", re.I)),
    ("cucumber", re.compile(r"cucumber|kheere", re.I)),
    ("beans", re.compile(r"beans, snap|beans foogath|beans with coconut|french beans", re.I)),
    ("lauki", re.compile(r"gourd, white|ghiya|lauki|calabash|bottle gourd", re.I)),
    ("tinda", re.compile(r"round gourd|tinde", re.I)),
    ("pumpkin", re.compile(r"pumpkin(?!.*seeds)|kaddu", re.I)),
    ("methi", re.compile(r"methi|fenugreek", re.I)),
    ("potato", re.compile(r"potato|aloo", re.I)),
    ("carrot", re.compile(r"carrot|gajar", re.I)),
    ("mushroom", re.compile(r"mushroom", re.I)),
    ("bitter gourd", re.compile(r"bitter ?gourd|balsam|karela", re.I)),
    ("drumstick", re.compile(r"drumstick", re.I)),
    ("amaranth", re.compile(r"amaranth|chaulai", re.I)),
    ("mustard greens", re.compile(r"sarson|mustard greens", re.I)),
    ("zucchini", re.compile(r"zucchini|summer squash", re.I)),
]
NOT_VEG_PEAS = re.compile(r"split|mature seeds", re.I)

# ------------------------------------------------------------------ the food table
FOOD = {}  # key -> dict(name, label, kcal, prot, na, unit)


def load_foods(path):
    db = json.load(open(path, encoding="utf-8"))
    by = {}
    for f in db["f"]:
        if f[2] in ("i", "n"):
            by.setdefault(f[1], f)
    for f in db["f"]:
        if f[2] in ("f", "s"):
            by.setdefault(f[1], f)
    units = dict(B.UNITS)
    for key, (name, label) in K.items():
        f = by[name]
        v = f[3]
        unit = None
        if name in units:
            unit = units[name][0]
        elif key in W.NEW_UNITS:
            unit = W.NEW_UNITS[key][0]
        FOOD[key] = dict(name=name, label=label, kcal=v[0] or 0, prot=v[1] or 0, na=v[7] or 0, unit=unit, tag=(f[5] if len(f) > 5 else ""), src=f[2])


def is_plain_dal(key):
    return bool(PLAIN_DAL_RE.search(FOOD[key]["name"]))


def bases_of_names(names):
    out = set()
    for n in names:
        for b, re_ in BASES:
            if re_.search(n) and not (b == "peas" and NOT_VEG_PEAS.search(n)):
                out.add(b)
    return out


# ------------------------------------------------------------------ meals
class Meal:
    """items: list of [key, grams, lo, hi, step] (lo == hi means fixed)."""

    def __init__(self, slot, name, items, kind="", main=None, side=None, salad=None):
        self.slot = slot
        self.name = name
        self.items = [list(i) for i in items]
        self.kind = kind
        self.main = main
        self.side = side
        self.salad = salad

    def keys(self):
        return [i[0] for i in self.items]

    def names(self):
        return [FOOD[i[0]]["name"] for i in self.items]

    def bases(self):
        return bases_of_names(self.names())

    def totals(self):
        k = p = n = 0.0
        for key, g, *_ in self.items:
            f = FOOD[key]
            k += f["kcal"] * g / 100
            p += f["prot"] * g / 100
            n += f["na"] * g / 100
        return k, p, n


NUT_KEYS = ("almond", "peanut", "walnut", "pumpseed", "sesame", "chia", "whey", "sd", "rs", "oats")


def item(key, lo, hi, step=None, g=None, rng=None):
    f = FOOD[key]
    if f["unit"]:
        step = f["unit"]
        lo = max(lo, step)
    elif step is None:
        step = 5 if key in NUT_KEYS else 10
    if g is None:
        g = rng.randint(0, max(0, round((hi - lo) / step))) * step + lo
    g = min(max(g, lo), hi)
    g = round(g / step) * step
    if g < lo:
        g = lo
    return [key, g, lo, hi, step]


def cap(s):
    return s[0].upper() + s[1:]


def lab(key):
    return K[key][1]


# ------------------------------------------------------------------ catalog of parts
# carbs: key -> (lo, hi) grams
CARB = {
    "roti": (36, 108),
    "rice": (90, 210),
    "jeerapulao": (120, 240),
    "vegpulao": (120, 240),
    "matarpulao": (120, 240),
    "lemonrice": (90, 180),
    "makki": (60, 120),
    "paushtik": (50, 150),
    "pdosa": (80, 240),
    "jidli": (80, 200),
    "ridli": (90, 180),
    "rdosa": (90, 180),
    "jowar": (45, 135),
    "khakhra": (50, 100),
    "thepla": (36, 108),
}
SAMBAR_CARBS = ["pdosa", "jidli", "rdosa", "rice"]
DAL_CARBS = ["roti", "roti", "rice", "rice", "jeerapulao", "makki", "paushtik"]
GRAVY_CARBS = ["roti", "roti", "roti", "rice", "jeerapulao", "paushtik", "makki"]
DRY_CARBS = ["roti", "roti", "roti", "paushtik", "makki", "rice"]
NONVEG_CARBS = ["roti", "roti", "rice", "rice", "vegpulao", "jeerapulao"]

# vegetable sides, and the vegetable a main already has so the side is never the same one
SIDES_VEG = [
    "bhindi", "bharta", "gobhimatar", "cabmatar", "foogath", "cauli", "stomato", "tinda", "bcap", "peacurry",
    "alomatar", "jalfrezi", "papayath", "beanstho", "gajarmethi", "aloogobhi", "lotus", "musallam", "bathuab",
    "alopalak", "alomethi", "mmatar", "palakm", "avial", "vcc", "sarson", "spin", "okra", "cabbage", "peas", "gobhi", "broc",
    "fbeans", "pumpkin", "lauki", "mushmatar", "amaranth", "waxgourd", "towelgourd", "capcook", "drumstick",
]
SIDES_JAIN = [
    "bharwa", "broccoli", "lauki", "broc", "fbeans", "pumpkin", "spin", "okra", "peas", "karela", "amaranth", "drumstick",
    "karelapod", "towelgourd", "waxgourd", "zucchini", "cowpod", "mustardg", "capcook",
]
SALADS = ["cuc", "tom", "capsicum"]
PEA_SIDES = {"cabmatar", "gobhimatar", "peacurry", "alomatar", "mushmatar", "mmatar", "peas"}
SPINACH_SIDES = {"spin", "alopalak", "palakm", "sarson"}
CLASH = {  # main key -> sides to leave out
    "matarp": PEA_SIDES, "soyamatar": PEA_SIDES, "pvadi": PEA_SIDES, "mattermutton": PEA_SIDES, "matarpulao": PEA_SIDES,
    "palakp": SPINACH_SIDES, "arhar": SPINACH_SIDES, "palakkh": SPINACH_SIDES, "palakegg": SPINACH_SIDES, "palakmutton": SPINACH_SIDES,
    "mmpaneer": {"gajarmethi", "alomethi"}, "vegkhichdi": PEA_SIDES,
    "stomato": {"tom"}, "tomchicken": {"tom", "stomato"},
}
# Plain boiled pulses and dals may go to 250 g cooked now; named dals and pulse dishes keep their own ranges.
PLAIN_HI = 250

# mains: (key, lo, hi, kind, carb choices)  kind: pulse, paneer, tofu, soya, egg, chicken, fish, combo (a main that is also the carb)
VEG_MAINS = [
    ("rajmac", 200, 300, "pulse", DAL_CARBS), ("cholec", 200, 300, "pulse", DAL_CARBS), ("lobia", 200, 300, "pulse", DAL_CARBS),
    ("kchana", 200, 280, "pulse", DAL_CARBS), ("kabuli", 220, 320, "pulse", DAL_CARBS), ("dalmakhani", 200, 300, "pulse", DAL_CARBS),
    ("dalma", 200, 300, "pulse", DAL_CARBS), ("panchmel", 200, 300, "pulse", DAL_CARBS), ("mixeddal", 220, 320, "pulse", DAL_CARBS),
    ("masoor", 220, 320, "pulse", DAL_CARBS), ("dalmoong", 250, 350, "pulse", DAL_CARBS), ("horse", 220, 320, "pulse", DAL_CARBS),
    ("khatti", 250, 350, "pulse", DAL_CARBS), ("chana", 200, 300, "pulse", DAL_CARBS), ("arhar", 250, 350, "pulse", DAL_CARBS),
    ("motimahal", 200, 300, "pulse", DAL_CARBS), ("dhansak", 220, 320, "pulse", DAL_CARBS), ("urads", 220, 320, "pulse", DAL_CARBS),
    ("sambar", 250, 350, "pulse", SAMBAR_CARBS), ("rasam", 250, 350, "pulse", ["rice", "rice", "roti"]),
    ("dal", 100, PLAIN_HI, "pulse", DAL_CARBS), ("toor", 100, PLAIN_HI, "pulse", DAL_CARBS), ("splitpea", 100, PLAIN_HI, "pulse", DAL_CARBS),
    ("mungc", 100, PLAIN_HI, "pulse", DAL_CARBS),
    ("chk", 100, PLAIN_HI, "pulse", DRY_CARBS), ("rajma", 100, PLAIN_HI, "pulse", DAL_CARBS), ("cow", 100, PLAIN_HI, "pulse", DAL_CARBS),
    ("moth", 100, PLAIN_HI, "pulse", DAL_CARBS), ("urad", 100, PLAIN_HI, "pulse", DAL_CARBS), ("val", 100, PLAIN_HI, "pulse", DAL_CARBS),
    ("sprl", 120, 200, "pulse", DRY_CARBS), ("msp", 150, 200, "pulse", DRY_CARBS), ("sprpea", 120, 220, "pulse", DRY_CARBS),
    ("lilva", 120, 220, "pulse", DAL_CARBS), ("lima", 100, PLAIN_HI, "pulse", DAL_CARBS), ("whitebean", 100, PLAIN_HI, "pulse", DAL_CARBS),
    ("palakp", 150, 250, "paneer", GRAVY_CARBS), ("matarp", 150, 250, "paneer", GRAVY_CARBS), ("kadhaip", 150, 250, "paneer", GRAVY_CARBS),
    ("pstew", 150, 250, "paneer", GRAVY_CARBS), ("ptikka", 150, 250, "paneer", DRY_CARBS), ("shahi", 120, 200, "paneer", GRAVY_CARBS),
    ("pcurry", 120, 200, "paneer", GRAVY_CARBS), ("lababdar", 150, 250, "paneer", GRAVY_CARBS), ("mmpaneer", 120, 200, "paneer", GRAVY_CARBS),
    ("paneer", 80, 120, "paneer", DRY_CARBS),
    ("tofu", 120, 200, "tofu", DRY_CARBS),
    ("soyacurry", 150, 250, "soya", DAL_CARBS), ("sdkorma", 150, 250, "soya", GRAVY_CARBS), ("soyamatar", 200, 300, "soya", GRAVY_CARBS),
    ("soyakebab", 114, 228, "soya", DRY_CARBS), ("sd", 30, 50, "soya", DRY_CARBS),
    ("vegkhichdi", 250, 400, "combo", None), ("quinoakh", 250, 400, "combo", None), ("chanapulao", 250, 380, "combo", None),
    ("kchanapulao", 250, 380, "combo", None), ("chickpulao", 220, 320, "combo", None),
]
EGG_MAINS = [
    ("eggcurry", 200, 300, "egg", DAL_CARBS), ("bhujia", 150, 250, "egg", DRY_CARBS), ("palakegg", 150, 250, "egg", DRY_CARBS),
    ("scrambled", 150, 220, "egg", DRY_CARBS), ("cornom", 120, 200, "egg", DRY_CARBS), ("egg", 100, 200, "egg", DRY_CARBS),
]
NONVEG_MAINS = [
    ("chickcurry", 200, 280, "chicken", NONVEG_CARBS), ("roastchicken", 150, 200, "chicken", NONVEG_CARBS), ("afghani", 150, 220, "chicken", NONVEG_CARBS),
    ("handi", 150, 220, "chicken", NONVEG_CARBS), ("lemonchicken", 150, 200, "chicken", NONVEG_CARBS), ("tomchicken", 200, 280, "chicken", NONVEG_CARBS),
    ("creamychicken", 180, 260, "chicken", NONVEG_CARBS), ("chickkorma", 180, 260, "chicken", NONVEG_CARBS), ("chickyakhni", 220, 300, "chicken", NONVEG_CARBS),
    ("chickstew", 220, 300, "chicken", NONVEG_CARBS), ("tandoorichicken", 150, 210, "chicken", NONVEG_CARBS), ("butterchicken", 180, 260, "chicken", NONVEG_CARBS),
    ("shahichicken", 180, 260, "chicken", NONVEG_CARBS), ("rch", 150, 200, "chicken", NONVEG_CARBS),
    ("fishcurry", 200, 280, "fish", NONVEG_CARBS), ("bengalfish", 200, 280, "fish", NONVEG_CARBS),
    ("tandoorifish", 150, 220, "fish", NONVEG_CARBS), ("fishcoconut", 200, 280, "fish", NONVEG_CARBS), ("hariyali", 150, 220, "fish", NONVEG_CARBS),
    ("basa", 150, 200, "fish", NONVEG_CARBS), ("tilapia", 150, 200, "fish", NONVEG_CARBS),
    ("tuna", 150, 200, "fish", NONVEG_CARBS), ("prawncurry", 200, 280, "fish", NONVEG_CARBS),
    ("mattermutton", 180, 260, "chicken", NONVEG_CARBS), ("palakmutton", 200, 280, "chicken", NONVEG_CARBS), ("yakhnimutton", 200, 280, "chicken", NONVEG_CARBS),
    ("scrambled", 150, 220, "egg", DRY_CARBS), ("eggcurry", 200, 300, "egg", DAL_CARBS),
]
JAIN_PULSE_CARBS = ["roti", "rice", "lemonrice", "jowar"]
JAIN_MAINS = [
    ("dhuli", 250, 350, "pulse", ["roti", "roti", "rice", "rice", "lemonrice", "jowar"]), ("dhokli", 250, 380, "combo", None), ("palakkh", 250, 400, "combo", None),
    ("daliakh", 200, 320, "combo", None), ("pkhichdi", 300, 450, "combo", None),
    ("dal", 100, PLAIN_HI, "pulse", JAIN_PULSE_CARBS), ("toor", 100, PLAIN_HI, "pulse", JAIN_PULSE_CARBS),
    ("splitpea", 100, PLAIN_HI, "pulse", ["roti", "rice", "lemonrice"]), ("mungc", 100, PLAIN_HI, "pulse", ["roti", "rice", "lemonrice"]),
    ("chk", 100, PLAIN_HI, "pulse", ["roti", "rice", "thepla", "jowar"]), ("rajma", 100, PLAIN_HI, "pulse", ["roti", "rice", "lemonrice"]),
    ("cow", 100, PLAIN_HI, "pulse", ["roti", "rice", "thepla"]), ("moth", 100, PLAIN_HI, "pulse", ["roti", "rice", "jowar"]),
    ("urad", 100, PLAIN_HI, "pulse", ["roti", "rice", "lemonrice"]), ("val", 100, PLAIN_HI, "pulse", ["roti", "rice", "thepla"]),
    ("sprl", 120, 200, "pulse", ["roti", "rice", "jowar", "khakhra"]), ("msp", 150, 200, "pulse", ["roti", "rice", "jowar", "khakhra"]),
    ("sprpea", 120, 220, "pulse", ["roti", "rice", "jowar"]), ("lilva", 120, 220, "pulse", ["roti", "rice", "lemonrice"]),
    ("lima", 100, PLAIN_HI, "pulse", ["roti", "rice", "jowar"]), ("whitebean", 100, PLAIN_HI, "pulse", ["roti", "rice", "lemonrice"]),
    ("paneer", 80, 120, "paneer", ["roti", "roti", "jowar", "khakhra", "rice"]),
    ("tofu", 120, 200, "tofu", ["roti", "jowar", "rice", "lemonrice"]),
    ("sd", 30, 50, "soya", ["roti", "rice", "lemonrice"]),
]
MAINS = {"veg": VEG_MAINS, "egg": VEG_MAINS + EGG_MAINS, "nonveg": NONVEG_MAINS, "jain": JAIN_MAINS}
# Non-veg and egg plans also eat vegetarian plates now and then.
EXTRA_VEG = [m for m in VEG_MAINS if m[3] in ("pulse", "paneer") and m[0] not in ("dal", "toor", "splitpea", "mungc")]
MAINS["nonveg"] = NONVEG_MAINS + [m for m in EXTRA_VEG if m[0] in ("rajmac", "cholec", "lobia", "dalmakhani", "palakp", "kadhaip", "matarp", "sambar", "dalma", "panchmel", "chana", "arhar")]
MAINS["egg"] = EGG_MAINS + [m for m in VEG_MAINS if m[3] != "combo"] + [m for m in VEG_MAINS if m[3] == "combo" and m[0] in ("vegkhichdi",)]
BOOST_KINDS = ("paneer", "tofu", "soya")


def mains_for(diet, kind):
    if kind:
        return [m for m in MAINS[diet] if m[3] == kind]
    return [m for m in MAINS[diet] if m[3] not in BOOST_KINDS]


def _weights(diet, kind):
    out = []
    for m in mains_for(diet, kind):
        f = FOOD[m[0]]
        dens = f["prot"] * 4 / max(f["kcal"], 1) * 100
        w = max(dens, 8) ** 1.2
        if diet != "jain" and f["src"] in ("s", "f") and m[3] == "pulse":
            w *= 0.45  # plain boiled pulses and sprouts: named dishes first
        if diet == "egg" and m[3] == "egg":
            w *= 4  # the egg plan eats eggs at lunch and dinner too
        out.append(w)
    return out


MAIN_W = {}
# Plain paneer, tofu and dry soya chunks are each one food that is cooked many ways, so each is named by how it is cooked. That
# keeps "no main dish more than 3 times" true by dish name while the protein boosters come as often as the week allows.
VARIANTS = {
    "tofu": ["tofu bhurji", "tofu tikka", "tofu palak", "tofu masala", "tofu curry"],
    "paneer": ["paneer bhurji", "paneer tikka", "tawa paneer", "paneer masala", "paneer kebab", "paneer sabzi"],
    "sd": ["soya chunk masala", "soya chunk curry", "soya keema", "soya chunk bhurji", "soya chunk tikka"],
}

# breakfast bases (key, lo, hi) and what goes with them
BF_BASES = {
    "veg": [("bchilla", 140, 280), ("mchilla", 100, 200), ("uttapam", 120, 240), ("vpoha", 150, 250),
            ("spoha", 120, 220), ("vupma", 150, 250), ("rupma", 150, 250), ("dvada", 100, 200), ("handvo", 80, 160), ("sdaliya", 200, 300),
            ("ndaliya", 60, 120), ("curdrice", 150, 250), ("sdhokla", 80, 160), ("oatpor", 250, 350), ("rdosa", 90, 180), ("jidli", 120, 200),
            ("ridli", 90, 180), ("pdosa", 80, 160), ("khaman", 120, 240), ("thepla", 72, 108), ("jowar", 90, 135), ("dalpar", 60, 120),
            ("poha", 150, 250), ("bupma", 150, 250), ("khakhra", 50, 100)],
    "jain": [("poha", 150, 250), ("jidli", 120, 200), ("ridli", 90, 180), ("khaman", 120, 240), ("rdhokla", 100, 200), ("bathuachilla", 60, 120),
             ("sprupma", 95, 190), ("thepla", 72, 108), ("khakhra", 50, 100), ("jowar", 90, 135), ("pdosa", 80, 160), ("daliapremix", 40, 70),
             ("lentsuji", 200, 300), ("oatpor", 250, 350), ("sweetdalia", 150, 250), ("wheatporridge", 200, 300), ("semporridge", 200, 300),
             ("vermporridge", 200, 300), ("murmpremix", 40, 80), ("poharice", 60, 110)],
}
BF_BASES["egg"] = BF_BASES["veg"]
BF_BASES["nonveg"] = BF_BASES["veg"]
BF_PANEER = [("pchilla", 100, 200), ("mdosa", 120, 240)]
BF_SOYA = [("stikki", 100, 150)]
BF_EGG = [("bhujia", 120, 200), ("scrambled", 120, 200), ("plainom", 80, 150), ("cornom", 100, 180), ("palakegg", 120, 200), ("beetegg", 120, 200)]
BF_ACC_COMMON = ["milk", "peanut", "almond", "apple", "banana", "orange", "guava", "papaya", "pear", "pom", "msp", "chk", "walnut", "FRUIT"]
BF_ACC_JAIN = ["milk", "peanut", "almond", "apple", "banana", "orange", "guava", "papaya", "pear", "pom", "msp", "sprl", "FRUIT"]

FRUIT = ["apple", "banana", "orange", "guava", "papaya", "pear", "pom", "wmelon", "mango", "grapes", "pineapple", "melon"]
SOFT_FRUIT = ["banana", "mango", "papaya", "apple", "pineapple", "guava"]
# Snacks with none of the boosters (whey, soya, hung curd, paneer); the day's schedule adds those.
SNACKS = {
    "all": [
        ["milk", "peanut", "FRUIT"], ["milk", "almond", "FRUIT"], ["msp", "peanut", "FRUIT"],
        ["sprl", "almond", "FRUIT"], ["chk", "FRUIT", "peanut"], ["mungc", "FRUIT", "almond"], ["milk", "pumpseed", "almond"], ["moth", "peanut", "FRUIT"],
        ["msp", "milk", "FRUIT"], ["sproutsalad", "peanut", "milk"], ["mpsalad", "FRUIT", "almond"], ["FRUIT", "peanut", "pumpseed"],
        ["cow", "FRUIT", "almond"], ["chk", "milk", "FRUIT"], ["sprl", "FRUIT", "peanut"],
        ["buttermilk", "peanut", "FRUIT"], ["curd", "FRUIT", "almond"], ["sprchat", "peanut", "milk"],
    ],
    "egg": [["egg", "FRUIT", "almond"], ["egg", "peanut", "FRUIT"], ["ew", "FRUIT", "almond"], ["egg", "milk", "FRUIT"], ["ew", "peanut", "FRUIT"],
            ["beetegg", "peanut", "FRUIT"]],
    "nonveg": [["egg", "FRUIT", "almond"], ["egg", "peanut", "FRUIT"], ["ew", "FRUIT", "almond"], ["egg", "milk", "FRUIT"], ["tuna", "FRUIT", "almond"],
               ["rch", "FRUIT", "peanut"], ["egg", "FRUIT", "walnut"]],
    "jain": [["murmura", "peanut", "FRUIT"], ["moongraita", "FRUIT", "almond"], ["cucurd", "peanut", "FRUIT"]],
}
SNACK_HUNG = [["lhc", "FRUIT", "almond"], ["lhc", "peanut", "FRUIT"], ["lhc", "pumpseed", "FRUIT"], ["hc", "FRUIT", "almond"], ["lhc", "FRUIT", "walnut"]]
SNACK_SOYA = [["rs", "FRUIT", "almond"], ["rs", "milk", "FRUIT"], ["bs", "FRUIT", "peanut"], ["rs", "FRUIT", "pumpseed"], ["bs", "milk", "FRUIT"]]
# Foods the all-diets snack list holds that Jain can have (no roots, no mushroom).
JAIN_SNACK_OK = {"milk", "peanut", "almond", "FRUIT", "msp", "sprl", "chk", "mungc", "pumpseed", "moth", "cow", "buttermilk", "curd", "rs", "bs", "lhc", "hc"}

QTY = {  # grams range for accompaniments (key -> (lo, hi))
    "milk": (150, 300), "lhc": (100, 200), "hc": (100, 200), "curd": (100, 200), "peanut": (15, 40), "almond": (10, 30), "walnut": (10, 15),
    "pumpseed": (10, 30), "msp": (100, 150), "sprl": (100, 150), "chk": (100, 160), "mungc": (100, 160), "moth": (100, 160), "cow": (100, 160),
    "sproutsalad": (100, 160), "mpsalad": (100, 160), "sprchat": (100, 160), "buttermilk": (200, 300), "whey": (25, 35),
    "egg": (50, 150), "ew": (66, 132), "tuna": (60, 120), "rch": (60, 120), "beetegg": (100, 160),
    "moongraita": (100, 160), "cucurd": (100, 160), "murmura": (40, 80), "rs": (20, 35), "bs": (80, 150), "apple": (140, 280), "banana": (100, 200),
    "orange": (130, 260), "guava": (100, 200), "papaya": (100, 250), "pear": (100, 200), "pom": (80, 160), "wmelon": (150, 300), "mango": (100, 200),
    "grapes": (100, 200), "pineapple": (100, 200), "melon": (150, 250),
}


def qrange(key):
    return QTY.get(key, (50, 150))


def join_name(parts):
    """'a with b, c and d' (or 'a, b with c' when the first part already has a 'with')."""
    joiner = ", " if " with " in parts[0] else " with "
    if len(parts) == 1:
        return cap(parts[0])
    if len(parts) == 2:
        return cap(parts[0] + joiner + parts[1])
    return cap(parts[0] + joiner + ", ".join(parts[1:-1]) + " and " + parts[-1])


# ------------------------------------------------------------------ building plates
class Pool:
    def __init__(self, diet, rng):
        self.diet = diet
        self.rng = rng

    # -- lunch or dinner
    def plate(self, slot, kind=None):
        r = self.rng
        diet = self.diet
        mains = mains_for(diet, kind)
        key, lo, hi, kind_, carbs = r.choices(mains, weights=MAIN_W[(diet, kind)])[0]
        main = item(key, lo, hi, rng=r)
        items = [main]
        if carbs:
            ck = r.choice(carbs)
            clo, chi = CARB[ck]
            items.append(item(ck, clo, chi, rng=r))
        side = None
        salad = None
        tofu_name = None
        variant = r.choice(VARIANTS[key]) if key in VARIANTS else None
        if key == "tofu":
            tofu_name = variant
        if kind_ == "combo":
            side_p = 0.7
        else:
            side_p = 0.0 if key in ("sambar", "rasam") and r.random() < 0.7 else 0.93
        if tofu_name == "tofu palak":
            side = "amaranth" if diet == "jain" and r.random() < 0.5 else "spin"
        elif r.random() < side_p:
            side = self.pick_side(key, items)
        if side:
            slo, shi = (80, 150) if side not in ("karela", "crispyokra") else (60, 100)
            items.append(item(side, slo, shi, rng=r))
        if r.random() < 0.45:
            salad = r.choice(SALADS)
            if salad == "tom" and (key in ("tomchicken", "stomato") or side == "stomato"):
                salad = "cuc"
            if salad == "capsicum" and side in ("bcap", "capcook"):
                salad = "cuc"
            items.append(item(salad, 60, 120, rng=r))
        main_label = lab(key)
        if key == "egg":
            main_label = "boiled eggs"
        if variant:
            main_label = variant
        parts = [main_label]
        if carbs:
            parts.append(lab(items[1][0]))
        if side:
            parts.append(lab(side))
        if salad:
            parts.append(lab(salad))
        return Meal(slot, join_name(parts), items, kind=kind_, main=(key + ":" + variant) if variant else key, side=side, salad=salad)

    def pick_side(self, main_key, items):
        sides = SIDES_JAIN if self.diet == "jain" else SIDES_VEG
        bad = CLASH.get(main_key, set())
        opts = [s for s in sides if s not in bad]
        return self.rng.choice(opts)

    # -- breakfast
    def breakfast(self, paneer=False, soya=False, hung=False):
        r = self.rng
        diet = self.diet
        if paneer:
            if diet != "jain":
                key, lo, hi = r.choice(BF_PANEER)
                items = [item(key, lo, hi, rng=r)]
                accs = r.sample(BF_ACC_COMMON, 2)
            else:  # Jain has no paneer breakfast dish: plain paneer goes beside the usual one
                key, lo, hi = r.choice(BF_BASES[diet])
                items = [item(key, lo, hi, rng=r), item("paneer", 80, 120, rng=r)]
                accs = r.sample(BF_ACC_JAIN, 2)
        elif soya and diet != "jain" and r.random() < 0.4:
            key, lo, hi = BF_SOYA[0]
            items = [item(key, lo, hi, rng=r)]
            accs = r.sample(BF_ACC_COMMON, 2)
        elif diet in ("egg", "nonveg") and r.random() < 0.5:
            key, lo, hi = r.choice(BF_EGG)
            items = [item(key, lo, hi, rng=r)]
            ek = r.choice(["roti", "jidli", "pdosa", "khakhra"])
            clo, chi = {"roti": (36, 108), "jidli": (80, 160), "pdosa": (80, 160), "khakhra": (50, 100)}[ek]
            items.append(item(ek, clo, chi, rng=r))
            accs = r.sample(["milk", "FRUIT", "FRUIT", "almond", "peanut", "ew"], 2)
        else:
            key, lo, hi = r.choice(BF_BASES[diet])
            items = [item(key, lo, hi, rng=r)]
            accs = r.sample(BF_ACC_JAIN if diet == "jain" else BF_ACC_COMMON, r.choice([2, 2, 3]))
            if diet in ("egg", "nonveg") and r.random() < 0.3:
                accs[0] = "egg"
            elif diet in ("egg", "nonveg") and r.random() < 0.3:
                accs[0] = "ew"
        if hung:
            accs = ["lhc"] + accs
        if soya and not any(i[0] == "stikki" for i in items):
            accs = ["rs"] + accs
        # a breakfast with a booster in it keeps one other side, and never has two pulse sides (sprouts and chana)
        if paneer or soya or hung:
            boost = [a for a in accs if a in ("lhc", "rs")]
            accs = boost + [a for a in accs if a not in ("lhc", "rs")][:1]
        pulses = 0
        for a in accs:
            ak = r.choice(FRUIT) if a == "FRUIT" else a
            if any(i[0] == ak for i in items):
                continue
            if ak in ("msp", "sprl", "chk"):
                if pulses:
                    continue
                pulses += 1
            alo, ahi = qrange(ak)
            items.append(item(ak, alo, ahi, rng=r))
        names = [lab(i[0]) for i in items]
        return Meal(0, join_name(names), items, kind="bf", main=items[0][0])

    # -- snack
    def snack(self, whey=False, soya=False, hung=False):
        r = self.rng
        diet = self.diet
        if whey:
            return self.whey_snack()
        if soya:
            combo = r.choice(SNACK_SOYA)
        elif hung:
            combo = r.choice([c for c in SNACK_HUNG if diet != "jain" or all(x in JAIN_SNACK_OK for x in c)])
        else:
            pools = list(SNACKS["all"])
            if diet == "jain":
                pools = [p for p in pools if all(x in JAIN_SNACK_OK for x in p)] + SNACKS["jain"]
            elif diet in ("egg", "nonveg"):
                pools += SNACKS[diet] * 2
            combo = r.choice(pools)
        items = []
        for a in combo:
            ak = r.choice(FRUIT) if a == "FRUIT" else a
            if any(i[0] == ak for i in items):
                continue
            alo, ahi = qrange(ak)
            items.append(item(ak, alo, ahi, rng=r))
        names = [lab(i[0]) for i in items]
        if len(names) == 1:
            name = cap(names[0])
        else:
            name = cap(", ".join(names[:-1]) + " and " + names[-1])
        return Meal(2, name, items, kind="snack", main=items[0][0])

    def whey_snack(self):
        """One scoop of whey (30 g), served four ways: in water, in toned milk, as a smoothie or as a lassi.

        The dish is called a protein drink, which everyone knows; the whey is named in its amounts.
        """
        r = self.rng
        style = r.choice(["water", "milk", "smoothie", "lassi"])
        nut = r.choice(["almond", "peanut", "pumpseed"] + ([] if self.diet == "jain" else ["walnut"]))
        fruit = r.choice(FRUIT)
        soft = r.choice(SOFT_FRUIT)
        items = [item("whey", 25, 35, rng=r)]
        if style == "water":
            keys = [fruit, nut]
            name = f"Protein shake in water with {lab(fruit)} and {lab(nut)}"
        elif style == "milk":
            keys = ["milk", nut]
            name = f"Protein shake in toned milk with {lab(nut)}"
            if r.random() < 0.5:
                keys.append(fruit)
                name += f" and {lab(fruit)}"
        elif style == "smoothie":
            keys = ["milk", soft, nut]
            name = f"{cap(lab(soft))} protein smoothie with toned milk and {lab(nut)}"
        else:
            keys = ["buttermilk", soft, nut]
            name = f"{cap(lab(soft))} protein lassi with buttermilk and {lab(nut)}"
        for k in keys:
            lo, hi = qrange(k)
            items.append(item(k, lo, hi, rng=r))
        return Meal(2, name, items, kind="snack", main="whey")


# ------------------------------------------------------------------ day fitting and checks
def day_totals(meals):
    k = p = n = 0.0
    for m in meals:
        a, b, c = m.totals()
        k += a
        p += b
        n += c
    return k, p, n


def pn(k, p):
    """Grams of protein at the 2000 kcal base."""
    return p * TARGET / k if k else 0


def fit_day(meals, aim):
    """Nudge the adjustable amounts (carbs, mains, sides, nuts) until the day is near TARGET kcal with the most protein."""
    adj = [it for m in meals for it in m.items if it[2] != it[3]]

    def score(k, p, n):
        return abs(k - TARGET) + max(0, aim - pn(k, p)) * 14 + max(0, n - 1400) * 0.6

    for _ in range(80):
        k, p, n = day_totals(meals)
        cur = score(k, p, n)
        best = None
        for it in adj:
            f = FOOD[it[0]]
            for d in (it[4], -it[4]):
                ng = it[1] + d
                if ng < it[2] or ng > it[3]:
                    continue
                s1 = score(k + f["kcal"] * d / 100, p + f["prot"] * d / 100, n + f["na"] * d / 100)
                if s1 < cur - 0.3 and (best is None or s1 < best[0]):
                    best = (s1, [(it, ng)])
        if best is None:
            # swap: take from one amount and give to another, so protein can rise while kcal holds
            for a in adj:
                fa = FOOD[a[0]]
                for da in (a[4], -a[4]):
                    nga = a[1] + da
                    if nga < a[2] or nga > a[3]:
                        continue
                    for b in adj:
                        if b is a:
                            continue
                        fb = FOOD[b[0]]
                        for db in (b[4], -b[4]):
                            ngb = b[1] + db
                            if ngb < b[2] or ngb > b[3]:
                                continue
                            s1 = score(
                                k + (fa["kcal"] * da + fb["kcal"] * db) / 100,
                                p + (fa["prot"] * da + fb["prot"] * db) / 100,
                                n + (fa["na"] * da + fb["na"] * db) / 100,
                            )
                            if s1 < cur - 0.3 and (best is None or s1 < best[0]):
                                best = (s1, [(a, nga), (b, ngb)])
        if best is None:
            break
        for it, ng in best[1]:
            it[1] = ng
    return day_totals(meals)


def boosters_of(meals):
    """Which boosters a day really has: whey, hung, soya (items), tofu (meals) and paneer (meals)."""
    names = [FOOD[i[0]]["name"] for m in meals for i in m.items]
    return dict(
        whey=sum(1 for n in names if WHEY_RE.search(n)),
        hung=sum(1 for n in names if n.startswith(HUNG_PREFIX)),
        soya=sum(1 for n in names if SOYA_RE.search(n)),
        tofu=sum(1 for m in meals if any(TOFU_RE.search(FOOD[i[0]]["name"]) for i in m.items)),
        paneer=sum(1 for m in meals if any(PANEER_RE.search(FOOD[i[0]]["name"]) for i in m.items)),
    )


def violations(meals, diet, want):
    """Hard rules inside one day, and the day must have exactly the boosters it was scheduled."""
    names = [FOOD[i[0]]["name"] for m in meals for i in m.items]
    bad = []
    have = boosters_of(meals)
    for b in ("whey", "hung", "soya", "tofu", "paneer"):
        if have[b] != (1 if b in want else 0):
            bad.append("booster " + b)
    if "whey" in want and not any(WHEY_RE.search(FOOD[i[0]]["name"]) for i in meals[2].items):
        bad.append("whey not in snack")
    if sum(1 for n in names if n == MILK) > 1:
        bad.append("milk")
    if sum(1 for n in names if CURD_RE.search(n)) > 1:
        bad.append("curd")
    if sum(1 for n in names if PLAIN_DAL_RE.search(n)) > 1:
        bad.append("plain dal")
    if sum(1 for m in meals if any(EGG_RE.search(FOOD[i[0]]["name"]) for i in m.items)) > 2:
        bad.append("eggs in more than 2 meals")
    for m in meals:
        ns = [FOOD[i[0]]["name"] for i in m.items]
        gr = [sum(1 for n in ns if g.search(n)) for g in GROUPS]
        if any(c > 1 for c in gr) or sum(1 for c in gr if c) > 1:
            bad.append("group " + m.name)
        for i in m.items:
            f = FOOD[i[0]]
            if f["name"].startswith(HUNG_PREFIX) and i[1] > 200:
                bad.append("hung curd 200")
            if PLAIN_DAL_RE.search(f["name"]) and i[1] > PLAIN_HI:
                bad.append("plain dal 250")
            if f["name"].startswith("Textured vegetable") and i[1] > 50:
                bad.append("soya chunks 50")
        rot = sum(i[1] / FOOD[i[0]]["unit"] for i in m.items if FOOD[i[0]]["unit"] and "roti" in K[i[0]][1])
        if rot > 3:
            bad.append("rotis")
    # one side at lunch and dinner each, never the same vegetable twice a day
    sides = [m.side for m in meals if m.side] + [m.salad for m in meals if m.salad]
    if len(sides) != len(set(sides)):
        bad.append("same side twice")
    lunch, dinner = meals[1], meals[3]
    if lunch.main == dinner.main:
        bad.append("same main")
    if lunch.bases() & dinner.bases():
        bad.append("same base vegetable at both meals")
    return bad


class State:
    """What the plan has used so far, for the cross-day rules."""

    def __init__(self, diet):
        self.diet = diet
        self.names = set()
        self.side = Counter()  # side or salad -> lunches and dinners
        self.base = Counter()  # base vegetable -> lunches and dinners
        self.main = Counter()
        self.plain_dal = 0
        self.food = Counter()  # key -> meals that use it
        self.ld_last = []  # the last few days' lunch and dinner mains, so the same one never comes back at once

    def ok(self, meals):
        for m in meals:
            if m.name in self.names:
                return False
        for m in (meals[1], meals[3]):
            for k in (m.side, m.salad):
                if k and self.side[k] >= 8:
                    return False
            if self.main[m.main] >= 3:
                return False
            for b in m.bases():
                if self.base[b] >= 10:
                    return False
        if any(is_plain_dal(i[0]) for m in meals for i in m.items):
            if self.plain_dal >= 10:
                return False
        # a main that was on the plate in the last 3 days is skipped
        for m in (meals[1], meals[3]):
            if m.main in self.ld_last[-6:]:
                return False
        return True

    def cost(self, meals):
        """Lower is better: spread the foods, so nothing runs through the whole plan."""
        c = 0.0
        for m in meals:
            for i in m.items:
                key = i[0]
                if key in ("roti", "rice"):
                    c += self.food[key] * 0.02
                elif key == "milk":
                    c += self.food[key] * 0.35
                elif key in ("whey", "lhc"):
                    c += self.food[key] * 0.05
                else:
                    c += self.food[key] ** 1.7 * 0.9
        for m in (meals[1], meals[3]):
            for k in (m.side, m.salad):
                if k:
                    c += self.side[k] ** 1.8 * 1.2
            for b in m.bases():
                c += self.base[b] ** 1.5 * 0.8
            c += self.main[m.main] ** 1.6 * 2.0
        if self.diet == "egg":  # the egg plan should read as an egg plan: eggs in two meals a day where the day allows it
            c -= 3.0 * sum(1 for m in meals if any(EGG_RE.search(FOOD[i[0]]["name"]) for i in m.items))
        return c

    def take(self, meals):
        for m in meals:
            self.names.add(m.name)
            for i in m.items:
                self.food[i[0]] += 1
        for m in (meals[1], meals[3]):
            for k in (m.side, m.salad):
                if k:
                    self.side[k] += 1
            for b in m.bases():
                self.base[b] += 1
            self.main[m.main] += 1
        self.ld_last.extend([meals[1].main, meals[3].main])
        if any(is_plain_dal(i[0]) for m in meals for i in m.items):
            self.plain_dal += 1


# ------------------------------------------------------------------ the weekly booster schedule
def week_schedule(diet, rng):
    """Which boosters each of the 7 days has: a list of 7 sets. The days with the fewest boosters so far get the next one."""
    caps = BOOST_CAPS[diet]
    days = [set() for _ in range(7)]
    for b in sorted(caps, key=lambda x: -caps[x]):
        n = caps[b]
        order = sorted(range(7), key=lambda d: (len(days[d]), rng.random()))
        for d in order[:n]:
            days[d].add(b)
    return days


def place(diet, want, rng):
    """Which meal carries each booster: whey in the snack, hung curd at breakfast or snack, tofu at lunch or dinner,
    paneer at lunch, dinner or breakfast, soya anywhere the snack is free. Returns a dict or None."""
    for _ in range(40):
        slot = {"paneer": None, "tofu": None, "soya": None, "hung": None}
        main_slots = {1: None, 3: None}
        bf_main = None
        ok = True
        if "tofu" in want:
            main_slots[rng.choice([1, 3])] = "tofu"
        if "paneer" in want:
            opts = [s for s in (1, 3) if main_slots[s] is None] * 2 + [0, 0]
            if not opts:
                ok = False
            else:
                s = rng.choice(opts)
                slot["paneer"] = s
                if s == 0:
                    bf_main = "paneer"
                else:
                    main_slots[s] = "paneer"
        if "soya" in want and ok:
            opts = [s for s in (1, 3) if main_slots[s] is None] * 2 + [0]
            if "whey" not in want:
                opts.append(2)
            if bf_main == "paneer":
                opts = [o for o in opts if o != 0]
            s = rng.choice(opts) if opts else None
            if s is None:
                ok = False
            else:
                slot["soya"] = s
                if s in (1, 3):
                    main_slots[s] = "soya"
        if "hung" in want and ok:
            opts = [0, 0] + ([] if "whey" in want or slot["soya"] == 2 else [2])
            slot["hung"] = rng.choice(opts)
        if ok:
            slot["main"] = main_slots
            return slot
    return None


def build_day(pool, diet, want, rng):
    pl = place(diet, want, rng)
    if pl is None:
        return None
    mk = pl["main"]
    bf = pool.breakfast(paneer=pl["paneer"] == 0, soya=pl["soya"] == 0, hung=pl["hung"] == 0)
    lunch = pool.plate(1, mk[1])
    snack = pool.snack(whey="whey" in want, soya=pl["soya"] == 2, hung=pl["hung"] == 2)
    dinner = pool.plate(3, mk[3])
    return [bf, lunch, snack, dinner]


def solve_diet(diet, seed, bonus, tries=900):
    """Pick 28 days. Returns (days, shortfalls)."""
    rng = random.Random(seed)
    pool = Pool(diet, rng)
    floor = MIN_G[diet] + MARGIN
    state = State(diet)
    days = []
    for w in range(4):
        sched = week_schedule(diet, rng)
        for d in range(7):
            di = w * 7 + d
            want = sched[d]
            best = None
            for t in range(tries):
                meals = build_day(pool, diet, want, rng)
                if meals is None or meals[1].main == meals[3].main:
                    continue
                if violations(meals, diet, want):
                    continue
                if not state.ok(meals):
                    continue
                k, p, n = fit_day(meals, AIM_G[diet])
                if abs(k - TARGET) > 50 or n > 1450:
                    continue
                g = pn(k, p)
                if g < floor:
                    continue
                c = state.cost(meals) - min(g - floor, 30) * bonus
                if best is None or c < best[0]:
                    best = (c, meals, (k, p, n), g)
                if t > 400 and best is not None and t % 100 == 0:
                    break
            if best is None:
                return None, [f"day {di + 1}: no day found ({sorted(want)})"]
            if VERBOSE:
                print(f"  {diet} day {di + 1} {sorted(want)}: {best[3]:.0f} g, {best[0]:.1f}", file=sys.stderr, flush=True)
            state.take(best[1])
            days.append(best[1])
    return days, []


# ------------------------------------------------------------------ prep lists
DRY_FACTOR = {"chk": 0.4, "rajma": 0.38, "cow": 0.4, "moth": 0.4, "urad": 0.4, "val": 0.4, "mungc": 0.4, "msp": 0.2, "sprl": 0.2,
              "rajmac": 0.2, "cholec": 0.2, "lobia": 0.2, "kchana": 0.2, "kabuli": 0.1, "bs": 0.4}
PULSE_NAMES = {"chk": "chana", "rajma": "rajma", "cow": "lobia", "moth": "matki", "urad": "urad", "val": "val", "mungc": "moong",
               "rajmac": "rajma", "cholec": "chana", "lobia": "lobia", "kchana": "chana", "kabuli": "chana", "bs": "soybeans"}
PANEER_SHARE = {"paneer": 1.0, "pchilla": 0.25, "mdosa": 0.25}
DAL_KEYS = {"dal", "toor", "splitpea", "dhuli", "dalmakhani", "dalma", "panchmel", "mixeddal", "masoor", "dalmoong", "horse", "khatti", "chana",
            "arhar", "motimahal", "dhansak", "urads", "sambar", "dhokli", "jmoong"}
BATTER_RE = re.compile(r"idli|dosa|uttapam", re.I)


def r10(x):
    return int(round(x / 10.0) * 10)


def r50(x):
    return int(round(x / 50.0) * 50)


def qty(g):
    if g >= 1000:
        s = f"{g / 1000:.1f}".rstrip("0").rstrip(".")
        return f"{s} kg"
    return f"{int(g)} g"


def prep_week(diet, days):
    """Sunday prep for one plan week (7 days of Meal lists), as at most 5 short lines (10 words) with quantities."""
    use = defaultdict(float)
    eggs = 0
    batter_meals = 0
    for day in days:
        for m in day:
            if any(BATTER_RE.search(FOOD[key]["name"]) for key, *_ in m.items):
                batter_meals += 1
            for key, g, *_ in m.items:
                use[key] += g
                if key == "egg":
                    eggs += g / 50
                elif key in ("bhujia", "scrambled", "eggcurry", "palakegg", "cornom", "plainom", "beetegg"):
                    eggs += g / 100 * 1.2
    lines = []
    dal = sum(use[k] for k in DAL_KEYS)
    if dal:
        lines.append(f"Cook {qty(r50(dal))} dal for the week")
    hung = sum(use[k] for k in ("hc", "lhc"))
    if hung:
        # hung curd keeps 4 to 5 days, so it is strained twice a week from twice its weight in curd
        h = r50(hung)
        lines.append(f"Hang {qty(h * 2)} curd in two batches, keeps 4 days")
    pulses = defaultdict(float)
    for k, f in DRY_FACTOR.items():
        if use[k] and k in PULSE_NAMES:
            pulses[PULSE_NAMES[k]] += use[k] * f
    if pulses:
        parts = [f"{r10(max(v, 10))} g {n}" for n, v in sorted(pulses.items(), key=lambda x: -x[1])][:3]
        while len(("Soak " + ", ".join(parts)).split()) > 10:
            parts.pop()
        lines.append("Soak " + ", ".join(parts))
    paneer = sum(use[k] * s for k, s in PANEER_SHARE.items()) + sum(use[k] * 0.3 for k in ("palakp", "matarp", "kadhaip", "pstew", "ptikka", "shahi", "pcurry", "lababdar", "mmpaneer"))
    tofu = use["tofu"]
    if paneer or tofu:
        bits = []
        if paneer:
            bits.append(f"{qty(r50(max(paneer, 50)))} paneer")
        if tofu:
            bits.append(f"{qty(r50(tofu))} tofu")
        lines.append("Cube " + " and ".join(bits))
    soya = []
    if use["sd"]:
        soya.append(f"{r10(use['sd'])} g soya chunks")
    if use["rs"]:
        soya.append(f"{r10(use['rs'])} g roasted soya")
    if soya:
        lines.append("Stock " + ", ".join(soya))
    chick = use["rch"] / 0.75 + sum(use[k] * 0.45 for k in ("chickcurry", "roastchicken", "afghani", "handi", "lemonchicken", "tomchicken", "creamychicken", "chickkorma", "chickyakhni", "chickstew", "tandoorichicken", "butterchicken", "shahichicken"))
    if chick:
        lines.append(f"Marinate {qty(r50(chick))} chicken in lemon and spices")
    fish = sum(use[k] for k in ("tilapia", "basa", "tuna")) / 0.8 + sum(use[k] * 0.4 for k in ("fishcurry", "bengalfish", "tandoorifish", "fishcoconut", "hariyali", "prawncurry"))
    if fish:
        lines.append(f"Portion {qty(r50(fish))} fish and freeze half")
    if eggs:
        dz = max(0.5, round(eggs / 12 * 2) / 2)
        lines.append(f"Boil {dz:g} dozen eggs for breakfasts and snacks")
    sprout = use["msp"] + use["sprl"] + use["sproutsalad"] + use["sprchat"]
    if sprout:
        lines.append(f"Sprout {qty(r50(sprout * 0.3))} whole moong for chaat")
    if batter_meals > 4:
        lines.append("Grind batter Sunday and Wednesday, or buy ready batter")
    # keep the five most useful lines, in the order above; Cook, Hang and Grind are never the ones left out
    order = ["Cook", "Hang", "Soak", "Cube", "Stock", "Marinate", "Portion", "Boil", "Sprout", "Grind"]
    lines.sort(key=lambda s: order.index(s.split()[0]))
    if len(lines) < 4:
        veg = sum(use[k] for k in SIDES_VEG + SIDES_JAIN + SALADS if k in use)
        lines.append(f"Wash and chop {qty(r50(veg))} sabzi vegetables")
        rice = use["rice"] + use["jeerapulao"] + use["vegpulao"] + use["matarpulao"] + use["lemonrice"]
        if len(lines) < 4 and rice:
            lines.append(f"Cook {qty(r50(rice))} rice for lunches and dinners")
        if len(lines) < 4:
            lines.append(f"Roast {qty(r50(use['peanut'] + use['almond'] + 100))} peanuts and almonds for snacks")
    for drop in ("Sprout", "Boil", "Portion", "Marinate", "Stock", "Cube", "Soak"):
        if len(lines) <= 5:
            break
        lines = [x for x in lines if not x.startswith(drop)]
    return lines[:5]


# ------------------------------------------------------------------ output
def spec_of(meal):
    return ", ".join(f"{i[0]} {int(i[1])}" for i in meal.items)


def stats(days):
    ks = [day_totals(d) for d in days]
    return ks, [pn(k, p) for k, p, n in ks]


def main():
    import os
    import time

    src, dest = sys.argv[1:3]
    args = sys.argv[3:]
    prep_only = "--prep" in args
    only = [a for a in args if not a.startswith("--")] or ["veg", "egg", "nonveg", "jain"]
    load_foods(src)
    for d in MAINS:
        for kind in (None, "paneer", "tofu", "soya"):
            if mains_for(d, kind):
                MAIN_W[(d, kind)] = _weights(d, kind)
    out = {"plans": {}, "prep": {}}
    if os.path.exists(dest):
        out = json.load(open(dest, encoding="utf-8"))
    seeds = {"veg": 11, "egg": 21, "nonveg": 31, "jain": 41}
    if prep_only:  # write the prep lists again from the meals already chosen
        for diet in only:
            days = [[Meal(0, n, [[k, float(g), 0, 0, 0] for k, g in (x.split() for x in spec.split(","))]) for n, spec in day] for day in out["plans"][diet]]
            out["prep"][diet] = [prep_week(diet, days[w * 7:(w + 1) * 7]) for w in range(4)]
        json.dump(out, open(dest, "w", encoding="utf-8"), indent=0, ensure_ascii=False)
        return
    for diet in only:
        t0 = time.time()
        days = None
        for attempt in range(40):
            bonus = 0.6 + 0.1 * (attempt // 4)
            days, short = solve_diet(diet, seeds[diet] + attempt * 1000, bonus)
            if days:
                ks, g = stats(days)
                avg = sum(g) / len(g)
                if avg >= AVG_G[diet] + 0.3:
                    break
                print(f"{diet}: attempt {attempt + 1} averaged {avg:.1f} g, under {AVG_G[diet]:g} g", file=sys.stderr, flush=True)
                days = None
            else:
                print(f"{diet}: attempt {attempt + 1} failed ({short[0]})", file=sys.stderr, flush=True)
        if not days:
            raise SystemExit(f"{diet}: no plan found")
        for day in days:
            for m in day:
                for it in m.items:
                    f = FOOD[it[0]]
                    if diet == "jain" and (B.NOT_JAIN_RE.search(f["name"]) or (f["src"] == "i" and "j" not in f["tag"])):
                        raise SystemExit(f"jain: {f['name']} is not Jain")
                    if diet in ("veg", "jain") and (B.NONVEG_RE.search(f["name"]) or B.EGG_RE.search(f["name"])):
                        raise SystemExit(f"{diet}: {f['name']} has egg or meat")
        out["plans"][diet] = [[[m.name, spec_of(m)] for m in day] for day in days]
        out["prep"][diet] = [prep_week(diet, days[w * 7:(w + 1) * 7]) for w in range(4)]
        ks, g = stats(days)
        print(f"{diet}: {time.time() - t0:.0f}s, kcal {min(x[0] for x in ks):.0f}..{max(x[0] for x in ks):.0f}, protein at 2000 kcal avg {sum(g) / len(g):.1f} min {min(g):.1f} max {max(g):.1f} g", flush=True)
        json.dump(out, open(dest, "w", encoding="utf-8"), indent=0, ensure_ascii=False)


if __name__ == "__main__":
    main()
